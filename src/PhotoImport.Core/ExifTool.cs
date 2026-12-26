using System.ComponentModel;
using System.Diagnostics;
using System.Text;

namespace PhotoImport.Core;

/// <summary>
/// Runs the exiftool command line program.
/// </summary>
public static class ExifTool
{
    /// <summary>
    /// Runs exiftool and returns its standard output. Arguments go through standard input, so any
    /// number of files fits. A non-zero exit is not an error: one unreadable file causes it.
    /// </summary>
    public static async Task<byte[]> RunAsync(IEnumerable<string> arguments, CancellationToken cancellation)
    {
        var start = new ProcessStartInfo("exiftool")
        {
            ArgumentList = { "-charset", "filename=utf8", "-@", "-" },
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false),
            CreateNoWindow = true
        };

        using var process = Start(start);
        try
        {
            using var output = new MemoryStream();
            var reading = process.StandardOutput.BaseStream.CopyToAsync(output, cancellation);
            var errors = process.StandardError.ReadToEndAsync(cancellation);
            foreach (var argument in arguments)
            {
                await process.StandardInput.WriteLineAsync(argument);
            }

            process.StandardInput.Close();
            await Task.WhenAll(reading, errors);
            await process.WaitForExitAsync(cancellation);
            return output.ToArray();
        }
        catch (OperationCanceledException)
        {
            process.Kill();
            throw;
        }
    }

    private static Process Start(ProcessStartInfo start)
    {
        try
        {
            return Process.Start(start)!;
        }
        catch (Win32Exception e)
        {
            throw new InvalidOperationException("ExifTool is needed to read photos and was not found.", e);
        }
    }
}
