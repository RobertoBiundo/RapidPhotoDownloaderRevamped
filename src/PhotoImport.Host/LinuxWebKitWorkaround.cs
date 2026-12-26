using System.Runtime.InteropServices;

namespace PhotoImport.Host;

/// <summary>
/// Works around WebKitGTK showing a blank window with the NVIDIA driver.
/// </summary>
public static partial class LinuxWebKitWorkaround
{
    private const string Variable = "WEBKIT_DISABLE_DMABUF_RENDERER";

    /// <summary>
    /// Disables the DMA-BUF renderer on NVIDIA systems, unless the user already set the variable.
    /// </summary>
    public static void Apply()
    {
        if (OperatingSystem.IsLinux() && Directory.Exists("/sys/module/nvidia"))
        {
            // Environment.SetEnvironmentVariable is not visible to native libraries on Unix.
            _ = SetEnv(Variable, "1", 0);
        }
    }

    [LibraryImport("libc", EntryPoint = "setenv", StringMarshalling = StringMarshalling.Utf8)]
    private static partial int SetEnv(string name, string value, int overwrite);
}
