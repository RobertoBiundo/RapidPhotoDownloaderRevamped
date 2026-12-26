using PhotoImport.Core;

namespace PhotoImport.Host.Tests;

public sealed class ImportEngineTests : IDisposable
{
    private readonly DirectoryInfo _temp = Directory.CreateTempSubdirectory();
    private readonly string _root;

    public ImportEngineTests()
    {
        _root = Path.Combine(_temp.FullName, "out");
    }

    private ImportJob Job(string name, string content, int id = 0)
    {
        var card = _temp.CreateSubdirectory("card");
        var source = Path.Combine(card.FullName, name);
        File.WriteAllText(source, content);
        return new ImportJob(id, source, _root, Path.Combine(_root, "2026", name), content.Length);
    }

    private string[] Written() =>
        [.. Directory.GetFiles(_root, "*", SearchOption.AllDirectories).Select(f => Path.GetFileName(f)!)];

    [Fact]
    public async Task CopiesAndLeavesNothingElseBehind()
    {
        var job = Job("a.nef", "raw bytes");

        var result = await ImportEngine.RunAsync([job], false);

        Assert.Equal([job], result.Copied);
        Assert.Equal("raw bytes", File.ReadAllText(job.Destination));
        Assert.Equal(["a.nef"], Written());
    }

    [Theory]
    [InlineData(false, "old")]
    [InlineData(true, "new")]
    public async Task ReplacesAnExistingFileOnlyWhenTold(bool overwrite, string expected)
    {
        var job = Job("a.nef", "new");
        Directory.CreateDirectory(Path.GetDirectoryName(job.Destination)!);
        File.WriteAllText(job.Destination, "old");

        var result = await ImportEngine.RunAsync([job], overwrite);

        Assert.Equal(expected, File.ReadAllText(job.Destination));
        Assert.Equal(overwrite ? 0 : 1, result.Failed.Count);
        Assert.Equal(["a.nef"], Written());
    }

    [Fact]
    public async Task CancellingRemovesTheUnfinishedFile()
    {
        using var cancel = new CancellationTokenSource();
        var job = Job("a.nef", "raw bytes");

        var result = await ImportEngine.RunAsync(
            [job], false, new CancelOnProgress(cancel), cancel.Token);

        Assert.True(result.Cancelled);
        Assert.Empty(result.Copied);
        Assert.Empty(Written());
    }

    [Fact]
    public async Task StopsWhenTheSourceIsPulledOut()
    {
        var jobs = new[] { Job("a.nef", "a"), Job("b.nef", "b") };
        Directory.Delete(Path.Combine(_temp.FullName, "card"), true);

        var result = await ImportEngine.RunAsync(jobs, false);

        Assert.Equal("The source was disconnected.", Assert.Single(result.Failed).Error);
    }

    [Fact]
    public async Task RefusesADestinationOnSomethingThatIsNotThere()
    {
        var job = Job("a.nef", "a") with { Root = Path.Combine(_temp.FullName, "unmounted", "Photos") };

        await Assert.ThrowsAsync<InvalidOperationException>(() => ImportEngine.RunAsync([job], false));

        Assert.False(Directory.Exists(job.Root));
    }

    public void Dispose() => _temp.Delete(true);

    private sealed class CancelOnProgress(CancellationTokenSource cancel) : IProgress<ImportProgress>
    {
        public void Report(ImportProgress value) => cancel.Cancel();
    }
}
