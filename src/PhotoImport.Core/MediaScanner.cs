using System.Globalization;
using System.Text.Json;

namespace PhotoImport.Core;

/// <summary>
/// Finds the photos and videos in a folder and reads their capture details. Nothing is written.
/// </summary>
public static class MediaScanner
{
    private const int BatchSize = 100;

    private static readonly string[] Tags =
    [
        "-j", "-n", "-fast",
        "-DateTimeOriginal", "-SubSecTimeOriginal", "-CreationDate", "-CreateDate", "-Orientation",
        "-PreviewImageStart", "-PreviewImageLength", "-OtherImageStart", "-OtherImageLength",
        "-JpgFromRawStart", "-JpgFromRawLength"
    ];

    /// <summary>
    /// Scans a folder and its subfolders. Items come newest first, numbered from the given id.
    /// </summary>
    public static async Task<IReadOnlyList<ScannedMedia>> ScanAsync(
        string folder,
        int firstId,
        IProgress<ScanProgress>? progress = null,
        CancellationToken cancellation = default)
    {
        if (!Directory.Exists(folder))
        {
            throw new DirectoryNotFoundException($"Folder not found: {folder}");
        }

        var groups = Group(Find(folder));
        var metadata = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        var primaries = groups.Select(group => group[0].Path).ToList();

        foreach (var batch in primaries.Chunk(BatchSize))
        {
            progress?.Report(new ScanProgress(metadata.Count, primaries.Count));
            var output = await ExifTool.RunAsync([.. Tags, .. batch], cancellation);
            if (output.Length == 0)
            {
                continue;
            }

            using var document = JsonDocument.Parse(output);
            foreach (var entry in document.RootElement.EnumerateArray())
            {
                // ExifTool writes forward slashes on every platform.
                var path = Path.GetFullPath(entry.GetProperty("SourceFile").GetString()!);
                metadata[path] = entry.Clone();
            }
        }

        // A card pulled out mid-scan leaves a partial list, which must not pass for the whole card.
        if (!Directory.Exists(folder))
        {
            throw new DirectoryNotFoundException($"{folder} was disconnected while being read.");
        }

        return
        [
            .. groups
                .Select(files => Describe(files, metadata.GetValueOrDefault(files[0].Path)))
                .OrderByDescending(media => media.Item.CapturedAt)
                .ThenByDescending(media => media.Item.Name, StringComparer.OrdinalIgnoreCase)
                .Select((media, index) => media with { Item = media.Item with { Id = firstId + index } })
        ];
    }

    private static IEnumerable<MediaFile> Find(string folder)
    {
        var options = new EnumerationOptions
        {
            RecurseSubdirectories = true,
            IgnoreInaccessible = true,
            AttributesToSkip = FileAttributes.Hidden | FileAttributes.System
        };

        foreach (var file in new DirectoryInfo(folder).EnumerateFiles("*", options))
        {
            if (MediaFormats.TypeOf(file.Name) is { } type && !file.Name.Contains('\n'))
            {
                yield return new MediaFile(file.FullName, file.Length, type);
            }
        }
    }

    // A RAW file and a JPEG with the same name in the same folder are one shot.
    private static List<MediaFile[]> Group(IEnumerable<MediaFile> files)
    {
        var result = new List<MediaFile[]>();
        var stems = files
            .OrderBy(file => file.Path, StringComparer.Ordinal)
            .GroupBy(
                file => Path.Combine(Path.GetDirectoryName(file.Path)!, Path.GetFileNameWithoutExtension(file.Path)),
                StringComparer.OrdinalIgnoreCase);

        foreach (var stem in stems)
        {
            var raw = stem.FirstOrDefault(file => file.Type == MediaType.Raw);
            var jpeg = stem.FirstOrDefault(file => file.Type == MediaType.Jpeg);
            if (raw is not null && jpeg is not null)
            {
                result.Add([raw, jpeg]);
            }

            result.AddRange(stem
                .Where(file => raw is null || jpeg is null || (file != raw && file != jpeg))
                .Select(file => new[] { file }));
        }

        return result;
    }

    private static ScannedMedia Describe(MediaFile[] files, JsonElement tags)
    {
        var primary = files[0];
        var recorded = ReadDate(tags, "DateTimeOriginal")
            ?? ReadDate(tags, "CreationDate")
            ?? ReadDate(tags, "CreateDate");
        var captured = recorded ?? File.GetLastWriteTime(primary.Path);

        var item = new MediaItem(
            0,
            Path.GetFileName(primary.Path),
            primary.Type == MediaType.Video ? MediaKind.Video : MediaKind.Photo,
            DateTime.SpecifyKind(captured, DateTimeKind.Unspecified),
            files.Sum(file => file.SizeBytes),
            files.Length > 1 ? Path.GetFileName(files[1].Path) : null,
            PairSizeBytes: files.Length > 1 ? files[1].SizeBytes : 0,
            DateFromFile: recorded is null);

        var preview = ReadImage(tags, "PreviewImage", primary.SizeBytes);
        var large = ReadImage(tags, "OtherImage", primary.SizeBytes)
            ?? ReadImage(tags, "JpgFromRaw", primary.SizeBytes)
            ?? preview;
        var orientation = (int)(ReadNumber(tags, "Orientation") ?? 1);

        return new ScannedMedia(item, files, orientation is >= 1 and <= 8 ? orientation : 1, preview, large);
    }

    private static DateTime? ReadDate(JsonElement tags, string name)
    {
        if (tags.ValueKind != JsonValueKind.Object
            || !tags.TryGetProperty(name, out var value)
            || value.ValueKind != JsonValueKind.String)
        {
            return null;
        }

        // "2026:12:26 11:06:09", possibly followed by a time zone, which is dropped: the camera's
        // own clock is what folders are named after.
        var text = value.GetString()!;
        if (text.Length < 19
            || !DateTime.TryParseExact(
                text[..19], "yyyy:MM:dd HH:mm:ss", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
        {
            return null;
        }

        if (name == "DateTimeOriginal" && ReadNumber(tags, "SubSecTimeOriginal") is { } fraction)
        {
            var digits = tags.GetProperty("SubSecTimeOriginal").ToString();
            date = date.AddSeconds(fraction / Math.Pow(10, digits.Length));
        }

        return date;
    }

    private static EmbeddedImage? ReadImage(JsonElement tags, string name, long fileSize)
    {
        var offset = (long?)ReadNumber(tags, name + "Start");
        var length = (long?)ReadNumber(tags, name + "Length");
        return offset > 0 && length is > 0 and < int.MaxValue && offset + length <= fileSize
            ? new EmbeddedImage(offset.Value, (int)length.Value)
            : null;
    }

    private static double? ReadNumber(JsonElement tags, string name)
    {
        if (tags.ValueKind != JsonValueKind.Object || !tags.TryGetProperty(name, out var value))
        {
            return null;
        }

        if (value.ValueKind == JsonValueKind.Number)
        {
            return value.GetDouble();
        }

        return value.ValueKind == JsonValueKind.String
            && double.TryParse(value.GetString(), CultureInfo.InvariantCulture, out var parsed)
                ? parsed
                : null;
    }
}
