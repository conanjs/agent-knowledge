#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
// Lists the cookie-redirect and auth types present in the installed Microsoft.AspNetCore.App shared framework.
using System.Reflection;
using System.Runtime.InteropServices;
var dir = Path.GetDirectoryName(typeof(WebApplication).Assembly.Location)!;
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSDescription} {RuntimeInformation.ProcessArchitecture}");
Console.WriteLine($"Microsoft.AspNetCore.App {typeof(WebApplication).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion}");
string[] names = ["IApiEndpointMetadata", "IDisableCookieRedirectMetadata", "IAllowCookieRedirectMetadata", "AllowCookieRedirectAttribute", "CookieRedirectEndpointConventionBuilderExtensions", "AuthenticationMetrics", "AuthorizationMetrics"];
foreach (var f in Directory.GetFiles(dir, "Microsoft.AspNetCore*.dll").Order())
{
    Assembly a;
    try { a = Assembly.LoadFrom(f); } catch { continue; }
    Type?[] types;
    try { types = a.GetTypes(); } catch (ReflectionTypeLoadException e) { types = e.Types; }
    foreach (var t in types)
        if (t is not null && names.Contains(t.Name))
            Console.WriteLine($"{t.FullName} ({(t.IsPublic ? "public" : "internal")}) in {Path.GetFileName(f)}" +
                (t.IsClass && t.IsAbstract && t.IsSealed ? " methods: " + string.Join(",", t.GetMethods(BindingFlags.Public | BindingFlags.Static).Select(m => m.Name).Distinct()) : ""));
}
