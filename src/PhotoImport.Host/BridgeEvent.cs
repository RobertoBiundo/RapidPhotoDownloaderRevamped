namespace PhotoImport.Host;

/// <summary>
/// Something the UI did not ask for, such as progress.
/// </summary>
public sealed record BridgeEvent(string Event, object Payload);
