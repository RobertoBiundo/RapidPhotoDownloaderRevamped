namespace PhotoImport.Core;

/// <summary>
/// One file on the source.
/// </summary>
public sealed record MediaFile(string Path, long SizeBytes, MediaType Type);
