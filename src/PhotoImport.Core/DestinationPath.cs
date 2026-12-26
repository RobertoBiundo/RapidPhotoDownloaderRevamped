namespace PhotoImport.Core;

/// <summary>
/// Turns the paths the UI plans into real ones, refusing any that leave their destination.
/// </summary>
public static class DestinationPath
{
    /// <summary>
    /// Expands a leading ~ to the home folder.
    /// </summary>
    public static string Expand(string path) =>
        path == "~" || path.StartsWith("~/", StringComparison.Ordinal)
            ? Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) + path[1..]
            : path;

    /// <summary>
    /// Returns the full path of a destination folder.
    /// </summary>
    public static string Folder(string root)
    {
        var folder = Expand(root);
        return Path.IsPathFullyQualified(folder)
            ? Path.TrimEndingDirectorySeparator(Path.GetFullPath(folder))
            : throw new InvalidOperationException($"The destination must be a full path: {root}");
    }

    /// <summary>
    /// Throws if a destination is on something that is not there. A missing folder is fine as long
    /// as its parent exists; anything deeper usually means a drive is not mounted, and creating it
    /// would fill another disk.
    /// </summary>
    public static void EnsureAvailable(string folder)
    {
        if (!Directory.Exists(folder) && !Directory.Exists(Path.GetDirectoryName(folder)))
        {
            throw new InvalidOperationException($"Destination not available: {folder}");
        }
    }

    /// <summary>
    /// Returns the full path of a target, throwing if it is not inside the root.
    /// </summary>
    public static string Resolve(string root, string path)
    {
        var folder = Folder(root);
        var full = Path.GetFullPath(Expand(path));
        var prefix = Path.EndsInDirectorySeparator(folder) ? folder : folder + Path.DirectorySeparatorChar;

        return full.StartsWith(prefix, StringComparison.Ordinal)
            ? full
            : throw new InvalidOperationException($"{path} is outside the destination {root}");
    }
}
