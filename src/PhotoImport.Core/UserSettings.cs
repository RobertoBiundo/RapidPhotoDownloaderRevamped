using System.Text.Json;

namespace PhotoImport.Core;

/// <summary>
/// What the user has set up. Preferences are the UI's own values, such as the theme.
/// </summary>
public sealed record UserSettings(
    IReadOnlyList<DestinationSetting> Destinations,
    IReadOnlyList<string> JobCodes,
    IReadOnlyDictionary<string, JsonElement> Preferences);
