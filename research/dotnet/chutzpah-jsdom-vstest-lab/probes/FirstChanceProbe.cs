// Lab probe for T-162: runs chutzpah.console.exe in a new AppDomain that uses a
// given .config file, and logs every first-chance exception thrown in it, so the
// exception Chutzpah's web server swallows becomes visible.
// Usage: FirstChanceProbe.exe <chutzpah.console.exe> <config file> <log file> [chutzpah args...]
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;

class FirstChanceProbe
{
    static int Main(string[] a)
    {
        var setup = new AppDomainSetup
        {
            ApplicationBase = Path.GetDirectoryName(a[0]),
            ConfigurationFile = a[1],
        };
        var domain = AppDomain.CreateDomain("probe", null, setup);
        var hook = (Hook)domain.CreateInstanceFromAndUnwrap(typeof(Hook).Assembly.Location, typeof(Hook).FullName);
        hook.Install(a[2]);
        return domain.ExecuteAssembly(a[0], a.Skip(3).ToArray());
    }
}

public class Hook : MarshalByRefObject
{
    public void Install(string log)
    {
        AppDomain.CurrentDomain.FirstChanceException += (s, e) =>
        {
            var ex = e.Exception;
            string text = ex.GetType().FullName + ": " + ex.Message;
            bool load = ex is FileLoadException || ex is FileNotFoundException || ex is TypeLoadException || ex is MissingMethodException;
            string detail = load ? Environment.NewLine + "  call stack:" + Environment.NewLine + new StackTrace(1, false) : "";
            lock (typeof(Hook))
                File.AppendAllText(log, DateTime.Now.ToString("HH:mm:ss.fff") + " " + text + detail + Environment.NewLine);
        };
    }
}
