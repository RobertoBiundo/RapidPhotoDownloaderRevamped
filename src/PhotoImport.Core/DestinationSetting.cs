namespace PhotoImport.Core;

/// <summary>
/// A folder that files are saved to, the types it takes and its subfolder and file name templates.
/// An empty file name template keeps the original names.
/// </summary>
public sealed record DestinationSetting(
    int Id,
    string Path,
    IReadOnlyList<MediaType> Types,
    string Subfolders,
    bool Active,
    string FileName = "");
