using System.Text.RegularExpressions;

namespace PhotoImport.Core;

/// <summary>
/// Lists the removable volumes that are mounted.
/// </summary>
public static class Volumes
{
    /// <summary>
    /// Returns camera cards first, recognised by their DCIM folder.
    /// </summary>
    public static IReadOnlyList<Volume> Find()
    {
        var volumes = new List<Volume>();
        foreach (var listed in DriveInfo.GetDrives())
        {
            try
            {
                if (!IsRemovable(listed))
                {
                    continue;
                }

                var drive = OperatingSystem.IsLinux() ? new DriveInfo(Unescape(listed.Name)) : listed;
                if (!drive.IsReady)
                {
                    continue;
                }

                var path = drive.RootDirectory.FullName;
                var name = OperatingSystem.IsWindows() && drive.VolumeLabel.Length > 0
                    ? drive.VolumeLabel
                    : System.IO.Path.GetFileName(System.IO.Path.TrimEndingDirectorySeparator(path));
                volumes.Add(new Volume(
                    path,
                    name.Length > 0 ? name : path,
                    Directory.Exists(System.IO.Path.Combine(path, "DCIM")),
                    drive.TotalSize,
                    drive.AvailableFreeSpace));
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // The card was pulled out while being looked at.
            }
        }

        return [.. volumes.OrderByDescending(v => v.IsCard).ThenBy(v => v.Name, StringComparer.OrdinalIgnoreCase)];
    }

    /// <summary>
    /// Returns where the removable drive holding a path would be mounted, or null if the path is
    /// not on one.
    /// </summary>
    public static string? MountPoint(string path)
    {
        if (OperatingSystem.IsWindows())
        {
            return System.IO.Path.GetPathRoot(path);
        }

        var parts = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var depth = parts switch
        {
            ["Volumes", _, _, ..] when OperatingSystem.IsMacOS() => 2,
            ["run", "media", _, _, _, ..] => 4,
            ["media", var user, _, _, ..] when user == Environment.UserName => 3,
            ["media", _, _, ..] => 2,
            _ => 0
        };

        return depth > 0 ? "/" + string.Join('/', parts.Take(depth)) : null;
    }

    /// <summary>
    /// Decodes a mount point as the Linux mount table writes it, where a space is \040. .NET
    /// passes it on as written.
    /// </summary>
    public static string Unescape(string mountPoint) => Regex.Replace(
        mountPoint,
        @"\\([0-7]{3})",
        match => ((char)Convert.ToInt32(match.Groups[1].Value, 8)).ToString());

    private static bool IsRemovable(DriveInfo drive)
    {
        var path = drive.Name;
        if (OperatingSystem.IsWindows())
        {
            return drive.DriveType == DriveType.Removable;
        }

        // Unix reports a card's drive type by its file system, so the mount point decides.
        return OperatingSystem.IsMacOS()
            ? path.StartsWith("/Volumes/", StringComparison.Ordinal)
            : path.StartsWith("/run/media/", StringComparison.Ordinal)
                || path.StartsWith("/media/", StringComparison.Ordinal);
    }
}
