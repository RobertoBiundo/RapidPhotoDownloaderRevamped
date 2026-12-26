namespace PhotoImport.Core;

/// <summary>
/// The items removed from the source and the files that would not go.
/// </summary>
public sealed record DeleteResult(IReadOnlyList<int> Deleted, IReadOnlyList<FileFailure> Failed);
