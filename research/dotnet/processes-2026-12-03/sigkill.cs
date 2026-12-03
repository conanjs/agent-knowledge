#:property PublishAot=false
// Compiles against PosixSignal.SIGKILL directly: a build error on .NET 10, an exception from Create on .NET 11.
using System.Runtime.InteropServices;
try { using var r = PosixSignalRegistration.Create(PosixSignal.SIGKILL, _ => { }); Console.WriteLine("registered"); }
catch (Exception ex) { Console.WriteLine($"{ex.GetType().FullName}: {ex.Message}"); }
