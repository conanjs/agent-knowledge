namespace TUnitAot;

public class CalcTests
{
    [Test]
    public async Task Adds() => await Assert.That(2 + 3).IsEqualTo(5);

    [Test]
    [Arguments(2, 3, 5)]
    [Arguments(-1, 1, 0)]
    [Arguments(2, 2, 5)]
    public async Task Sum(int a, int b, int expected) => await Assert.That(a + b).IsEqualTo(expected);

    [Test]
    public async Task IsNativeAot() => await Assert.That(System.Runtime.CompilerServices.RuntimeFeature.IsDynamicCodeSupported).IsFalse();
}

