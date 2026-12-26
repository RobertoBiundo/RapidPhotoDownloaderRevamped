using System.Drawing;
using System.Threading.Channels;
using PhotoImport.Core;
using PhotoImport.Host;
using Photino.NET;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        var options = HostOptions.Parse(args);
        var webRoot = Path.Combine(AppContext.BaseDirectory, "wwwroot");

        if (!File.Exists(Path.Combine(webRoot, "index.html")))
        {
            Console.Error.WriteLine("UI not built. Run 'npm run build' in ui/, then build again.");
            Environment.Exit(1);
        }

        var database = new Database(Path.Combine(options.DataFolder, "photoimport.db"));
        var settings = new SettingsStore(database);
        var library = new Library(new ImportHistory(database));
        var previews = new PreviewStore(Path.Combine(options.DataFolder, "previews"));

        using var server = new LoopbackServer(
            webRoot,
            options.Sample
                ? SampleThumbnails.From(options.ThumbnailFolder)
                : (id, large, cancellation) => library.Find(id) is { } media
                    ? previews.GetAsync(media, large, cancellation)
                    : Task.FromResult<byte[]?>(null));
        LinuxWebKitWorkaround.Apply();

        var window = new PhotinoWindow()
            .SetTitle("Rapid Photo Downloader Revamped")
            .SetUseOsDefaultSize(false)
            .SetSize(new Size(1440, 900))
            .Center()
            .SetLogVerbosity(0)
            .LimitWebKitCache();

        // Sending waits for the UI thread, so it has a task of its own and nothing else waits.
        var outbox = Channel.CreateUnbounded<string>();
        var closed = false;
        _ = Task.Run(async () =>
        {
            await foreach (var message in outbox.Reader.ReadAllAsync())
            {
                if (!Volatile.Read(ref closed))
                {
                    try
                    {
                        window.SendWebMessage(message);
                    }
                    catch (Exception e)
                    {
                        // One lost message must not end the loop that sends all the others.
                        Console.Error.WriteLine($"send: {e.Message}");
                    }
                }
            }
        });

        using var bridge = new MessageBridge(
            options,
            library,
            settings,
            new SourceMonitor(settings),
            message => outbox.Writer.TryWrite(message),
            start => window.ShowOpenFolder("Choose a folder", StartFolder(start)).FirstOrDefault(),
            () => window.Close());

        window.RegisterWebMessageReceivedHandler((_, message) => _ = bridge.HandleAsync(message));
        window.RegisterWindowClosingHandler((_, _) =>
        {
            Volatile.Write(ref closed, true);
            return false;
        });

        window.Load(new Uri(server.BaseUri, "index.html"));
        window.WaitForClose();
        Volatile.Write(ref closed, true);
    }

    private static string StartFolder(string? wanted)
    {
        var path = wanted is null ? null : DestinationPath.Expand(wanted);
        return Directory.Exists(path)
            ? path
            : Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    }
}
