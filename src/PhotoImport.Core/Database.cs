using Microsoft.Data.Sqlite;

namespace PhotoImport.Core;

/// <summary>
/// The one SQLite file holding settings, job codes, destinations and the import history.
/// </summary>
public sealed class Database
{
    private const int CorruptError = 11;
    private const int NotADatabaseError = 26;

    private const string Schema = """
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS destinations (
            id INTEGER PRIMARY KEY,
            position INTEGER NOT NULL,
            path TEXT NOT NULL,
            types TEXT NOT NULL,
            subfolders TEXT NOT NULL,
            active INTEGER NOT NULL,
            file_name TEXT NOT NULL DEFAULT '');
        CREATE TABLE IF NOT EXISTS job_codes (
            code TEXT PRIMARY KEY,
            position INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS preferences (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS source_folders (
            path TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS imported_files (
            name TEXT NOT NULL COLLATE NOCASE,
            size INTEGER NOT NULL,
            captured_at TEXT NOT NULL,
            imported_at TEXT NOT NULL,
            destination TEXT NOT NULL,
            PRIMARY KEY (name, size, captured_at, destination));
        PRAGMA user_version = 2;
        """;

    // Version 1 kept one destination per imported file and had no file name templates.
    private const string UpgradeFromVersion1 = """
        BEGIN;
        ALTER TABLE destinations ADD COLUMN file_name TEXT NOT NULL DEFAULT '';
        ALTER TABLE imported_files RENAME TO imported_files_old;
        CREATE TABLE imported_files (
            name TEXT NOT NULL COLLATE NOCASE,
            size INTEGER NOT NULL,
            captured_at TEXT NOT NULL,
            imported_at TEXT NOT NULL,
            destination TEXT NOT NULL,
            PRIMARY KEY (name, size, captured_at, destination));
        INSERT INTO imported_files SELECT * FROM imported_files_old;
        DROP TABLE imported_files_old;
        PRAGMA user_version = 2;
        COMMIT;
        """;

    private readonly string _connectionString;

    /// <summary>
    /// Opens or creates the database. A damaged file is set aside and a new one started.
    /// </summary>
    public Database(string path)
    {
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(System.IO.Path.GetFullPath(path))!);
        _connectionString = new SqliteConnectionStringBuilder { DataSource = path, Pooling = false }.ToString();

        try
        {
            CreateSchema();
        }
        catch (SqliteException e) when (e.SqliteErrorCode is CorruptError or NotADatabaseError)
        {
            File.Move(path, path + ".damaged", true);
            CreateSchema();
        }
    }

    /// <summary>
    /// Returns a new open connection, for the caller to dispose.
    /// </summary>
    public SqliteConnection Open()
    {
        var connection = new SqliteConnection(_connectionString);
        connection.Open();
        return connection;
    }

    private void CreateSchema()
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "PRAGMA user_version";
        if (command.ExecuteScalar() is 1L)
        {
            command.CommandText = UpgradeFromVersion1;
            command.ExecuteNonQuery();
        }

        command.CommandText = Schema;
        command.ExecuteNonQuery();
    }
}
