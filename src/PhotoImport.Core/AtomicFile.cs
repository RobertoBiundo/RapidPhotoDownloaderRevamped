namespace PhotoImport.Core;

/// <summary>
/// Replaces a file so that a crash leaves either the old or the new content.
/// </summary>
public static class AtomicFile
{
    /// <summary>
    /// Writes the bytes to a temporary file, then renames it over the target.
    /// </summary>
    public static void Write(string path, ReadOnlySpan<byte> content)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var temporary = $"{path}.{Guid.NewGuid():N}.tmp";
        using (var stream = File.Create(temporary))
        {
            stream.Write(content);
            stream.Flush(true);
        }

        File.Move(temporary, path, true);
    }
}
