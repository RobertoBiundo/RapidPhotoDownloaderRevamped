namespace PhotoImport.Core;

/// <summary>
/// A file imported earlier, identified by its name, size and capture time.
/// </summary>
public sealed record HistoryEntry(
    string Name,
    long SizeBytes,
    DateTime CapturedAt,
    DateTime ImportedAt,
    string Destination);
