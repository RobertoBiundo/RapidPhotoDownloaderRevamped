using System.Globalization;
using Microsoft.Data.Sqlite;

namespace PhotoImport.Core;

/// <summary>
/// The record of files imported on this computer, so they can be marked next time.
/// </summary>
public sealed class ImportHistory(Database database)
{
    /// <summary>
    /// Returns every record, one for each place a file was copied to.
    /// </summary>
    public IReadOnlyList<HistoryEntry> All()
    {
        using var connection = database.Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT name, size, captured_at, imported_at, destination FROM imported_files";
        using var reader = command.ExecuteReader();
        var entries = new List<HistoryEntry>();
        while (reader.Read())
        {
            entries.Add(new HistoryEntry(
                reader.GetString(0),
                reader.GetInt64(1),
                Date(reader.GetString(2)),
                Date(reader.GetString(3)),
                reader.GetString(4)));
        }

        return entries;
    }

    /// <summary>
    /// Records imported files, replacing earlier records of the same copies.
    /// </summary>
    public void Add(IReadOnlyCollection<HistoryEntry> entries)
    {
        if (entries.Count == 0)
        {
            return;
        }

        using var connection = database.Open();
        using var transaction = connection.BeginTransaction();
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText =
            """
            INSERT OR REPLACE INTO imported_files (name, size, captured_at, imported_at, destination)
            VALUES ($name, $size, $captured, $imported, $destination)
            """;
        var name = command.Parameters.Add("$name", SqliteType.Text);
        var size = command.Parameters.Add("$size", SqliteType.Integer);
        var captured = command.Parameters.Add("$captured", SqliteType.Text);
        var imported = command.Parameters.Add("$imported", SqliteType.Text);
        var destination = command.Parameters.Add("$destination", SqliteType.Text);

        foreach (var entry in entries)
        {
            name.Value = entry.Name;
            size.Value = entry.SizeBytes;
            captured.Value = Text(entry.CapturedAt);
            imported.Value = Text(entry.ImportedAt);
            destination.Value = entry.Destination;
            command.ExecuteNonQuery();
        }

        transaction.Commit();
    }

    private static string Text(DateTime date) => date.ToString("O", CultureInfo.InvariantCulture);

    private static DateTime Date(string text) =>
        DateTime.Parse(text, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind);
}
