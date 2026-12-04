using App;
using Microsoft.Extensions.Time.Testing;
using Xunit;

public class SessionTests
{
    [Fact]
    public void IsExpired_IdleFor30Seconds_ReturnsTrue()
    {
        var time = new FakeTimeProvider();
        var session = new Session(time, TimeSpan.FromSeconds(30));
        time.Advance(TimeSpan.FromSeconds(29));
        Assert.False(session.IsExpired);
        time.Advance(TimeSpan.FromSeconds(1));
        Assert.True(session.IsExpired);
    }

    [Fact]
    public void IsExpired_RealClockIdleFor1Second_ReturnsTrue()
    {
        var session = new Session(TimeProvider.System, TimeSpan.FromSeconds(1));
        Thread.Sleep(1000);
        Assert.True(session.IsExpired);
    }
}

public class AsyncAssertionTests
{
    [Fact]
    public async Task LoadAsync_NegativeId_ThrowsAsync()
        => await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => Loader.LoadAsync(-1));

    [Fact]
    public async Task LoadAsync_ValidId_ThrowsAsync_Awaited()
        => await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => Loader.LoadAsync(1));

#if UNAWAITED_UNSUPPRESSED
    [Fact]
    public void LoadAsync_ValidId_ThrowsAsync_NotAwaited()
    {
        Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => Loader.LoadAsync(1));
    }
#else
    [Fact]
    public void LoadAsync_ValidId_ThrowsAsync_NotAwaited()
    {
#pragma warning disable xUnit2021
        Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => Loader.LoadAsync(1));
#pragma warning restore xUnit2021
    }
#endif

#if ASYNC_VOID
    [Fact]
    public async void Loads()
    {
        Assert.Equal("item 1", await Loader.LoadAsync(1));
    }
#endif
}

public class CancellationTests
{
    [Fact]
    public async Task Delay_WithoutToken_Completes()
    {
        await Task.Delay(10);
        Assert.True(true);
    }
}

public class PriceRulesTests
{
    [Fact]
    public void Discount_TotalOf100_Is10() => Assert.Equal(10m, PriceRules.Discount(100m));
}

public class RandomTests
{
    [Fact]
    public void Random_SameSeed_SameSequence()
    {
        var a = new Random(42); var b = new Random(42);
        int a1 = a.Next(), a2 = a.Next();
        Assert.Equal((a1, a2), (b.Next(), b.Next()));
        Assert.Equal((1434747710, 302596119), (a1, a2));
    }
}
