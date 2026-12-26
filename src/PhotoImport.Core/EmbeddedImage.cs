namespace PhotoImport.Core;

/// <summary>
/// Where a JPEG sits inside another file.
/// </summary>
public sealed record EmbeddedImage(long Offset, int Length);
