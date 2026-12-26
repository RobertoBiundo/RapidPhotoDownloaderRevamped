namespace PhotoImport.Core;

/// <summary>
/// The file extensions that can be imported.
/// </summary>
public static class MediaFormats
{
    private static readonly Dictionary<string, MediaType> Types = Build(
        (MediaType.Raw, "3fr arw cr2 cr3 crw dng iiq nef nrw orf pef raf raw rw2 sr2 srf srw x3f"),
        (MediaType.Jpeg, "heic heif jpeg jpg"),
        (MediaType.Video, "3gp avi m2ts m4v mov mp4 mts"));

    /// <summary>
    /// Returns the type of a file, or null if it is not a photo or video.
    /// </summary>
    public static MediaType? TypeOf(string path) =>
        Types.TryGetValue(Path.GetExtension(path), out var type) ? type : null;

    private static Dictionary<string, MediaType> Build(params (MediaType Type, string Extensions)[] groups) =>
        groups
            .SelectMany(group => group.Extensions.Split(' '), (group, extension) => (group.Type, extension))
            .ToDictionary(pair => "." + pair.extension, pair => pair.Type, StringComparer.OrdinalIgnoreCase);
}
