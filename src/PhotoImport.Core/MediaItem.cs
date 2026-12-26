namespace PhotoImport.Core;

/// <summary>
/// One photo or video found on a source. A RAW+JPEG pair is one item whose size covers both files.
/// </summary>
public sealed record MediaItem(
    int Id,
    string Name,
    MediaKind Kind,
    DateTime CapturedAt,
    long SizeBytes,
    string? PairName = null,
    DateTime? ImportedAt = null,
    MediaType? ImportedOnly = null,
    long PairSizeBytes = 0,
    bool DateFromFile = false);
