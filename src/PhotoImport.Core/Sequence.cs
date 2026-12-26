using System.Globalization;
using System.Text.RegularExpressions;

namespace PhotoImport.Core;

/// <summary>
/// Gives {seq} in file names its numbers. They run per folder, carrying on after the highest one
/// already there, and the files of one shot share a number.
/// </summary>
public static class Sequence
{
    /// <summary>
    /// The placeholder for the number in a target's file name.
    /// </summary>
    public const string Token = "{seq}";

    private static readonly TimeSpan PatternTimeout = TimeSpan.FromSeconds(1);

    /// <summary>
    /// Returns the targets with their paths resolved and numbered. Shots are numbered in the order
    /// of the keys given for their item ids.
    /// </summary>
    public static IReadOnlyList<ImportTarget> Number<TKey>(
        IReadOnlyList<ImportTarget> targets, Func<int, TKey> order)
    {
        var result = targets
            .Select(target => target with { Path = DestinationPath.Resolve(target.Root, target.Path) })
            .ToArray();
        var next = new Dictionary<(string Folder, string Series), int>();
        var shots = Enumerable.Range(0, result.Length)
            .Where(i => Path.GetFileName(result[i].Path).Contains(Token, StringComparison.Ordinal))
            .GroupBy(i => result[i].ItemId)
            .OrderBy(shot => order(shot.Key));

        foreach (var shot in shots)
        {
            var folders = shot
                .Select(i => (Folder: Path.GetDirectoryName(result[i].Path)!, Series: result[i].Series ?? ""))
                .ToList();
            foreach (var folder in folders)
            {
                if (!next.ContainsKey(folder))
                {
                    next[folder] = Highest(folder.Folder, folder.Series) + 1;
                }
            }

            var number = folders.Max(folder => next[folder]);
            while (shot.Any(i => File.Exists(Numbered(result[i].Path, number))))
            {
                number++;
            }

            foreach (var i in shot)
            {
                result[i] = result[i] with { Path = Numbered(result[i].Path, number) };
            }

            foreach (var folder in folders)
            {
                next[folder] = number + 1;
            }
        }

        return result;
    }

    private static string Numbered(string path, int number) => Path.Combine(
        Path.GetDirectoryName(path)!,
        Path.GetFileName(path).Replace(Token, number.ToString("D4", CultureInfo.InvariantCulture)));

    private static int Highest(string folder, string series)
    {
        if (series.Length == 0 || !Directory.Exists(folder))
        {
            return 0;
        }

        var pattern = new Regex(series, RegexOptions.IgnoreCase, PatternTimeout);
        var highest = 0;
        foreach (var file in Directory.EnumerateFiles(folder))
        {
            var match = pattern.Match(Path.GetFileNameWithoutExtension(file));
            var digits = match.Groups.Values.Skip(1).FirstOrDefault(group => group.Success);
            if (digits is not null && int.TryParse(digits.ValueSpan, CultureInfo.InvariantCulture, out var number)
                && number < int.MaxValue)
            {
                highest = Math.Max(highest, number);
            }
        }

        return highest;
    }
}
