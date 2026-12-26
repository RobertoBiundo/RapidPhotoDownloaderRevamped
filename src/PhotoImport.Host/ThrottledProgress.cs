namespace PhotoImport.Host;

/// <summary>
/// Reports at most ten times a second, plus the last value, so the UI is not flooded. Reports are
/// handled on the caller's thread, which keeps them in order.
/// </summary>
public sealed class ThrottledProgress<T>(Action<T> report, Func<T, bool> isLast) : IProgress<T>
{
    private const int IntervalMs = 100;

    private long _previous;

    /// <summary>
    /// Passes the value on if it is time to.
    /// </summary>
    public void Report(T value)
    {
        var now = Environment.TickCount64;
        if (now - _previous < IntervalMs && !isLast(value))
        {
            return;
        }

        _previous = now;
        report(value);
    }
}
