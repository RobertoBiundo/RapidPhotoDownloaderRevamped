using System.Text.Json;

namespace PhotoImport.Core;

/// <summary>
/// Notices cards and folders coming and going. It polls, which behaves the same on every platform
/// and also covers folders on drives mounted by hand.
/// </summary>
public sealed class SourceMonitor(SettingsStore settings, Func<IReadOnlyList<Volume>>? volumes = null)
{
    /// <summary>
    /// The source the user has open. It stays set while that source is disconnected.
    /// </summary>
    public string? Open { get; set; }

    /// <summary>
    /// Returns the sources as they are now.
    /// </summary>
    public SourceList Snapshot()
    {
        var open = Open;
        return new SourceList(
            (volumes ?? Volumes.Find)(),
            [.. settings.SourceFolders().Select(Look)],
            open is null ? null : Look(open));
    }

    /// <summary>
    /// Calls back with every change, until cancelled.
    /// </summary>
    public async Task WatchAsync(Action<SourceList> changed, TimeSpan interval, CancellationToken cancellation)
    {
        string? previous = null;
        using var timer = new PeriodicTimer(interval);
        do
        {
            try
            {
                var snapshot = Snapshot();
                var text = JsonSerializer.Serialize(snapshot);
                if (text != previous)
                {
                    previous = text;
                    changed(snapshot);
                }
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // A drive went away half way through being looked at; the next look will be right.
            }
        }
        while (await timer.WaitForNextTickAsync(cancellation));
    }

    private static SourceFolder Look(string path) => new(path, Directory.Exists(path));
}
