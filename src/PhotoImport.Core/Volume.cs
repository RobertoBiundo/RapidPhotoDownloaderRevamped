namespace PhotoImport.Core;

/// <summary>
/// A removable card or drive that can be imported from.
/// </summary>
public sealed record Volume(string Path, string Name, bool IsCard, long TotalBytes, long FreeBytes);
