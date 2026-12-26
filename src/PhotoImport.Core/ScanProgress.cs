namespace PhotoImport.Core;

/// <summary>
/// How many files have had their metadata read.
/// </summary>
public sealed record ScanProgress(int Done, int Total);
