using System.Text.Json;

namespace PhotoImport.Host;

/// <summary>
/// A command sent by the UI.
/// </summary>
public sealed record BridgeRequest(int Id, string Command, JsonElement? Payload);
