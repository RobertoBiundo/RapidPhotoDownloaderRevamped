using System.Text.Json;
using System.Text.Json.Serialization;
using PhotoImport.Core;

namespace PhotoImport.Host;

/// <summary>
/// Turns JSON commands from the UI into work and JSON replies, and posts progress events. Commands
/// arrive on the UI thread; anything slow moves off it before the reply.
/// </summary>
public sealed class MessageBridge(
    HostOptions options,
    Library library,
    SettingsStore settings,
    SourceMonitor monitor,
    Action<string> post,
    Func<string?, string?> chooseFolder,
    Action close) : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly CancellationTokenSource _closing = new();
    private CancellationTokenSource? _scan;
    private CancellationTokenSource? _import;
    private Task _importing = Task.CompletedTask;
    private bool _watching;

    /// <summary>
    /// Handles one message. The returned task completes once the reply has been posted.
    /// </summary>
    public async Task HandleAsync(string message)
    {
        BridgeRequest? request;
        try
        {
            request = JsonSerializer.Deserialize<BridgeRequest>(message, Json);
        }
        catch (JsonException)
        {
            return;
        }

        if (request?.Command is null)
        {
            return;
        }

        try
        {
            if (options.Benchmark && request.Command == "benchmark.progress")
            {
                Console.WriteLine($"PHASE {request.Payload?.GetRawText()}");
                return;
            }

            if (options.Benchmark && request.Command == "benchmark.report")
            {
                Console.WriteLine($"BENCHMARK {request.Payload?.GetRawText()}");
                close();
                return;
            }

            var payload = await RunAsync(request.Command, request.Payload ?? default);
            Post(new BridgeResponse(request.Id, true, payload, null));
        }
        catch (OperationCanceledException)
        {
            Post(new BridgeResponse(request.Id, false, null, "Cancelled"));
        }
        catch (Exception e)
        {
            // Whatever went wrong, the UI is waiting for an answer and can show it.
            Console.Error.WriteLine($"{request.Command}: {e}");
            Post(new BridgeResponse(request.Id, false, null, e.Message));
        }
    }

    /// <summary>
    /// Stops watching and cancels work, waiting for an import to remove its unfinished file.
    /// </summary>
    public void Dispose()
    {
        _closing.Cancel();
        _scan?.Cancel();
        _import?.Cancel();
        try
        {
            _importing.Wait(TimeSpan.FromSeconds(5));
        }
        catch (AggregateException)
        {
        }
    }

    private async Task<object?> RunAsync(string command, JsonElement payload)
    {
        switch (command)
        {
            case "app.info":
                var platform = OperatingSystem.IsMacOS() ? "macos" : OperatingSystem.IsWindows() ? "windows" : "linux";
                return new { platform, options.Benchmark, options.Sample, options.Source };

            case "library.get" when options.Sample:
                return SampleLibrary.Create(options.ItemCount);

            case "sources.list":
                Watch();
                return await Task.Run(monitor.Snapshot);

            case "sources.choose":
                // The dialog has to open on the UI thread, so nothing may be awaited before it.
                var chosen = chooseFolder(monitor.Open);
                if (chosen is not null)
                {
                    settings.RememberSourceFolder(chosen);
                }

                return chosen;

            case "sources.forget":
                settings.ForgetSourceFolder(Text(payload, "path"));
                return null;

            case "source.open":
                return await OpenAsync(Text(payload, "path"));

            case "source.history":
                return await Task.Run(library.Current);

            case "folder.choose":
                return chooseFolder(Text(payload, "start"));

            case "import.check":
                var checking = Read<ImportTarget[]>(payload, "targets");
                return await Task.Run(() => library.FindExisting(checking));

            case "import.start":
                return await ImportAsync(
                    Read<ImportTarget[]>(payload, "targets"), payload.GetProperty("overwrite").GetBoolean());

            case "import.cancel":
                _import?.Cancel();
                return null;

            case "files.delete":
                EnsureNotImporting();
                var ids = Read<int[]>(payload, "ids");
                return options.Sample
                    ? new DeleteResult(ids, [])
                    : await Task.Run(() => library.Delete(ids));

            case "settings.get":
                return settings.Load();

            case "settings.save":
                settings.Save(Read<UserSettings>(payload, "settings"));
                return null;

            default:
                throw new InvalidOperationException($"Unknown command: {command}");
        }
    }

    // Events wait for the UI to ask: before that there may be no window to send them to.
    private void Watch()
    {
        if (_watching || options.Sample)
        {
            return;
        }

        _watching = true;
        _ = Task.Run(() => monitor.WatchAsync(
            sources => Event("sources.changed", sources), TimeSpan.FromSeconds(1.5), _closing.Token));
    }

    private async Task<IReadOnlyList<MediaItem>> OpenAsync(string path)
    {
        EnsureNotImporting();
        _scan?.Cancel();
        var scan = _scan = CancellationTokenSource.CreateLinkedTokenSource(_closing.Token);
        monitor.Open = path;

        var progress = new ThrottledProgress<ScanProgress>(
            value => Event("scan.progress", value), value => value.Done == value.Total);
        return await Task.Run(() => library.OpenAsync(path, progress, scan.Token));
    }

    private async Task<object> ImportAsync(ImportTarget[] targets, bool overwrite)
    {
        EnsureNotImporting();
        if (options.Sample)
        {
            throw new InvalidOperationException("Sample files cannot be imported.");
        }

        var cancel = _import = CancellationTokenSource.CreateLinkedTokenSource(_closing.Token);
        var progress = new ThrottledProgress<ImportProgress>(
            value => Event("import.progress", value), value => value.Done == value.Total);
        var importing = Task.Run(() => library.ImportAsync(targets, overwrite, progress, cancel.Token));
        _importing = importing;
        var result = await importing;

        var copied = result.Copied.CountBy(job => job.ItemId).ToDictionary();
        return new
        {
            Copied = result.Copied.Count,
            // Items that had every file asked for copied.
            Whole = targets.CountBy(target => target.ItemId)
                .Count(item => copied.GetValueOrDefault(item.Key) == item.Value),
            Items = library.Current(copied.Keys),
            result.Failed,
            result.Cancelled
        };
    }

    private void EnsureNotImporting()
    {
        if (!_importing.IsCompleted)
        {
            throw new InvalidOperationException("Not while importing.");
        }
    }

    private void Event(string name, object payload) =>
        post(JsonSerializer.Serialize(new BridgeEvent(name, payload), Json));

    private void Post(BridgeResponse response) => post(JsonSerializer.Serialize(response, Json));

    private static string Text(JsonElement payload, string name) =>
        payload.GetProperty(name).GetString() ?? throw new InvalidOperationException($"Missing {name}.");

    private static T Read<T>(JsonElement payload, string name) =>
        payload.GetProperty(name).Deserialize<T>(Json) ?? throw new InvalidOperationException($"Missing {name}.");
}
