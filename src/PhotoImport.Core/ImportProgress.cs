namespace PhotoImport.Core;

/// <summary>
/// Bytes processed so far. Every file counts twice: once copied, once verified.
/// </summary>
public sealed record ImportProgress(long Done, long Total);
