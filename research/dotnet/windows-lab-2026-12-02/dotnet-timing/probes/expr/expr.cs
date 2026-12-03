#:property PublishAot=false
// expr.cs (timing part): reconstructed on 2026-12-02 for the x64 lab from the description in
// knowledge/dotnet/metaprogramming/expression-trees-and-dynamic.md, How it works 5, 7 and 9 (the macOS probe's source was
// not kept). Timing probe: five rounds; round 1 is the warm-up round, the doc quotes rounds 2-5 as a range.
using System.Diagnostics;
using System.Globalization;
using System.Linq.Expressions;
using System.Reflection;
using System.Runtime.InteropServices;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.ProcessArchitecture} | {RuntimeInformation.OSDescription} | logical processors={Environment.ProcessorCount}");
var person = new Person { Name = "Ann", Age = 31, City = "Hanoi" };
Expression<Func<Person, bool>> tree = p => p.Age > 30 && p.City == "Hanoi";
Func<Person, bool> lambda = p => p.Age > 30 && p.City == "Hanoi";
var prop = typeof(Person).GetProperty(nameof(Person.Age))!;
object sink = null!; long hits = 0;

// dynamic: the first call includes loading the runtime binder, so it is measured once, before the rounds
dynamic dc = new Counter(); var sc = new Counter();
long t0 = Stopwatch.GetTimestamp();
int firstDynamic = dc.Inc();
double firstDynamicUs = Stopwatch.GetElapsedTime(t0).TotalMicroseconds;
Console.WriteLine($"dynamic first call | {firstDynamicUs:F0} us (result {firstDynamic})");

var compiledOnce = tree.Compile(); var interpretedOnce = tree.Compile(preferInterpretation: true);
Console.WriteLine($"compiled Target={compiledOnce.Target?.GetType().FullName ?? "null"} | interpreted Target={interpretedOnce.Target?.GetType().FullName ?? "null"}");

var names = new[] { "Compile() build, us", "Compile(true) build, us", "call compiled, ns", "call interpreted, ns", "call ordinary lambda, ns",
    "getter PropertyInfo.GetValue, ns", "getter compiled expression, ns", "getter CreateDelegate, ns", "getter direct lambda, ns",
    "build getter expression+Compile, us", "build getter CreateDelegate, us", "dynamic call, ns", "static call, ns" };
var table = new double[names.Length, 5];
for (int round = 0; round < 5; round++)
{
    table[0, round] = PerOpUs(2_000, () => sink = tree.Compile());
    table[1, round] = PerOpUs(2_000, () => sink = tree.Compile(preferInterpretation: true));
    var compiled = tree.Compile(); var interpreted = tree.Compile(preferInterpretation: true);
    table[2, round] = LoopNs(20_000_000, n => { for (int i = 0; i < n; i++) if (compiled(person)) hits++; });
    table[3, round] = LoopNs(1_000_000, n => { for (int i = 0; i < n; i++) if (interpreted(person)) hits++; });
    table[4, round] = LoopNs(20_000_000, n => { for (int i = 0; i < n; i++) if (lambda(person)) hits++; });

    var param = Expression.Parameter(typeof(Person), "x");
    var exprGetter = Expression.Lambda<Func<Person, int>>(Expression.Property(param, prop), param).Compile();
    var delGetter = prop.GetMethod!.CreateDelegate<Func<Person, int>>();
    Func<Person, int> direct = x => x.Age;
    table[5, round] = LoopNs(5_000_000, n => { for (int i = 0; i < n; i++) sink = prop.GetValue(person)!; });
    table[6, round] = LoopNs(20_000_000, n => { for (int i = 0; i < n; i++) hits += exprGetter(person); });
    table[7, round] = LoopNs(20_000_000, n => { for (int i = 0; i < n; i++) hits += delGetter(person); });
    table[8, round] = LoopNs(20_000_000, n => { for (int i = 0; i < n; i++) hits += direct(person); });
    table[9, round] = PerOpUs(1_000, () => { var px = Expression.Parameter(typeof(Person), "x"); sink = Expression.Lambda<Func<Person, int>>(Expression.Property(px, prop), px).Compile(); });
    table[10, round] = PerOpUs(100_000, () => sink = prop.GetMethod!.CreateDelegate<Func<Person, int>>());
    table[11, round] = LoopNs(20_000_000, n => { for (int i = 0; i < n; i++) dc.Inc(); });
    table[12, round] = LoopNs(20_000_000, n => { for (int i = 0; i < n; i++) sc.Inc(); });
    Console.WriteLine($"round {round + 1}: " + string.Join(" | ", Enumerable.Range(0, names.Length).Select(k => $"{names[k]} {table[k, round]:F2}")));
}
for (int k = 0; k < names.Length; k++)
{
    var later = Enumerable.Range(1, 4).Select(r => table[k, r]).Order().ToArray();
    Console.WriteLine($"{names[k]} | rounds 2-5 {later[0]:F2}-{later[^1]:F2} | round 1 {table[k, 0]:F2}");
}
Console.WriteLine($"(hits {hits}, sink {sink?.GetType().Name})");

static double PerOpUs(int n, Action op)
{
    long start = Stopwatch.GetTimestamp();
    for (int i = 0; i < n; i++) op();
    return Stopwatch.GetElapsedTime(start).TotalMicroseconds / n;
}

static double LoopNs(int n, Action<int> loop)
{
    long start = Stopwatch.GetTimestamp();
    loop(n);
    return Stopwatch.GetElapsedTime(start).TotalNanoseconds / n;
}

public class Person { public string Name { get; set; } = ""; public int Age { get; set; } public string City { get; set; } = ""; }
public class Counter { private int n; public int Inc() => ++n; }
