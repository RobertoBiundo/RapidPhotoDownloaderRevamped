namespace PhotoImport.Host;

/// <summary>
/// Stand-in previews for the synthetic library: any JPEGs, repeated.
/// </summary>
public static class SampleThumbnails
{
    /// <summary>
    /// Returns a preview source backed by the JPEGs in a folder, if it has any.
    /// </summary>
    public static Func<int, bool, CancellationToken, Task<byte[]?>> From(string? folder)
    {
        string[] files = Directory.Exists(folder)
            ? [.. Directory.EnumerateFiles(folder, "*.jpg").Order()]
            : [];

        return async (id, _, cancellation) =>
            files.Length > 0 ? await File.ReadAllBytesAsync(files[id % files.Length], cancellation) : null;
    }
}
