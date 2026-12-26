using System.Collections.Concurrent;

namespace PhotoImport.Core;

/// <summary>
/// The open source: what was found on it, and importing and deleting those files. Only files from
/// the latest scan can be read, copied or deleted.
/// </summary>
public sealed class Library(ImportHistory history)
{
    private ConcurrentDictionary<int, ScannedMedia> _media = new();
    private int _nextId;

    /// <summary>
    /// Scans a folder and makes it the open source. Ids are never reused, so a cached preview
    /// cannot show up for another file.
    /// </summary>
    public async Task<IReadOnlyList<MediaItem>> OpenAsync(
        string folder, IProgress<ScanProgress>? progress = null, CancellationToken cancellation = default)
    {
        var found = await MediaScanner.ScanAsync(folder, _nextId, progress, cancellation);
        cancellation.ThrowIfCancellationRequested();
        _nextId += found.Count;
        _media = new(found.ToDictionary(media => media.Item.Id));
        return WithHistory(found);
    }

    /// <summary>
    /// Returns a scanned item, or null if it is not on the open source.
    /// </summary>
    public ScannedMedia? Find(int id) => _media.GetValueOrDefault(id);

    /// <summary>
    /// Returns the positions of the targets whose name is taken, on disk or by an earlier target.
    /// </summary>
    public IReadOnlyList<int> FindExisting(IReadOnlyList<ImportTarget> targets)
    {
        var earlier = new HashSet<string>(StringComparer.Ordinal);
        var taken = new List<int>();
        foreach (var root in targets.Select(target => target.Root).Distinct())
        {
            DestinationPath.EnsureAvailable(DestinationPath.Folder(root));
        }

        var numbered = Number(targets);
        for (var i = 0; i < numbered.Count; i++)
        {
            var path = numbered[i].Path;
            if (!earlier.Add(path) || File.Exists(path) || Directory.Exists(path))
            {
                taken.Add(i);
            }
        }

        return taken;
    }

    /// <summary>
    /// Copies and verifies the targets, then remembers what was copied.
    /// </summary>
    public async Task<ImportResult> ImportAsync(
        IReadOnlyList<ImportTarget> targets,
        bool overwrite,
        IProgress<ImportProgress>? progress = null,
        CancellationToken cancellation = default)
    {
        // Every target is checked before the first file is touched.
        var jobs = Number(targets).Select(target =>
        {
            var media = Find(target.ItemId) ?? throw new InvalidOperationException("The source has changed.");
            var file = media.Files.FirstOrDefault(f => f.Type == target.Type)
                ?? throw new InvalidOperationException($"{media.Item.Name} has no {target.Type} file.");
            return new ImportJob(
                target.ItemId,
                file.Path,
                DestinationPath.Folder(target.Root),
                target.Path,
                file.SizeBytes);
        }).ToList();

        var result = await ImportEngine.RunAsync(jobs, overwrite, progress, cancellation);

        // A later file with the same name replaced the earlier one, which therefore was not kept.
        var kept = result.Copied.GroupBy(job => job.Destination).Select(group => group.Last());
        var now = DateTime.Now;
        history.Add([.. kept.Select(job => new HistoryEntry(
            Path.GetFileName(job.Source), job.SizeBytes, Find(job.ItemId)!.Item.CapturedAt, now, job.Destination))]);

        return result;
    }

    /// <summary>
    /// Returns those of the items still on the open source, with what is now known of their import.
    /// </summary>
    public IReadOnlyList<MediaItem> Current(IEnumerable<int> ids) =>
        WithHistory([.. ids.Select(Find).OfType<ScannedMedia>()]);

    /// <summary>
    /// Returns every item of the open source, with what is now known of its import.
    /// </summary>
    public IReadOnlyList<MediaItem> Current() => WithHistory([.. _media.Values]);

    /// <summary>
    /// Permanently deletes the files of the items, both halves of a pair included.
    /// </summary>
    public DeleteResult Delete(IEnumerable<int> ids)
    {
        var deleted = new List<int>();
        var failed = new List<FileFailure>();

        foreach (var id in ids)
        {
            if (Find(id) is not { } media)
            {
                continue;
            }

            var failures = failed.Count;
            foreach (var file in media.Files)
            {
                try
                {
                    File.Delete(file.Path);
                }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException)
                {
                    failed.Add(new FileFailure(file.Path, e.Message));
                }
            }

            if (failed.Count == failures)
            {
                _media.TryRemove(id, out _);
                deleted.Add(id);
            }
        }

        return new DeleteResult(deleted, failed);
    }

    private IReadOnlyList<ImportTarget> Number(IReadOnlyList<ImportTarget> targets) =>
        Sequence.Number(targets, id => Find(id) is { } media
            ? (media.Item.CapturedAt, media.Item.Name)
            : (DateTime.MaxValue, ""));

    // Either half of a pair counts as imported; ImportedOnly says which when it is just one.
    private IReadOnlyList<MediaItem> WithHistory(IReadOnlyList<ScannedMedia> found)
    {
        var copies = history.All().ToLookup(entry => Key(entry.Name, entry.SizeBytes, entry.CapturedAt));
        return [.. found.Select(media =>
        {
            var imported = media.Files
                .Select(file => (file.Type, At: copies[Key(
                        Path.GetFileName(file.Path), file.SizeBytes, media.Item.CapturedAt)]
                    .Where(StillThere)
                    .Max(entry => (DateTime?)entry.ImportedAt)))
                .Where(file => file.At is not null)
                .ToList();
            return media.Item with
            {
                ImportedAt = imported.Max(file => file.At),
                ImportedOnly = imported.Count > 0 && imported.Count < media.Files.Count ? imported[0].Type : null
            };
        })];
    }

    private static (string, long, DateTime) Key(string name, long size, DateTime capturedAt) =>
        (name.ToUpperInvariant(), size, capturedAt);

    // A copy that was removed no longer counts. One on a drive that is not plugged in cannot be
    // looked at, so it is taken to be there still.
    private static bool StillThere(HistoryEntry copy)
    {
        var file = new FileInfo(copy.Destination);
        return file.Exists
            ? file.Length == copy.SizeBytes
            : Volumes.MountPoint(copy.Destination) is { } mount && !Directory.Exists(mount);
    }
}
