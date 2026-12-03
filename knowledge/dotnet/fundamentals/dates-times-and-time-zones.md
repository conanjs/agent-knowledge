---
schema: knowledge-doc/v1
type: concept
topic: dotnet/fundamentals
status: verified
applies-to: [".NET 10 (runtime 10.0.12), macOS 26.1 arm64, local zone Asia/Saigon (UTC+7), culture en-VN", ".NET 10 (runtime 10.0.12) on x64, Linux container on Windows 11, for the FakeTimeProvider check", "Windows 11 x64 native (Smart App Control off), for the FakeTimeProvider check", "C# 14", ".NET 11.0.0 in the official linux/arm64 SDK container for the container time-zone check", "Microsoft.Extensions.TimeProvider.Testing 10.11.1"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [dotnet, csharp, datetime, datetimeoffset, dateonly, timeonly, timezoneinfo, iana, daylight-saving-time, parsing, timeprovider, stopwatch, timespan]
ranked-sources: true
---

# Dates, times and time zones in .NET

## Summary
**TL;DR:** A `DateTime` is a count of 100-nanosecond ticks plus a `Kind` label (`Utc`, `Local`, `Unspecified`) that equality and subtraction ignore: in the lab, midnight UTC (Coordinated Universal Time) and midnight local time compared equal although they are 7 hours apart ✅[^lab]. A `DateTimeOffset` carries its offset, so equality compares instants ✅[^dto-equals]. Microsoft suggests `DateTimeOffset` as the default type for application code ✅[^choosing]. Time zones come from `TimeZoneInfo`, which accepts IANA (Internet Assigned Numbers Authority) and Windows identifiers on macOS, and whose `ConvertTimeToUtc` rejects a skipped local time and treats a repeated one as standard time ✅[^lab]. Two silent conversions catch people: `DateTime.Parse` of a string ending in `Z` (the zero-offset, UTC designator) returns local time ✅[^lab], and `ToUniversalTime()` on an `Unspecified` value assumes it was local ✅[^dt-touniversal]. Code that reads the clock should take a `TimeProvider`, and code that measures durations should use `Stopwatch.GetTimestamp()` and `Stopwatch.GetElapsedTime()`, which allocated nothing in the lab ✅[^lab].
**Use this when:** you store, compare, parse or format dates and times; convert between time zones; schedule something around daylight saving time; run in a container whose clock looks hours off; measure how long something took; or need to test code that depends on the clock.
**Not this doc:** culture rules for text and numbers → `dotnet/fundamentals/strings-and-text.md` and `dotnet/fundamentals/types-values-and-conversions.md`; timers (`PeriodicTimer`, `System.Threading.Timer`) → `dotnet/concurrency/threads-and-the-thread-pool.md`; fake time in tests → `dotnet/best-practices/testing.md`; benchmarking → `dotnet/performance/measuring-and-reducing-allocations.md`.

## Problem
- Two timestamps compare equal in a test but are hours apart in reality, because one is UTC and one is local.
- A server in UTC and a laptop in UTC+7 read the same stored `DateTime` differently, because it was saved without an offset.
- `DateTime.Parse("2026-12-01T13:45:30Z")` returns 20:45 local time, and the code then stores it as if it were UTC.
- A date typed as `01/12/2026` becomes 1 December on one machine and 12 January on another.
- A reminder for 02:30 on the night clocks spring forward throws when `TimeZoneInfo.ConvertTimeToUtc` converts it, and one for 01:30 on the night they fall back resolves to standard time, which may not be the hour the user meant.
- Inside a container every log time is 7 hours off from the developer's machine.
- An elapsed-time measurement made with `DateTime.Now` jumps when the wall clock is adjusted.

## Mental model
**Analogy:** a `DateTime` is a wall clock photographed without the room: you see "13:45" but not which city's wall it hangs on, apart from a sticky note (`Kind`) that most operations ignore. A `DateTimeOffset` is the same photo with the city's offset printed on it, so two photos taken at the same moment in different cities can be recognized as the same moment. A `TimeZoneInfo` is the city's rule book: which offset applies on which date, including the hour that is skipped in spring and the hour that happens twice in autumn.

**Artifact** (lab, .NET 10.0.12, local zone UTC+7 ✅[^lab]):
```csharp
var u = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc);
var l = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Local);
u == l;                                       // True: Kind is not compared
var a = new DateTimeOffset(2026, 12, 1, 7, 0, 0, TimeSpan.FromHours(7));
var b = new DateTimeOffset(2026, 12, 1, 0, 0, 0, TimeSpan.Zero);
a == b;            // True: the same instant
a.EqualsExact(b);  // False: different offsets
```

## How it works
Five kinds of actor take part:
- **Value types** — `DateTime`, `DateTimeOffset`, `DateOnly`, `TimeOnly`, `TimeSpan`; their job: hold a moment, a date, a time of day or a length.
- **`TimeZoneInfo`** — its job: map between UTC and a zone's local time, using the zone's adjustment rules.
- **Parser and formatter** — `Parse`, `ParseExact`, `ToString`; their job: turn text into values and back, using a culture and styles.
- **`TimeProvider`** — its job: be the single source of "now" and of timers, so tests can replace it.
- **`Stopwatch`** — its job: measure elapsed time with a monotonic counter.

1. **`DateTime`: ticks plus a label.** One tick is 100 ns ✅[^lab]. Two `DateTime` values are equal when their ticks are equal; their `Kind` values are not considered ✅[^dt-equals]. In the lab UTC midnight minus local midnight was `00:00:00` ✅[^lab].
2. **Conversions guess from the label.** `ToUniversalTime()` on an `Unspecified` value assumes it is local time ✅[^dt-touniversal]. In UTC+7, `Unspecified` midnight of 2026-12-01 became `2026-11-30T17:00:00Z`, and `ToLocalTime()` of the same value, which treats it as UTC, gave 07:00+07:00 ✅[^lab].
3. **`DateTimeOffset`: a moment with its offset.** Its equality tests whether two values represent the same point in time ✅[^dto-equals], and `EqualsExact` also requires the same offset ✅[^dto-equalsexact]. Microsoft's comparison of the date and time types suggests `DateTimeOffset` as the default for application development ✅[^choosing].
4. **`DateOnly` and `TimeOnly`.** They hold a calendar date or a time of day with no zone ✅[^dateonly]. `DateOnly.ToDateTime(TimeOnly)` produced a `DateTime` with `Kind` `Unspecified` ✅[^lab].
5. **Zone identifiers.** On macOS with .NET 10, `FindSystemTimeZoneById` accepted the IANA ID `Asia/Ho_Chi_Minh` and the Windows ID `SE Asia Standard Time`, and `TryConvertIanaIdToWindowsId` mapped `America/New_York` to `Eastern Standard Time` ✅[^lab] ✅[^tzi]. The machine's own `TimeZoneInfo.Local.Id` was the older alias `Asia/Saigon` ✅[^lab]. Accepting the other kind of ID depends on the platform and the globalization mode. On Windows, IANA IDs work from .NET 6, and only when neither NLS nor globalization invariant mode is on ✅[^findbyid]. In the Linux container with `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`, `FindSystemTimeZoneById("SE Asia Standard Time")` threw `TimeZoneNotFoundException` and `TryConvertIanaIdToWindowsId` returned `false`, while the IANA ID still worked (.NET 11.0.0) ✅[^rerun].
6. **Skipped and repeated hours.** When a local time does not exist (clocks jump forward), conversion with `ConvertTimeToUtc` throws `ArgumentException`; when it exists twice (clocks go back), it is interpreted as standard time ✅[^tz-toutc]. `IsInvalidTime` and `IsAmbiguousTime` test this beforehand ✅[^lab].
7. **Text.** The `"o"` round-trip format keeps time-zone information and follows ISO 8601, the International Organization for Standardization's date and time format ✅[^formats]. `DateTime.Parse` converts a string that contains zone information to the time in the local time zone and returns `Kind` `Local` ✅[^dt-parse]; `DateTimeStyles.RoundtripKind` keeps the original `Kind` instead ✅[^lab]. Without an explicit culture, parsing and formatting follow the current culture ✅[^lab].
8. **`TimeProvider` (.NET 8).** It is the abstraction for "now", time stamps and timers; its documentation points to `FakeTimeProvider` for tests ✅[^timeprovider]. `Task.Delay` and `CancellationTokenSource` have overloads that take one ✅[^delay-tp] ✅[^lab]. With a `FakeTimeProvider` on x64, `Task.Delay(TimeSpan.FromSeconds(30), time)` was still pending after `Advance` of 29 s and completed after one more second; a `CancellationTokenSource` with a 10-second delay was canceled at the 10-second `Advance`, not before; a 5-second timer from `time.CreateTimer` fired 3 times for a 16-second `Advance` ✅[^x64]. Natively on Windows 11 x64 (Smart App Control off) the same probe gave the same results, and the provider reported `LocalTimeZone=UTC` there as in the container, although the host's zone was `SE Asia Standard Time` (UTC+7) ✅[^winnative].
9. **Elapsed time.** `Stopwatch` measures elapsed time by counting ticks of the underlying timer mechanism, and `Stopwatch.GetElapsedTime(start)` returns the time since a `GetTimestamp()` value ✅[^stopwatch]; neither reads the date and time of day, which `DateTime.Now` does.
10. **`TimeSpan` from fractions.** The `double`-based `From*` methods can be imprecise, and .NET 9 added integer overloads ✅[^net9-timespan]. In the lab `TimeSpan.FromSeconds(101.832)` gave `00:01:41.8319999`, `TimeSpan.FromSeconds(101, 832)` gave `00:01:41.8320000` ✅[^lab].

## Worked example
A reminder service stores user times for New York and converts them to UTC with `TimeZoneInfo.ConvertTimeToUtc(local, ny)`, where `local` is built as `new DateTime(2026, 3, 8, 2, 30, 0)` or `new DateTime(2026, 11, 1, 1, 30, 0)` (Kind `Unspecified`, so only the source zone decides); the lab checked two nights of 2026 ✅[^lab]:

| Step | Spring: 2026-03-08 02:30 | Autumn: 2026-11-01 01:30 |
|---|---|---|
| 1. What happens to clocks | Jump from 02:00 to 03:00 | Fall from 02:00 back to 01:00 |
| 2. `IsInvalidTime` / `IsAmbiguousTime` | `True` / — | — / `True`, offsets −05:00 and −04:00 |
| 3. `ConvertTimeToUtc(local, ny)` | `ArgumentException` | `2026-11-01T06:30:00Z` (−05:00, standard time) |
| 4. What the service should do | Ask, or move to 03:30 by rule | Ask, or pick the first or second 01:30 by rule |

Storing the reminder as a `DateTimeOffset` after step 4, or as UTC plus the IANA zone ID, keeps the decision; storing the bare local `DateTime` loses it.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `DateTime.Parse("2026-12-01T13:45:30Z")` with no styles | `Kind` `Local`, value 20:45:30+07:00 in the lab ✅[^lab] | Zone information in the string is converted to local time ✅[^dt-parse] |
| `DateTime.Parse("01/12/2026")` | 1 December under `en-VN`, 12 January under the invariant culture ✅[^lab] | The current culture decides the field order |
| `DateTime.ToString()` with no culture | `1/12/2026 13:45:30` under `en-VN`, `12/01/2026 13:45:30` invariant ✅[^lab] | Same reason; use `"o"` and `CultureInfo.InvariantCulture` for machines |
| A Linux container without the `TZ` environment variable | `TimeZoneInfo.Local.Id` was `Etc/UTC`; with `-e TZ=Asia/Ho_Chi_Minh` it was `Asia/Ho_Chi_Minh` (.NET 11.0.0) ✅[^lab11] | The image's `/etc/localtime` links to `Etc/UTC` ✅[^lab11] |
| Windows ID on macOS | `FindSystemTimeZoneById("SE Asia Standard Time")` worked; it maps to IANA `Asia/Bangkok` ✅[^lab] | .NET converts between the two ID kinds ✅[^tzi]; in globalization invariant mode it did not, on macOS (.NET 10.0.15) and in the Linux container (.NET 11.0.0) ✅[^rerun] |
| `TimeZoneInfo.Local.Id` on macOS | `Asia/Saigon`, not `Asia/Ho_Chi_Minh` ✅[^lab] | The ID comes from the system's link; compare zones by rules, not by ID strings |
| Measuring with `Stopwatch` | 1,000 pairs of `GetTimestamp`/`GetElapsedTime` allocated 0 bytes; frequency 1,000,000,000 per second on this Mac ✅[^lab] | Both work on a `long` counter |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `DateTimeOffset` | An unambiguous instant; equality by instant ✅[^dto-equals] | Does not know the zone's future rules: store the IANA ID too when you need local recurrence |
| `DateTime` in UTC | Compact; fine for timestamps when every writer uses `UtcNow` | Nothing stops a `Local` or `Unspecified` value from slipping in |
| `DateOnly` / `TimeOnly` | Birthdays, business days, opening hours without fake midnights ✅[^dateonly] | Need a zone to become a moment |
| `TimeProvider` | Testable time and timers ✅[^timeprovider] | One more constructor parameter |

## Takeaways
- Store instants as `DateTimeOffset` (or UTC plus the IANA zone ID when local rules matter), never as a local or `Unspecified` `DateTime`. [rule-candidate]
- Format machine-read times with `"o"` and `CultureInfo.InvariantCulture`, and parse them with `DateTimeStyles.RoundtripKind`; plain `Parse` turns `Z` into local time ✅[^dt-parse]. [rule-candidate]
- Check `IsInvalidTime` and `IsAmbiguousTime` before converting user-entered local times, and decide what a skipped or repeated hour means. [rule-candidate]
- Take a `TimeProvider` wherever code reads the clock or waits on time (delays, timers and timeouts through APIs (application programming interfaces) that accept one), and measure durations with `Stopwatch.GetTimestamp`/`GetElapsedTime`. [rule-candidate]
- Set `TZ` explicitly in containers that print or compute local times.

## Verification status
- Verified: 53 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, local zone `Asia/Saigon`, culture `en-VN`) where every behaviour marked with this note ran on 2026-12-01: the file-based app `dates.cs` with `Microsoft.Extensions.TimeProvider.Testing` 10.11.1; outputs are quoted in each section. [^lab]
- `dotnet/lab-setup.md` Step 13 — the `mcr.microsoft.com/dotnet/sdk:11.0` container (SDK 11.0.100, runtime 11.0.0, linux arm64), where `tz.cs` ran with and without `-e TZ=Asia/Ho_Chi_Minh` on 2026-12-01. [^lab11]
- `dotnet/lab-setup.md` Step 13 — re-run on 2026-12-02 in `mcr.microsoft.com/dotnet/sdk:11.0` (SDK 11.0.100, runtime 11.0.0, linux/arm64, `--network none`): a file-based app called `FindSystemTimeZoneById` with `Asia/Ho_Chi_Minh` and `SE Asia Standard Time` and `TryConvertIanaIdToWindowsId("America/New_York")`, once normally and once with `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`. Normally both IDs were found and the conversion gave `Eastern Standard Time`; in invariant mode the IANA ID was found, the Windows ID threw `TimeZoneNotFoundException` and the conversion returned `false`. The same app, with `TryConvertWindowsIdToIanaId("SE Asia Standard Time")` added, ran the same day on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64, outbound network blocked): normally both IDs were found and the conversions gave `Eastern Standard Time` and `Asia/Bangkok`; with `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1` the IANA ID was found, the Windows ID threw `TimeZoneNotFoundException` and both conversions returned `false`. [^rerun]
- `dotnet/lab-setup.md` (Step 13's container method), x64 re-run on 2026-12-02 of the `TimeProvider` part — a file-based app `faketime.cs` with `Microsoft.Extensions.TimeProvider.Testing` 10.11.1 (restored from nuget.org into a lab folder), built with `-c Release` in `mcr.microsoft.com/dotnet/sdk:10.0.401` (SDK 10.0.401, runtime 10.0.12, Ubuntu 24.04.5, linux/amd64): x64, Linux container on Windows 11 Pro 10.0.26300 (Docker Desktop 29.9.2) on an Intel Core i7-10750H, where the macOS lab ran arm64. Output: `Task.Delay(30 s, fake): completed at start=False`, `after Advance(29 s): completed=False`, `after Advance(1 s) more: completed=True`; `CTS(10 s, fake)` canceled `False`, `False` after 9 s, `True` after 10 s; `timer every 5 s, Advance(16 s): callback ran 3 times`; default start `2000-01-01T00:00:00.0000000+00:00`. [^x64]
- `dotnet/lab-setup.md` Windows section (Steps 20–22), native rerun on 2026-12-02 to 2026-12-03 (around midnight, UTC+7): the same `faketime.cs`, run with `dotnet run -c Release faketime.cs` on the Windows 11 Pro 10.0.26300 x64 host (Intel Core i7-10750H) after Smart App Control was turned off, labelled "Windows 11 x64 native (Smart App Control off)"; SDK 10.0.401, runtime 10.0.12; the host's time zone (`Get-TimeZone`) was `SE Asia Standard Time`. It printed the lines of the x64 entry above, plus `default start: 2000-01-01T00:00:00.0000000+00:00; LocalTimeZone=UTC`, `session: expired at 29 s=False, at 30 s=True` and `AutoAdvanceAmount=1 s: two GetUtcNow calls differ by 1 s`, the same as the container printed. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md). [^winnative]
- [DateTime.Equals Method](https://learn.microsoft.com/en-us/dotnet/api/system.datetime.equals) — Microsoft, living. Rank 1. Backs: equal when ticks are equal; `Kind` not considered. [^dt-equals]
- [DateTime.ToUniversalTime Method](https://learn.microsoft.com/en-us/dotnet/api/system.datetime.touniversaltime) — Microsoft, living. Rank 1. Backs: an `Unspecified` value is assumed to be local. [^dt-touniversal]
- [DateTime.Parse Method](https://learn.microsoft.com/en-us/dotnet/api/system.datetime.parse) — Microsoft, living. Rank 1. Backs: strings with zone information are converted to local time, `Kind` `Local`. [^dt-parse]
- [DateTimeOffset.Equals Method](https://learn.microsoft.com/en-us/dotnet/api/system.datetimeoffset.equals) — Microsoft, living. Rank 1. Backs: equality as the same point in time. [^dto-equals]
- [DateTimeOffset.EqualsExact Method](https://learn.microsoft.com/en-us/dotnet/api/system.datetimeoffset.equalsexact) — Microsoft, living. Rank 1. Backs: same time and same offset. [^dto-equalsexact]
- [Compare types related to date and time](https://learn.microsoft.com/en-us/dotnet/standard/datetime/choosing-between-datetime) — Microsoft, living. Rank 1. Backs: `DateTimeOffset` as the default date and time type for application development. [^choosing]
- [How to use the DateOnly and TimeOnly structures](https://learn.microsoft.com/en-us/dotnet/standard/datetime/how-to-use-dateonly-timeonly) — Microsoft, living. Rank 1. Backs: date-only and time-only values. [^dateonly]
- [TimeZoneInfo Class](https://learn.microsoft.com/en-us/dotnet/api/system.timezoneinfo) — Microsoft, living. Rank 1. Backs: `TryConvertIanaIdToWindowsId` and `TryConvertWindowsIdToIanaId` convert between the two ID kinds. [^tzi]
- [TimeZoneInfo.ConvertTimeToUtc Method](https://learn.microsoft.com/en-us/dotnet/api/system.timezoneinfo.converttimetoutc) — Microsoft, living. Rank 1. Backs: an ambiguous time is taken as the source zone's standard time; an invalid time throws `ArgumentException`. [^tz-toutc]
- [TimeZoneInfo.FindSystemTimeZoneById Method](https://learn.microsoft.com/en-us/dotnet/api/system.timezoneinfo.findsystemtimezonebyid) — Microsoft, living. Rank 1. Backs: IANA IDs on Windows from .NET 6, only when NLS and globalization invariant mode are off. [^findbyid]
- [Standard date and time format strings](https://learn.microsoft.com/en-us/dotnet/standard/base-types/standard-date-and-time-format-strings) — Microsoft, living. Rank 1. Backs: `"o"` preserves time-zone information and complies with ISO 8601. [^formats]
- [TimeProvider Class](https://learn.microsoft.com/en-us/dotnet/api/system.timeprovider) — Microsoft, living. Rank 1. Backs: an abstraction for time; `FakeTimeProvider` for tests. [^timeprovider]
- [Task.Delay Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.task.delay) — Microsoft, living. Rank 1. Backs: the `Delay(TimeSpan, TimeProvider)` overload. [^delay-tp]
- [Stopwatch.GetElapsedTime Method](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.stopwatch.getelapsedtime) — Microsoft, living. Rank 1. Backs: counting ticks of the underlying timer mechanism; elapsed time since a `GetTimestamp` value. [^stopwatch]
- [What's new in .NET 9 libraries: new TimeSpan.From* overloads](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-9/libraries#date-and-time---new-timespanfrom-overloads) — Microsoft, 2024. Rank 1. Backs: `double`-based `From*` methods can be imprecise; integer overloads added. [^net9-timespan]

## Related
- `dotnet/best-practices/testing.md` — `FakeTimeProvider` in unit tests.
- `dotnet/fundamentals/strings-and-text.md` — cultures and the invariant culture.
- `dotnet/concurrency/threads-and-the-thread-pool.md` — timers.
- `dotnet/app-model/system-text-json.md` — how dates appear in JSON (JavaScript Object Notation).
