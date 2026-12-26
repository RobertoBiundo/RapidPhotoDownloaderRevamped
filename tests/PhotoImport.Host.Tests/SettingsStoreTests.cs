using System.Text.Json;
using Microsoft.Data.Sqlite;
using PhotoImport.Core;

namespace PhotoImport.Host.Tests;

public sealed class SettingsStoreTests : IDisposable
{
    private readonly DirectoryInfo _temp = Directory.CreateTempSubdirectory();
    private readonly string _file;

    public SettingsStoreTests()
    {
        _file = Path.Combine(_temp.FullName, "db");
    }

    [Fact]
    public void KeepsSettingsAcrossRestartsIncludingEmptiedLists()
    {
        var store = new SettingsStore(new Database(_file));
        Assert.Null(store.Load());

        store.Save(new UserSettings(
            [new DestinationSetting(2, "~/Pictures", [MediaType.Raw, MediaType.Jpeg], "{YYYY}", false)],
            [],
            new Dictionary<string, JsonElement> { ["dark"] = JsonSerializer.SerializeToElement(true) }));

        var loaded = new SettingsStore(new Database(_file)).Load()!;

        var destination = Assert.Single(loaded.Destinations);
        Assert.Equal([MediaType.Raw, MediaType.Jpeg], destination.Types);
        Assert.False(destination.Active);
        Assert.Empty(loaded.JobCodes);
        Assert.True(loaded.Preferences["dark"].GetBoolean());
    }

    [Fact]
    public void ReportsRememberedAndOpenSourcesAsTheyComeAndGo()
    {
        var store = new SettingsStore(new Database(_file));
        var card = Path.Combine(_temp.FullName, "card");
        store.RememberSourceFolder(card);
        var monitor = new SourceMonitor(store, () => []) { Open = card };

        Assert.False(monitor.Snapshot().Open!.Available);

        Directory.CreateDirectory(card);

        Assert.True(monitor.Snapshot().Open!.Available);
        Assert.Equal(new SourceFolder(card, true), Assert.Single(monitor.Snapshot().Folders));

        store.ForgetSourceFolder(card);
        Assert.Empty(monitor.Snapshot().Folders);
    }

    [Fact]
    public void UpgradesAVersion1DatabaseKeepingWhatItHeld()
    {
        using (var connection = new SqliteConnection($"Data Source={_file};Pooling=False"))
        {
            connection.Open();
            using var command = connection.CreateCommand();
            command.CommandText = """
                CREATE TABLE destinations (
                    id INTEGER PRIMARY KEY, position INTEGER NOT NULL, path TEXT NOT NULL,
                    types TEXT NOT NULL, subfolders TEXT NOT NULL, active INTEGER NOT NULL);
                CREATE TABLE preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE imported_files (
                    name TEXT NOT NULL COLLATE NOCASE, size INTEGER NOT NULL, captured_at TEXT NOT NULL,
                    imported_at TEXT NOT NULL, destination TEXT NOT NULL,
                    PRIMARY KEY (name, size, captured_at));
                INSERT INTO destinations VALUES (1, 0, '~/Pictures', 'Raw', '{YYYY}', 1);
                INSERT INTO preferences VALUES ('dark', 'true');
                INSERT INTO imported_files VALUES ('a.nef', 1, '2026-01-01T00:00:00', '2026-01-02T00:00:00', '/a');
                PRAGMA user_version = 1;
                """;
            command.ExecuteNonQuery();
        }

        var database = new Database(_file);

        Assert.Equal("", Assert.Single(new SettingsStore(database).Load()!.Destinations).FileName);
        Assert.Equal("/a", Assert.Single(new ImportHistory(database).All()).Destination);
    }

    public void Dispose() => _temp.Delete(true);
}
