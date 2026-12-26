using PhotoImport.Core;

namespace PhotoImport.Host.Tests;

public sealed class VolumesTests
{
    [Fact]
    public void DecodesMountPointsWithSpaces()
    {
        Assert.Equal("/run/media/me/NIKON D750", Volumes.Unescape(@"/run/media/me/NIKON\040D750"));
        Assert.Equal(@"/media/back\slash", Volumes.Unescape(@"/media/back\134slash"));
    }

    [Fact]
    public void FindsWhereARemovableDriveWouldBeMounted()
    {
        if (!OperatingSystem.IsLinux())
        {
            return;
        }

        Assert.Equal("/run/media/me/DISK", Volumes.MountPoint("/run/media/me/DISK/2026/a.nef"));
        Assert.Equal("/media/DISK", Volumes.MountPoint("/media/DISK/2026/a.nef"));
        Assert.Equal($"/media/{Environment.UserName}/DISK", Volumes.MountPoint($"/media/{Environment.UserName}/DISK/a.nef"));
        Assert.Null(Volumes.MountPoint("/home/me/Pictures/a.nef"));
    }
}
