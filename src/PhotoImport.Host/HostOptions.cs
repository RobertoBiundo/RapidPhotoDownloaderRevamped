namespace PhotoImport.Host;

/// <summary>
/// Command line options.
/// </summary>
public sealed record HostOptions(
    string? ThumbnailFolder,
    int ItemCount,
    bool Benchmark,
    bool Sample,
    string? Source,
    string DataFolder)
{
    /// <summary>
    /// Reads --source &lt;folder&gt; and --data &lt;folder&gt;. --items &lt;count&gt;,
    /// --thumbs &lt;folder&gt; and --benchmark show a synthetic library instead of real files.
    /// </summary>
    public static HostOptions Parse(string[] args)
    {
        string? folder = null;
        string? source = null;
        var data = Path.Combine(
            Environment.GetFolderPath(
                Environment.SpecialFolder.LocalApplicationData, Environment.SpecialFolderOption.Create),
            "PhotoImport");
        var count = 10_000;
        var benchmark = false;
        var sample = false;

        for (var i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--thumbs" when i + 1 < args.Length:
                    folder = args[++i];
                    sample = true;
                    break;
                case "--items" when i + 1 < args.Length && int.TryParse(args[i + 1], out var parsed) && parsed >= 0:
                    count = parsed;
                    sample = true;
                    i++;
                    break;
                case "--benchmark":
                    benchmark = true;
                    sample = true;
                    break;
                case "--source" when i + 1 < args.Length:
                    source = Path.GetFullPath(args[++i]);
                    break;
                case "--data" when i + 1 < args.Length:
                    data = Path.GetFullPath(args[++i]);
                    break;
            }
        }

        return new HostOptions(folder, count, benchmark, sample, source, data);
    }
}
