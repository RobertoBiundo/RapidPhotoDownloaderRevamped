using System.Threading.Channels;
using PhotoImport.Core;

namespace PhotoImport.Host.Tests;

public sealed class MessageBridgeTests : IDisposable
{
    private readonly DirectoryInfo _temp = Directory.CreateTempSubdirectory();

    [Fact]
    public async Task StartsReportingSourcesOnlyOnceTheUiAsks()
    {
        var database = new Database(Path.Combine(_temp.FullName, "db"));
        var settings = new SettingsStore(database);
        var posted = Channel.CreateUnbounded<string>();
        using var bridge = new MessageBridge(
            HostOptions.Parse(["--data", _temp.FullName]),
            new Library(new ImportHistory(database)),
            settings,
            new SourceMonitor(settings, () => []),
            message => posted.Writer.TryWrite(message),
            _ => null,
            () => { });

        await bridge.HandleAsync("""{"id":1,"command":"app.info"}""");
        await Task.Delay(200);
        Assert.Equal(1, posted.Reader.Count);

        await bridge.HandleAsync("""{"id":2,"command":"sources.list"}""");

        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        while (!(await posted.Reader.ReadAsync(timeout.Token)).Contains("sources.changed"))
        {
        }
    }

    public void Dispose() => _temp.Delete(true);
}
