namespace App;

public sealed class Session(TimeProvider time, TimeSpan idleLimit)
{
    private readonly DateTimeOffset _lastSeen = time.GetUtcNow();
    public bool IsExpired => time.GetUtcNow() - _lastSeen >= idleLimit;
}

internal static class PriceRules
{
    internal static decimal Discount(decimal total) => total >= 100m ? total * 0.10m : 0m;
}

public static class Loader
{
    public static async Task<string> LoadAsync(int id)
    {
        await Task.Yield();
        ArgumentOutOfRangeException.ThrowIfNegative(id);
        return $"item {id}";
    }
}
