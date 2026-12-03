#:property UseAppHost=false
#:property PublishAot=false
using System.Runtime.InteropServices;
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSArchitecture} {RuntimeInformation.OSDescription}");
Console.WriteLine($"ProcessPath={Environment.ProcessPath}");
