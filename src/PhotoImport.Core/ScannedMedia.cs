namespace PhotoImport.Core;

/// <summary>
/// A scanned item with what the host needs to preview, copy and delete it. The first file is the
/// one previews come from; a second file is the JPEG half of a RAW+JPEG pair.
/// </summary>
public sealed record ScannedMedia(
    MediaItem Item,
    IReadOnlyList<MediaFile> Files,
    int Orientation,
    EmbeddedImage? Thumbnail,
    EmbeddedImage? Large);
