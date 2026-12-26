namespace PhotoImport.Core;

/// <summary>
/// Previews extracted from a RAW file carry no orientation of their own, so it is added back.
/// </summary>
public static class JpegOrientation
{
    /// <summary>
    /// Returns the JPEG with an EXIF orientation block after its start marker.
    /// </summary>
    public static byte[] Apply(byte[] jpeg, int orientation)
    {
        if (orientation is < 2 or > 8 || jpeg is not [0xFF, 0xD8, ..])
        {
            return jpeg;
        }

        byte[] exif =
        [
            0xFF, 0xE1, 0x00, 0x22,
            (byte)'E', (byte)'x', (byte)'i', (byte)'f', 0, 0,
            (byte)'M', (byte)'M', 0x00, 0x2A, 0, 0, 0, 8,
            0x00, 0x01,
            0x01, 0x12, 0x00, 0x03, 0, 0, 0, 1, 0x00, (byte)orientation, 0, 0,
            0, 0, 0, 0
        ];

        return [0xFF, 0xD8, .. exif, .. jpeg.AsSpan(2)];
    }
}
