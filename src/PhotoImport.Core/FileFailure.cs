namespace PhotoImport.Core;

/// <summary>
/// A file that could not be copied or deleted, and why.
/// </summary>
public sealed record FileFailure(string Path, string Error);
