Add-Type -AssemblyName WindowsBase
$ErrorActionPreference = 'Stop'
"runtime=$([System.Runtime.InteropServices.RuntimeInformation]::FrameworkDescription) apartment=$([Threading.Thread]::CurrentThread.GetApartmentState())"
"WindowsBase: $([System.Windows.WeakEventManager].Assembly.Location -replace [regex]::Escape($env:ProgramFiles),'%ProgramFiles%')"
class View {
  [byte[]] $Payload = [byte[]]::new(1MB)
  [string] $Name
  static [int] $Calls = 0
  View([string]$n) { $this.Name = $n }
  [void] OnChanged([object]$s, [EventArgs]$e) { [View]::Calls++ }
}
$cmd = [System.ComponentModel.Design.MenuCommand]::new($null, [System.ComponentModel.Design.CommandID]::new([guid]::NewGuid(), 1))
function Raise { $script:cmd.Enabled = -not $script:cmd.Enabled }   # each change raises CommandChanged (EventHandler)
function Collect { [GC]::Collect(); [GC]::WaitForPendingFinalizers(); [GC]::Collect() }
function Count-Handlers { $f = [System.ComponentModel.Design.MenuCommand].GetField('CommandChanged', 'NonPublic,Instance'); if (-not $f) { $f = [System.ComponentModel.Design.MenuCommand].GetFields('NonPublic,Instance') | Where-Object { $_.FieldType -eq [EventHandler] } | Select-Object -First 1 }; $d = $f.GetValue($script:cmd); if ($d) { $d.GetInvocationList().Count } else { 0 } }

function Sub-Strong   { $v = [View]::new('strong');  $script:cmd.add_CommandChanged([Delegate]::CreateDelegate([EventHandler], $v, 'OnChanged')); [WeakReference]::new($v) }
function Sub-Weak     { $v = [View]::new('weak');    [System.Windows.WeakEventManager[System.ComponentModel.Design.MenuCommand, EventArgs]]::AddHandler($script:cmd, 'CommandChanged', [Delegate]::CreateDelegate([EventHandler[EventArgs]], $v, 'OnChanged')); [WeakReference]::new($v) }
function Sub-Weak2    { $v = [View]::new('weak2');   [System.Windows.WeakEventManager[System.ComponentModel.Design.MenuCommand, EventArgs]]::AddHandler($script:cmd, 'CommandChanged', [Delegate]::CreateDelegate([EventHandler[EventArgs]], $v, 'OnChanged')); [WeakReference]::new($v) }

$wStrong = Sub-Strong
"after strong +=: handlers on the source = $(Count-Handlers)"
"handler target types: $(($script:cmd.GetType().GetField('CommandChanged','NonPublic,Instance').GetValue($script:cmd)).GetInvocationList() | ForEach-Object { $_.Target.GetType().Name })"
$wWeak = Sub-Weak
"after 1st WeakEventManager.AddHandler: handlers on the source = $(Count-Handlers)"
$wWeak2 = Sub-Weak2
"after 2nd WeakEventManager.AddHandler: handlers on the source = $(Count-Handlers)"
"handler target types: $(($script:cmd.GetType().GetField('CommandChanged','NonPublic,Instance').GetValue($script:cmd)).GetInvocationList() | ForEach-Object { $_.Target.GetType().Name })"
[View]::Calls = 0; Raise; "raise before GC: handler calls = $([View]::Calls)"
Collect
"after GC: strong view alive=$($wStrong.IsAlive) weak view alive=$($wWeak.IsAlive) weak2 view alive=$($wWeak2.IsAlive)"
[View]::Calls = 0; Raise; "raise after GC: handler calls = $([View]::Calls); handlers on the source = $(Count-Handlers)"

# A live listener stays subscribed, and RemoveHandler detaches it
$live = [View]::new('live'); $h = [Delegate]::CreateDelegate([EventHandler[EventArgs]], $live, 'OnChanged')
[System.Windows.WeakEventManager[System.ComponentModel.Design.MenuCommand, EventArgs]]::AddHandler($cmd, 'CommandChanged', $h)
Collect; [View]::Calls = 0; Raise; "live listener kept in a variable, after GC: calls = $([View]::Calls) (strong view + live view)"
[System.Windows.WeakEventManager[System.ComponentModel.Design.MenuCommand, EventArgs]]::RemoveHandler($cmd, 'CommandChanged', $h)
[View]::Calls = 0; Raise; "after RemoveHandler: calls = $([View]::Calls)"

# Wrong event name
try { [System.Windows.WeakEventManager[System.ComponentModel.Design.MenuCommand, EventArgs]]::AddHandler($cmd, 'NoSuchEvent', $h) } catch { "AddHandler with an unknown event name -> $($_.Exception.GetBaseException().GetType().FullName): $($_.Exception.GetBaseException().Message)" }

