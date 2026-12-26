namespace PhotoImport.Core;

/// <summary>
/// Where the UI wants one file of an item to go. The path must lie inside the destination root. A
/// file name holding {seq} is numbered before use, continuing from the names in its folder that
/// match the series pattern.
/// </summary>
public sealed record ImportTarget(int ItemId, MediaType Type, string Root, string Path, string? Series = null);
