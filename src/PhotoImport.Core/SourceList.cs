namespace PhotoImport.Core;

/// <summary>
/// The sources as they are right now: mounted volumes, remembered folders and the open one.
/// </summary>
public sealed record SourceList(
    IReadOnlyList<Volume> Volumes,
    IReadOnlyList<SourceFolder> Folders,
    SourceFolder? Open);
