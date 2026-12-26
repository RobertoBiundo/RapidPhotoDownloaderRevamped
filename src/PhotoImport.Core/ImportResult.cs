namespace PhotoImport.Core;

/// <summary>
/// The outcome of an import. Copied files are all verified.
/// </summary>
public sealed record ImportResult(
    IReadOnlyList<ImportJob> Copied,
    IReadOnlyList<FileFailure> Failed,
    bool Cancelled);
