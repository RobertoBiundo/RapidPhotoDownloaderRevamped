namespace PhotoImport.Core;

/// <summary>
/// Synthetic library used to benchmark the UI with more files than a card to hand has.
/// </summary>
public static class SampleLibrary
{
    /// <summary>
    /// Builds a repeatable list of items, newest day first.
    /// </summary>
    public static IReadOnlyList<MediaItem> Create(int count)
    {
        var newest = new DateTime(2026, 12, 24, 18, 0, 0);
        var items = new MediaItem[count];
        var day = 0;
        var indexInDay = 0;

        for (var i = 0; i < count; i++, indexInDay++)
        {
            // Uneven day sizes, so the timeline looks like a real card.
            if (indexInDay == DaySize(day))
            {
                day++;
                indexInDay = 0;
            }

            var isVideo = i % 17 == 9;
            var isJpeg = !isVideo && i % 5 == 2;
            // One to three shoots a day, separated by breaks of 90 to 230 minutes.
            var session = indexInDay * (1 + (day + 1) % 3) / DaySize(day);
            var minutesBack = indexInDay + session * (90 + day % 3 * 70);
            var capturedAt = newest.AddDays(-day * 2).AddMinutes(-minutesBack);
            var number = (count - i).ToString("D5");
            var extension = isJpeg ? "JPG" : "CR3";

            items[i] = new MediaItem(
                i,
                isVideo ? $"MVI_{number}.MP4" : $"IMG_{number}.{extension}",
                isVideo ? MediaKind.Video : MediaKind.Photo,
                capturedAt,
                isVideo ? 180_000_000 + i % 90 * 1_000_000 : 24_000_000 + i % 70 * 100_000,
                !isVideo && !isJpeg && i % 3 == 0 ? $"IMG_{number}.JPG" : null);
        }

        return items;
    }

    private static int DaySize(int day) => 40 + day * 97 % 260;
}
