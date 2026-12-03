# screen.ps1: is the Windows session unlocked and the display on? (tracker T-168, WebKit part, 2026-12-03)
#   pwsh -NoProfile -File windows/tools/screen.ps1        one JSON line; "ok" is true when the session is unlocked and active
#                                                         and the display is on (or dimmed)
# A trimmed copy of the `state` command of the T-53 lab's win32.ps1 (Chrome background tabs on Windows), kept here so that the
# lab needs nothing outside its folder. Read-only: it changes no setting. pass.ps1 (part webkit) calls it before every windowed run.
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Windows.Forms.Primitives, System.ComponentModel.Primitives, System.Collections, System.Diagnostics.Process, System.Runtime.InteropServices, System.Threading.Thread -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public static class LabScreen {
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
  [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h, int index, StringBuilder sb, int len, out int needed);
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO p);
  [DllImport("user32.dll")] static extern IntPtr RegisterPowerSettingNotification(IntPtr h, ref Guid g, int flags);
  [DllImport("user32.dll")] static extern bool UnregisterPowerSettingNotification(IntPtr h);
  [DllImport("wtsapi32.dll")] static extern bool WTSQuerySessionInformationW(IntPtr server, int sessionId, int infoClass, out IntPtr buf, out int bytes);
  [DllImport("wtsapi32.dll")] static extern void WTSFreeMemory(IntPtr p);
  [DllImport("kernel32.dll")] static extern uint GetTickCount();

  class PowerWin : NativeWindow {
    public int State = -1;
    public PowerWin() { CreateHandle(new CreateParams()); }
    protected override void WndProc(ref Message m) {
      // WM_POWERBROADCAST (0x218) with PBT_POWERSETTINGCHANGE (0x8013): POWERBROADCAST_SETTING = GUID, DWORD length, data
      if (m.Msg == 0x218 && m.WParam.ToInt64() == 0x8013) State = Marshal.ReadInt32(m.LParam, 20);
      base.WndProc(ref m);
    }
  }

  // GUID_CONSOLE_DISPLAY_STATE: 0 = off, 1 = on, 2 = dimmed; the system sends the current value right after registration;
  // -1 means no notification arrived within the wait.
  static int DisplayState(int waitMs) {
    var g = new Guid("6FE69556-704A-47A0-8F24-C28D936FDA47");
    var w = new PowerWin();
    IntPtr reg = RegisterPowerSettingNotification(w.Handle, ref g, 0);
    uint t0 = GetTickCount();
    while (w.State == -1 && GetTickCount() - t0 < waitMs) { Application.DoEvents(); System.Threading.Thread.Sleep(10); }
    if (reg != IntPtr.Zero) UnregisterPowerSettingNotification(reg);
    int s = w.State; w.DestroyHandle(); return s;
  }

  public static Dictionary<string, object> State() {
    var d = new Dictionary<string, object>();
    // the input desktop is "Default" while the user's desktop takes input; the lock screen's desktop cannot be opened
    IntPtr desk = OpenInputDesktop(0, false, 0x0001 /* DESKTOP_READOBJECTS */);
    if (desk == IntPtr.Zero) { d["inputDesktop"] = null; d["inputDesktopError"] = Marshal.GetLastWin32Error(); }
    else { var sb = new StringBuilder(256); int n; GetUserObjectInformation(desk, 2 /* UOI_NAME */, sb, 512, out n); d["inputDesktop"] = sb.ToString(); CloseDesktop(desk); }
    // WTSSessionInfoEx (25): SessionState (0 = WTSActive) and SessionFlags (0 = locked, 1 = unlocked)
    IntPtr buf; int bytes;
    if (WTSQuerySessionInformationW(IntPtr.Zero, -1, 25, out buf, out bytes)) {
      d["wtsSessionState"] = Marshal.ReadInt32(buf, 12); d["wtsSessionFlags"] = Marshal.ReadInt32(buf, 16);
      WTSFreeMemory(buf);
    } else d["wtsError"] = Marshal.GetLastWin32Error();
    d["logonUI"] = System.Diagnostics.Process.GetProcessesByName("LogonUI").Length > 0;   // runs while the lock screen shows
    d["display"] = DisplayState(1500);
    var li = new LASTINPUTINFO(); li.cbSize = (uint)Marshal.SizeOf(li); GetLastInputInfo(ref li);
    d["idleSec"] = (GetTickCount() - li.dwTime) / 1000.0;
    IntPtr fg = GetForegroundWindow(); var t = new StringBuilder(512); if (fg != IntPtr.Zero) GetWindowText(fg, t, 512); d["foregroundTitle"] = t.ToString();
    bool locked = !"Default".Equals(d["inputDesktop"]) || (d.ContainsKey("wtsSessionFlags") && (int)d["wtsSessionFlags"] == 0) || (bool)d["logonUI"];
    d["locked"] = locked;
    d["displayOn"] = (int)d["display"] != 0;
    d["ok"] = !locked && (int)d["display"] != 0 && (!d.ContainsKey("wtsSessionState") || (int)d["wtsSessionState"] == 0);
    return d;
  }
}
'@
[Console]::Out.WriteLine(([LabScreen]::State() | ConvertTo-Json -Compress -Depth 4))
