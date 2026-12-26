namespace PhotoImport.Core;

/// <summary>
/// One file to copy.
/// </summary>
public sealed record ImportJob(int ItemId, string Source, string Root, string Destination, long SizeBytes);
