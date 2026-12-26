using System.Runtime.InteropServices;
using Photino.NET;

namespace PhotoImport.Host;

/// <summary>
/// Reduces how much WebKitGTK keeps in memory while scrolling thumbnails.
/// </summary>
public static partial class LinuxWebKitMemory
{
    private const int DocumentViewer = 0;

    /// <summary>
    /// Switches to the cache model with no in-memory resource cache, once the window exists.
    /// </summary>
    public static PhotinoWindow LimitWebKitCache(this PhotinoWindow window) =>
        OperatingSystem.IsLinux()
            ? window.RegisterWindowCreatedHandler((_, _) => SetCacheModel(GetDefaultContext(), DocumentViewer))
            : window;

    [LibraryImport("libwebkit2gtk-4.1.so.0", EntryPoint = "webkit_web_context_get_default")]
    private static partial IntPtr GetDefaultContext();

    [LibraryImport("libwebkit2gtk-4.1.so.0", EntryPoint = "webkit_web_context_set_cache_model")]
    private static partial void SetCacheModel(IntPtr context, int model);
}
