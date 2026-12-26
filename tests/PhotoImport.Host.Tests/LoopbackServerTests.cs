using System.Net;
using System.Text;

namespace PhotoImport.Host.Tests;

public sealed class LoopbackServerTests : IDisposable
{
    private readonly DirectoryInfo _temp = Directory.CreateTempSubdirectory();
    private readonly LoopbackServer _server;
    private readonly HttpClient _client = new();

    public LoopbackServerTests()
    {
        var web = _temp.CreateSubdirectory("wwwroot");
        File.WriteAllText(Path.Combine(web.FullName, "index.html"), "app");
        File.WriteAllText(Path.Combine(_temp.FullName, "secret.txt"), "secret");

        _server = new LoopbackServer(
            web.FullName,
            (id, large, _) => Task.FromResult<byte[]?>(id == 1 ? Encoding.UTF8.GetBytes(large ? "large" : "small") : null));
    }

    [Theory]
    [InlineData("index.html", "app")]
    [InlineData("thumb/1", "small")]
    [InlineData("preview/1", "large")]
    public async Task ServesSessionContent(string path, string expected)
    {
        Assert.Equal(expected, await _client.GetStringAsync(new Uri(_server.BaseUri, path)));
    }

    [Theory]
    [InlineData("/index.html")]
    [InlineData("/0123456789ABCDEF0123456789ABCDEF/index.html")]
    public async Task RejectsRequestsWithoutTheToken(string path)
    {
        var response = await _client.GetAsync(new Uri(_server.BaseUri, path));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData("..%2Fsecret.txt")]
    [InlineData("%2Fetc%2Fpasswd")]
    [InlineData("thumb/-1")]
    [InlineData("thumb/2")]
    public async Task RejectsPathsOutsideTheSessionContent(string path)
    {
        var response = await _client.GetAsync(new Uri(_server.BaseUri.AbsoluteUri + path));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    public void Dispose()
    {
        _client.Dispose();
        _server.Dispose();
        _temp.Delete(true);
    }
}
