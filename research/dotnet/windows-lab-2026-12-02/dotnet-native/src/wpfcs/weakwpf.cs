#:property PublishAot=false
#:property TargetFramework=net10.0-windows
#:property UseWPF=true
using System.Windows;
var source = new Clock();
WeakEventManager<Clock, EventArgs>.AddHandler(source, nameof(Clock.Ticked), (s, e) => Console.WriteLine("tick"));
source.Tick();
public class Clock { public event EventHandler<EventArgs>? Ticked; public void Tick() => Ticked?.Invoke(this, EventArgs.Empty); }
