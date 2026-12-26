namespace PhotoImport.Core;

/// <summary>
/// A folder used as a source, which may or may not be there at the moment.
/// </summary>
public sealed record SourceFolder(string Path, bool Available);
