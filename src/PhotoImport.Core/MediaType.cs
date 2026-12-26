using System.Text.Json.Serialization;

namespace PhotoImport.Core;

/// <summary>
/// The type of one file, as destinations choose what they accept.
/// </summary>
public enum MediaType
{
    [JsonStringEnumMemberName("RAW")]
    Raw,

    [JsonStringEnumMemberName("JPEG")]
    Jpeg,

    Video
}
