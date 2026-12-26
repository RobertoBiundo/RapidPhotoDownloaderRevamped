using PhotoImport.Core;

namespace PhotoImport.Host.Tests;

public sealed class LibraryTests : IDisposable
{
    private readonly DirectoryInfo _temp = Directory.CreateTempSubdirectory();
    private readonly string _card;
    private readonly string _out;
    private readonly Library _library;

    public LibraryTests()
    {
        _card = _temp.CreateSubdirectory("card").FullName;
        _out = Path.Combine(_temp.FullName, "out");
        _library = new Library(new ImportHistory(new Database(Path.Combine(_temp.FullName, "db"))));
        File.WriteAllText(Path.Combine(_card, "DSC_1.NEF"), "raw");
        File.WriteAllText(Path.Combine(_card, "DSC_1.JPG"), "jpeg");
        File.WriteAllText(Path.Combine(_card, "notes.txt"), "not media");
    }

    private ImportTarget Target(int id, MediaType type, string name, string? series = null) =>
        new(id, type, _out, Path.Combine(_out, name), series);

    private MediaItem Current(int id) => Assert.Single(_library.Current([id]));

    [Fact]
    public async Task PairsRawWithJpegAndRemembersWhichHalvesWereImported()
    {
        var item = Assert.Single(await _library.OpenAsync(_card));
        Assert.Equal(("DSC_1.NEF", "DSC_1.JPG", 7L, 4L), (item.Name, item.PairName, item.SizeBytes, item.PairSizeBytes));
        Assert.True(item.DateFromFile);
        Assert.Null(Current(item.Id).ImportedAt);

        await _library.ImportAsync([Target(item.Id, MediaType.Jpeg, "DSC_1.JPG")], false);

        var half = Current(item.Id);
        Assert.NotNull(half.ImportedAt);
        Assert.Equal(MediaType.Jpeg, half.ImportedOnly);

        await _library.ImportAsync([Target(item.Id, MediaType.Raw, "DSC_1.NEF")], false);

        var again = Assert.Single(await _library.OpenAsync(_card));
        Assert.NotNull(again.ImportedAt);
        Assert.Null(again.ImportedOnly);
        Assert.NotEqual(item.Id, again.Id);
    }

    [Fact]
    public async Task ReportsTargetsThatAreTakenOnDiskOrByEachOther()
    {
        Directory.CreateDirectory(_out);
        File.WriteAllText(Path.Combine(_out, "there"), "");

        var taken = _library.FindExisting(
        [
            Target(0, MediaType.Raw, "there"),
            Target(1, MediaType.Raw, "new"),
            Target(2, MediaType.Raw, "new")
        ]);

        Assert.Equal([0, 2], taken);
    }

    [Theory]
    [InlineData("../escaped")]
    [InlineData("../out2/escaped")]
    public async Task RefusesToWriteOutsideTheDestination(string name)
    {
        var item = Assert.Single(await _library.OpenAsync(_card));

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => _library.ImportAsync([Target(item.Id, MediaType.Raw, name)], false));
    }

    [Fact]
    public async Task ForgetsAnImportOnceEveryCopyIsRemoved()
    {
        var item = Assert.Single(await _library.OpenAsync(_card));
        await _library.ImportAsync([Target(item.Id, MediaType.Raw, "first.NEF")], false);
        await _library.ImportAsync([Target(item.Id, MediaType.Raw, "second.NEF")], false);

        File.Delete(Path.Combine(_out, "first.NEF"));
        Assert.NotNull(Current(item.Id).ImportedAt);

        File.Delete(Path.Combine(_out, "second.NEF"));
        Assert.Null(Current(item.Id).ImportedAt);
    }

    [Fact]
    public async Task NumbersShotsPerFolderCarryingOnFromWhatIsThere()
    {
        File.WriteAllText(Path.Combine(_card, "DSC_2.NEF"), "second raw");
        var items = await _library.OpenAsync(_card);
        var pair = items.Single(i => i.PairName is not null);
        var single = items.Single(i => i.PairName is null);
        Directory.CreateDirectory(Path.Combine(_out, "day"));
        File.WriteAllText(Path.Combine(_out, "day", "Trip_0007.jpg"), "");
        File.WriteAllText(Path.Combine(_out, "day", "DSC_9000.NEF"), "");
        const string series = @"^Trip_(\d{4,})$";

        await _library.ImportAsync(
            [
                Target(pair.Id, MediaType.Raw, "day/Trip_{seq}.NEF", series),
                Target(pair.Id, MediaType.Jpeg, "day/Trip_{seq}.JPG", series),
                Target(single.Id, MediaType.Raw, "day/Trip_{seq}.NEF", series),
                Target(single.Id, MediaType.Raw, "new/Trip_{seq}.NEF", series)
            ],
            false);

        Assert.Equal("raw", File.ReadAllText(Path.Combine(_out, "day", "Trip_0008.NEF")));
        Assert.Equal("jpeg", File.ReadAllText(Path.Combine(_out, "day", "Trip_0008.JPG")));
        Assert.Equal("second raw", File.ReadAllText(Path.Combine(_out, "day", "Trip_0009.NEF")));
        Assert.True(File.Exists(Path.Combine(_out, "new", "Trip_0009.NEF")));
    }

    [Fact]
    public async Task DeletesBothHalvesOfAPairAndNothingElse()
    {
        var item = Assert.Single(await _library.OpenAsync(_card));

        var result = _library.Delete([item.Id, 999]);

        Assert.Equal([item.Id], result.Deleted);
        Assert.Equal(["notes.txt"], Directory.GetFiles(_card).Select(Path.GetFileName));
    }

    public void Dispose() => _temp.Delete(true);
}
