#:property PublishAot=false
// pnse.cs: reconstructed on 2026-12-02 for the x64 lab from the description in
// knowledge/dotnet/performance/simd-and-vectorization.md, How it works 2 (the macOS probe's source was not kept).
// Platform intrinsics have no software fallback: calling one the process does not support throws
// PlatformNotSupportedException, while the cross-platform Vector types still compute.
// Non-timing. Run with and without DOTNET_EnableHWIntrinsic=0 and DOTNET_EnableAVX2=0.
using System.Runtime.InteropServices;
using System.Runtime.Intrinsics;
using System.Runtime.Intrinsics.Arm;
using System.Runtime.Intrinsics.X86;

Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.ProcessArchitecture} | env DOTNET_EnableHWIntrinsic={Env("DOTNET_EnableHWIntrinsic")} DOTNET_EnableAVX2={Env("DOTNET_EnableAVX2")}");
var x128 = Vector128.Create(1); var y128 = Vector128.Create(2);
var x256 = Vector256.Create(1); var y256 = Vector256.Create(2);
var x512 = Vector512.Create(1); var y512 = Vector512.Create(2);
Try($"Sse2.Add (IsSupported={Sse2.IsSupported})", () => Sse2.Add(x128, y128).ToString());
Try($"Avx2.Add (IsSupported={Avx2.IsSupported})", () => Avx2.Add(x256, y256).ToString());
Try($"Avx512F.Add (IsSupported={Avx512F.IsSupported})", () => Avx512F.Add(x512, y512).ToString());
Try($"AdvSimd.Add (IsSupported={AdvSimd.IsSupported})", () => AdvSimd.Add(x128, y128).ToString());
Try($"Vector128 + (accelerated={Vector128.IsHardwareAccelerated})", () => (x128 + y128).ToString());
Try($"Vector256 + (accelerated={Vector256.IsHardwareAccelerated})", () => (x256 + y256).ToString());
Try($"Vector512 + (accelerated={Vector512.IsHardwareAccelerated})", () => (x512 + y512).ToString());

static void Try(string what, Func<string> body)
{
    try { Console.WriteLine($"{what}: {body()}"); }
    catch (Exception e) { Console.WriteLine($"{what}: {e.GetType().Name}"); }
}

static string Env(string name) => Environment.GetEnvironmentVariable(name) ?? "(unset)";
