using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;

namespace PhotoImport.Host;

/// <summary>
/// Serves the UI and previews on the loopback interface only, behind a per-session token.
/// </summary>
public sealed class LoopbackServer : IDisposable
{
    private readonly HttpListener _listener = new();
    private readonly string _webRoot;
    private readonly Func<int, bool, CancellationToken, Task<byte[]?>> _previews;
    private readonly string _token = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));

    /// <summary>
    /// Starts listening on a free port. The previews source is given an item id and whether the
    /// large view is wanted.
    /// </summary>
    public LoopbackServer(string webRoot, Func<int, bool, CancellationToken, Task<byte[]?>> previews)
    {
        _webRoot = Path.GetFullPath(webRoot) + Path.DirectorySeparatorChar;
        _previews = previews;

        var port = FindFreePort();
        BaseUri = new Uri($"http://127.0.0.1:{port}/{_token}/");
        _listener.Prefixes.Add($"http://127.0.0.1:{port}/");
        _listener.Start();
        _ = AcceptAsync();
    }

    /// <summary>
    /// Root address of this session, including the token.
    /// </summary>
    public Uri BaseUri { get; }

    /// <summary>
    /// Stops the listener.
    /// </summary>
    public void Dispose() => _listener.Close();

    private static int FindFreePort()
    {
        using var probe = new TcpListener(IPAddress.Loopback, 0);
        probe.Start();
        return ((IPEndPoint)probe.LocalEndpoint).Port;
    }

    private async Task AcceptAsync()
    {
        while (_listener.IsListening)
        {
            try
            {
                var context = await _listener.GetContextAsync();
                _ = RespondAsync(context);
            }
            catch (Exception e) when (e is HttpListenerException or ObjectDisposedException)
            {
                return;
            }
        }
    }

    private async Task RespondAsync(HttpListenerContext context)
    {
        var response = context.Response;
        try
        {
            var relative = Relative(context.Request.Url!.AbsolutePath);
            if (relative is not null && Preview(relative) is var (id, large))
            {
                await SendPreviewAsync(response, id, large);
                return;
            }

            var file = relative is null ? null : Resolve(relative);
            if (file is null)
            {
                response.StatusCode = (int)HttpStatusCode.NotFound;
                return;
            }

            response.ContentType = Path.GetExtension(file) switch
            {
                ".html" => "text/html; charset=utf-8",
                ".js" => "text/javascript; charset=utf-8",
                ".css" => "text/css; charset=utf-8",
                ".svg" => "image/svg+xml",
                ".jpg" => "image/jpeg",
                ".woff2" => "font/woff2",
                _ => "application/octet-stream"
            };
            response.Headers["Cache-Control"] = "private, max-age=3600";

            await using var stream = File.OpenRead(file);
            response.ContentLength64 = stream.Length;
            await stream.CopyToAsync(response.OutputStream);
        }
        catch (Exception e) when (e is IOException or HttpListenerException or UnauthorizedAccessException)
        {
            // The webview cancels requests for thumbnails that scroll out of view.
        }
        finally
        {
            try
            {
                response.Close();
            }
            catch (Exception e) when (e is HttpListenerException or InvalidOperationException)
            {
            }
        }
    }

    private async Task SendPreviewAsync(HttpListenerResponse response, int id, bool large)
    {
        byte[]? image = null;
        try
        {
            image = await _previews(id, large, CancellationToken.None);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidOperationException)
        {
            // The card may have been pulled out since it was scanned.
        }

        if (image is null)
        {
            response.StatusCode = (int)HttpStatusCode.NotFound;
            return;
        }

        response.ContentType = "image/jpeg";
        response.Headers["Cache-Control"] = "private, max-age=3600";
        response.ContentLength64 = image.Length;
        await response.OutputStream.WriteAsync(image);
    }

    private string? Relative(string requestPath)
    {
        var prefix = $"/{_token}/";
        return requestPath.StartsWith(prefix, StringComparison.Ordinal)
            ? Uri.UnescapeDataString(requestPath[prefix.Length..])
            : null;
    }

    private static (int Id, bool Large)? Preview(string relative)
    {
        var parts = relative.Split('/');
        return parts is ["thumb" or "preview", var number] && int.TryParse(number, out var id) && id >= 0
            ? (id, parts[0] == "preview")
            : null;
    }

    private string? Resolve(string relative)
    {
        var file = Path.GetFullPath(Path.Combine(_webRoot, relative));
        return file.StartsWith(_webRoot, StringComparison.Ordinal) && File.Exists(file) ? file : null;
    }
}
