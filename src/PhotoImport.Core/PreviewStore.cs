using System.ComponentModel;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;

namespace PhotoImport.Core;

/// <summary>
/// Produces the JPEG shown for an item. Embedded previews are read straight out of the file; other
/// files are resized once and cached.
/// </summary>
public sealed class PreviewStore(string cacheFolder)
{
    private const int ThumbnailWidth = 640;
    private const int LargeWidth = 1920;

    private readonly SemaphoreSlim _generating = new(Math.Max(2, Environment.ProcessorCount / 2));

    /// <summary>
    /// Returns a grid thumbnail or a large view, or null if the file has nothing to show.
    /// </summary>
    public async Task<byte[]?> GetAsync(ScannedMedia media, bool large, CancellationToken cancellation = default)
    {
        var file = media.Files[0];
        if ((large ? media.Large : media.Thumbnail) is { } embedded)
        {
            return JpegOrientation.Apply(await ReadAsync(file.Path, embedded, cancellation), media.Orientation);
        }

        // The webview shows a plain JPEG as it is, orientation included.
        if (large && file.Type == MediaType.Jpeg && Path.GetExtension(file.Path).StartsWith(".j", StringComparison.OrdinalIgnoreCase))
        {
            return await File.ReadAllBytesAsync(file.Path, cancellation);
        }

        var cached = CachePath(file, large);
        if (File.Exists(cached))
        {
            return JpegOrientation.Apply(await File.ReadAllBytesAsync(cached, cancellation), media.Orientation);
        }

        await _generating.WaitAsync(cancellation);
        try
        {
            var image = await GenerateAsync(file, large ? LargeWidth : ThumbnailWidth, cancellation);
            if (image is null)
            {
                return null;
            }

            Directory.CreateDirectory(cacheFolder);
            AtomicFile.Write(cached, image);
            return JpegOrientation.Apply(image, media.Orientation);
        }
        finally
        {
            _generating.Release();
        }
    }

    private static async Task<byte[]> ReadAsync(string path, EmbeddedImage image, CancellationToken cancellation)
    {
        await using var stream = File.OpenRead(path);
        stream.Position = image.Offset;
        var bytes = new byte[image.Length];
        await stream.ReadExactlyAsync(bytes, cancellation);
        return bytes;
    }

    private string CachePath(MediaFile file, bool large)
    {
        var key = $"{file.Path}|{file.SizeBytes}|{File.GetLastWriteTimeUtc(file.Path).Ticks}|{large}";
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key)));
        return Path.Combine(cacheFolder, hash + ".jpg");
    }

    private static async Task<byte[]?> GenerateAsync(MediaFile file, int width, CancellationToken cancellation)
    {
        if (file.Type != MediaType.Raw)
        {
            return await ScaleAsync(file.Path, null, width, file.Type, cancellation);
        }

        // Formats whose previews ExifTool cannot give an offset for, such as CR3.
        foreach (var tag in new[] { "-PreviewImage", "-JpgFromRaw", "-ThumbnailImage" })
        {
            var preview = await ExifTool.RunAsync(["-b", tag, file.Path], cancellation);
            if (preview.Length > 0)
            {
                return await ScaleAsync("pipe:0", preview, width, MediaType.Jpeg, cancellation);
            }
        }

        return null;
    }

    private static async Task<byte[]?> ScaleAsync(
        string input, byte[]? data, int width, MediaType type, CancellationToken cancellation)
    {
        var start = new ProcessStartInfo("ffmpeg")
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true
        };

        // Photos keep their stored orientation, which is added back afterwards.
        string[] rotation = type == MediaType.Jpeg ? ["-noautorotate"] : [];
        foreach (var argument in (string[])
        [
            "-v", "error", .. rotation, "-i", input, "-frames:v", "1",
            "-vf", $"scale='min({width},iw)':-2", "-q:v", "4", "-f", "image2pipe", "-c:v", "mjpeg", "pipe:1"
        ])
        {
            start.ArgumentList.Add(argument);
        }

        Process process;
        try
        {
            process = Process.Start(start)!;
        }
        catch (Win32Exception)
        {
            return null;
        }

        using (process)
        {
            try
            {
                using var output = new MemoryStream();
                var reading = process.StandardOutput.BaseStream.CopyToAsync(output, cancellation);
                var errors = process.StandardError.ReadToEndAsync(cancellation);
                try
                {
                    if (data is not null)
                    {
                        await process.StandardInput.BaseStream.WriteAsync(data, cancellation);
                    }

                    process.StandardInput.Close();
                }
                catch (IOException)
                {
                    // ffmpeg stops reading once it has its frame.
                }

                await Task.WhenAll(reading, errors);
                await process.WaitForExitAsync(cancellation);
                return process.ExitCode == 0 && output.Length > 0 ? output.ToArray() : null;
            }
            catch (OperationCanceledException)
            {
                process.Kill();
                throw;
            }
        }
    }
}
