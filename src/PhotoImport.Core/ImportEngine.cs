using System.Runtime.InteropServices;
using System.Security.Cryptography;
using Microsoft.Win32.SafeHandles;

namespace PhotoImport.Core;

/// <summary>
/// Copies files to a temporary name, reads them back to verify, then renames them into place.
/// </summary>
public static class ImportEngine
{
    private const int BufferSize = 1 << 20;

    /// <summary>
    /// Copies every job, carrying on past files that fail. Cancelling keeps the files already done
    /// and removes the one in flight.
    /// </summary>
    public static async Task<ImportResult> RunAsync(
        IReadOnlyList<ImportJob> jobs,
        bool overwrite,
        IProgress<ImportProgress>? progress = null,
        CancellationToken cancellation = default)
    {
        var copied = new List<ImportJob>();
        var failed = new List<FileFailure>();
        var total = jobs.Sum(job => job.SizeBytes) * 2;
        long done = 0;
        long before = 0;

        void Advance(int bytes) => progress?.Report(new ImportProgress(done = Math.Min(total, done + bytes), total));

        // All destinations are checked before the first file, and created so that one which goes
        // missing later is recognised as disconnected rather than silently created again.
        var roots = jobs.Select(job => job.Root).Distinct().ToList();
        roots.ForEach(DestinationPath.EnsureAvailable);
        roots.ForEach(root => Directory.CreateDirectory(root));

        foreach (var job in jobs)
        {
            if (cancellation.IsCancellationRequested)
            {
                break;
            }

            if (!Directory.Exists(job.Root))
            {
                failed.Add(new FileFailure(job.Destination, "The destination was disconnected."));
                break;
            }

            try
            {
                await CopyAsync(job, overwrite, Advance, cancellation);
                copied.Add(job);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // Nothing else can be copied from a card that has been pulled out.
                if (!Directory.Exists(Path.GetDirectoryName(job.Source)))
                {
                    failed.Add(new FileFailure(job.Source, "The source was disconnected."));
                    break;
                }

                failed.Add(new FileFailure(job.Destination, e.Message));
            }

            // A failed file must not hold the bar back.
            before += job.SizeBytes * 2;
            done = Math.Min(total, before);
            progress?.Report(new ImportProgress(done, total));
        }

        return new ImportResult(copied, failed, cancellation.IsCancellationRequested);
    }

    private static async Task CopyAsync(
        ImportJob job, bool overwrite, Action<int> advance, CancellationToken cancellation)
    {
        if (!overwrite && File.Exists(job.Destination))
        {
            throw new IOException("A file with this name already exists.");
        }

        var folder = Path.GetDirectoryName(job.Destination)!;
        Directory.CreateDirectory(folder);
        var temporary = Path.Combine(folder, $".{Guid.NewGuid():N}.part");

        try
        {
            byte[] expected;
            await using (var target = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None, 0))
            {
                expected = await HashAsync(job.Source, target, advance, cancellation);
                target.Flush(true);
                DropCache(target.SafeFileHandle);
            }

            var actual = await HashAsync(temporary, null, advance, cancellation);
            if (!actual.AsSpan().SequenceEqual(expected))
            {
                throw new IOException("Verification failed: the copy differs from the original.");
            }

            File.SetLastWriteTimeUtc(temporary, File.GetLastWriteTimeUtc(job.Source));
            File.Move(temporary, job.Destination, overwrite);
        }
        finally
        {
            // Deleting in a folder that has vanished throws, hiding the real error.
            if (File.Exists(temporary))
            {
                File.Delete(temporary);
            }
        }
    }

    private static async Task<byte[]> HashAsync(
        string path, Stream? copy, Action<int> advance, CancellationToken cancellation)
    {
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        await using var source = new FileStream(
            path, FileMode.Open, FileAccess.Read, FileShare.Read, 0, FileOptions.SequentialScan | FileOptions.Asynchronous);
        var buffer = new byte[BufferSize];
        int read;

        while ((read = await source.ReadAsync(buffer, cancellation)) > 0)
        {
            hash.AppendData(buffer, 0, read);
            if (copy is not null)
            {
                await copy.WriteAsync(buffer.AsMemory(0, read), cancellation);
            }

            advance(read);
        }

        return hash.GetHashAndReset();
    }

    // Without this the verification would read back from memory rather than from the disk.
    private static void DropCache(SafeFileHandle file)
    {
        if (OperatingSystem.IsLinux())
        {
            const int DontNeed = 4;
            _ = PosixFadvise(file, 0, 0, DontNeed);
        }
    }

    [DllImport("libc", EntryPoint = "posix_fadvise")]
    private static extern int PosixFadvise(SafeFileHandle file, long offset, long length, int advice);
}
