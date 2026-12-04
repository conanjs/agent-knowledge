using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
#if NETFRAMEWORK
// .NET Framework's RuntimeFeature has no DefaultImplementationsOfInterfaces constant; ask with the string, if the API exists
var isSupported = typeof(RuntimeFeature).GetMethod("IsSupported", new[] { typeof(string) });
string dim = isSupported is null ? "RuntimeFeature.IsSupported not present" : isSupported.Invoke(null, new object[] { "DefaultImplementationsOfInterfaces" })!.ToString()!;
#else
string dim = RuntimeFeature.IsSupported(nameof(RuntimeFeature.DefaultImplementationsOfInterfaces)).ToString();
#endif
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.ProcessArchitecture}; DIM supported: {dim}; lib built for {typeof(Lib.IMeasurement).Assembly.GetCustomAttributes(typeof(System.Runtime.Versioning.TargetFrameworkAttribute), false).Cast<System.Runtime.Versioning.TargetFrameworkAttribute>().FirstOrDefault()?.FrameworkName}");
Console.WriteLine($"IMeasurement.ToMeters(250) = {Lib.IMeasurement.ToMeters(250)} {Lib.IMeasurement.Unit}");
#if STATIC_FIELD
Lib.IMeasurement.Calls++;
Console.WriteLine($"IMeasurement.Calls after ++ = {Lib.IMeasurement.Calls}");
#endif
