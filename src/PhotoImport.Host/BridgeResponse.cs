namespace PhotoImport.Host;

/// <summary>
/// The reply to a <see cref="BridgeRequest"/> with the same id.
/// </summary>
public sealed record BridgeResponse(int Id, bool Ok, object? Payload, string? Error);
