using System.Runtime.InteropServices;
using Microsoft.VisualStudio.TestTools.UnitTesting;

[TestClass]
public class FrameworkTests
{
    [TestMethod]
    public void RunsOnNetFramework()
    {
        System.Console.WriteLine(RuntimeInformation.FrameworkDescription);
        StringAssert.StartsWith(RuntimeInformation.FrameworkDescription, ".NET Framework");
    }
}
