using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace PhotoImport.Core;

/// <summary>
/// Saves destinations, job codes, preferences and the folders chosen as sources.
/// </summary>
public sealed class SettingsStore(Database database)
{
    /// <summary>
    /// Returns the saved settings, or null if nothing has been saved yet.
    /// </summary>
    public UserSettings? Load()
    {
        using var connection = database.Open();
        var preferences = new Dictionary<string, JsonElement>();
        using (var reader = Query(connection, "SELECT key, value FROM preferences"))
        {
            while (reader.Read())
            {
                preferences[reader.GetString(0)] = JsonSerializer.Deserialize<JsonElement>(reader.GetString(1));
            }
        }

        // Every save writes preferences, so none means a first run rather than emptied lists.
        if (preferences.Count == 0)
        {
            return null;
        }

        var destinations = new List<DestinationSetting>();
        using (var reader = Query(
            connection, "SELECT id, path, types, subfolders, active, file_name FROM destinations ORDER BY position"))
        {
            while (reader.Read())
            {
                destinations.Add(new DestinationSetting(
                    reader.GetInt32(0),
                    reader.GetString(1),
                    [.. reader.GetString(2).Split(',', StringSplitOptions.RemoveEmptyEntries)
                        .Select(Enum.Parse<MediaType>)],
                    reader.GetString(3),
                    reader.GetBoolean(4),
                    reader.GetString(5)));
            }
        }

        return new UserSettings(destinations, Strings(connection, "SELECT code FROM job_codes ORDER BY position"), preferences);
    }

    /// <summary>
    /// Replaces the saved settings in one transaction.
    /// </summary>
    public void Save(UserSettings settings)
    {
        using var connection = database.Open();
        using var transaction = connection.BeginTransaction();

        Run(connection, transaction, "DELETE FROM destinations; DELETE FROM job_codes; DELETE FROM preferences");

        foreach (var (destination, position) in settings.Destinations.Select((d, i) => (d, i)))
        {
            Run(
                connection,
                transaction,
                """
                INSERT INTO destinations (id, position, path, types, subfolders, active, file_name)
                VALUES ($0, $1, $2, $3, $4, $5, $6)
                """,
                destination.Id,
                position,
                destination.Path,
                string.Join(',', destination.Types),
                destination.Subfolders,
                destination.Active,
                destination.FileName);
        }

        foreach (var (code, position) in settings.JobCodes.Distinct().Select((c, i) => (c, i)))
        {
            Run(connection, transaction, "INSERT INTO job_codes (code, position) VALUES ($0, $1)", code, position);
        }

        foreach (var (key, value) in settings.Preferences)
        {
            Run(connection, transaction, "INSERT INTO preferences (key, value) VALUES ($0, $1)", key, value.GetRawText());
        }

        transaction.Commit();
    }

    /// <summary>
    /// The folders the user has chosen as sources.
    /// </summary>
    public IReadOnlyList<string> SourceFolders()
    {
        using var connection = database.Open();
        return Strings(connection, "SELECT path FROM source_folders ORDER BY path");
    }

    /// <summary>
    /// Remembers a folder chosen as a source.
    /// </summary>
    public void RememberSourceFolder(string path)
    {
        using var connection = database.Open();
        Run(connection, null, "INSERT OR IGNORE INTO source_folders (path) VALUES ($0)", path);
    }

    /// <summary>
    /// Removes a folder from the sources. The folder itself is not touched.
    /// </summary>
    public void ForgetSourceFolder(string path)
    {
        using var connection = database.Open();
        Run(connection, null, "DELETE FROM source_folders WHERE path = $0", path);
    }

    private static SqliteDataReader Query(SqliteConnection connection, string sql)
    {
        var command = connection.CreateCommand();
        command.CommandText = sql;
        return command.ExecuteReader();
    }

    private static List<string> Strings(SqliteConnection connection, string sql)
    {
        using var reader = Query(connection, sql);
        var values = new List<string>();
        while (reader.Read())
        {
            values.Add(reader.GetString(0));
        }

        return values;
    }

    private static void Run(
        SqliteConnection connection, SqliteTransaction? transaction, string sql, params object[] values)
    {
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = sql;
        for (var i = 0; i < values.Length; i++)
        {
            command.Parameters.AddWithValue($"${i}", values[i]);
        }

        command.ExecuteNonQuery();
    }
}
