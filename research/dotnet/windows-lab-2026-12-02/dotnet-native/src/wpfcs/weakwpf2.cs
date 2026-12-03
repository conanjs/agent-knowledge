#:property PublishAot=false
#:property TargetFramework=net10.0-windows
#:property UseWPF=true
// C# port of weak.ps1 (the PowerShell WeakEventManager probe): same source, listeners and steps.
using System.ComponentModel.Design;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Windows;

Console.WriteLine($"runtime={RuntimeInformation.FrameworkDescription} apartment={Thread.CurrentThread.GetApartmentState()}");
Console.WriteLine($"WindowsBase: {typeof(WeakEventManager).Assembly.Location}");
var cmd = new MenuCommand(null, new CommandID(Guid.NewGuid(), 1));
var field = typeof(MenuCommand).GetField("CommandChanged", BindingFlags.NonPublic | BindingFlags.Instance)!;
int CountHandlers() => (field.GetValue(cmd) as Delegate)?.GetInvocationList().Length ?? 0;
string TargetTypes() => string.Join(" ", ((Delegate)field.GetValue(cmd)!).GetInvocationList().Select(d => d.Target?.GetType().Name));
void Raise() => cmd.Enabled = !cmd.Enabled;
static void Collect() { GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect(); }

var wStrong = Probe.SubStrong(cmd);
Console.WriteLine($"after strong +=: handlers on the source = {CountHandlers()}");
Console.WriteLine($"handler target types: {TargetTypes()}");
var wWeak = Probe.SubWeak(cmd, "weak");
Console.WriteLine($"after 1st WeakEventManager.AddHandler: handlers on the source = {CountHandlers()}");
var wWeak2 = Probe.SubWeak(cmd, "weak2");
Console.WriteLine($"after 2nd WeakEventManager.AddHandler: handlers on the source = {CountHandlers()}");
Console.WriteLine($"handler target types: {TargetTypes()}");
View.Calls = 0; Raise(); Console.WriteLine($"raise before GC: handler calls = {View.Calls}");
Collect();
Console.WriteLine($"after GC: strong view alive={wStrong.IsAlive} weak view alive={wWeak.IsAlive} weak2 view alive={wWeak2.IsAlive}");
View.Calls = 0; Raise(); Console.WriteLine($"raise after GC: handler calls = {View.Calls}; handlers on the source = {CountHandlers()}");

var live = new View("live"); EventHandler<EventArgs> h = live.OnChanged;
WeakEventManager<MenuCommand, EventArgs>.AddHandler(cmd, nameof(MenuCommand.CommandChanged), h);
Collect(); View.Calls = 0; Raise(); Console.WriteLine($"live listener kept in a variable, after GC: calls = {View.Calls} (strong view + live view)");
WeakEventManager<MenuCommand, EventArgs>.RemoveHandler(cmd, nameof(MenuCommand.CommandChanged), h);
View.Calls = 0; Raise(); Console.WriteLine($"after RemoveHandler: calls = {View.Calls}");
GC.KeepAlive(live);

try { WeakEventManager<MenuCommand, EventArgs>.AddHandler(cmd, "NoSuchEvent", h); }
catch (Exception e) { Console.WriteLine($"AddHandler with an unknown event name -> {e.GetBaseException().GetType().FullName}: {e.GetBaseException().Message}"); }

static class Probe
{
    [MethodImpl(MethodImplOptions.NoInlining)]
    public static WeakReference SubStrong(MenuCommand cmd) { var v = new View("strong"); cmd.CommandChanged += v.OnChanged; return new WeakReference(v); }
    [MethodImpl(MethodImplOptions.NoInlining)]
    public static WeakReference SubWeak(MenuCommand cmd, string name)
    {
        var v = new View(name);
        WeakEventManager<MenuCommand, EventArgs>.AddHandler(cmd, nameof(MenuCommand.CommandChanged), v.OnChanged);
        return new WeakReference(v);
    }
}

class View(string name)
{
    public byte[] Payload = new byte[1 << 20];
    public string Name = name;
    public static int Calls;
    public void OnChanged(object? s, EventArgs e) => Calls++;
}
