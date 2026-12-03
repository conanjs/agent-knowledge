namespace MsAot;

[TestClass]
public sealed class CalcTests
{
    [TestMethod]
    public void Adds() => Assert.AreEqual(6, 2 + 3);

    [TestMethod]
    [DataRow(2, 3, 5)]
    [DataRow(-1, 1, 0)]
    [DataRow(2, 2, 4)]
    public void Sum(int a, int b, int expected) => Assert.AreEqual(expected, a + b);

    [TestMethod]
    public void RuntimeKind() => Console.WriteLine($"dynamic code supported: {System.Runtime.CompilerServices.RuntimeFeature.IsDynamicCodeSupported}");
}
