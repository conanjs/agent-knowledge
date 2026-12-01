---
schema: knowledge-doc/v1
type: reference
topic: dotnet/best-practices
status: verified
applies-to: [".NET 10 (runtime 10.0.12, SDK 10.0.401), macOS 26.1 arm64", "C# 14", "Microsoft.Data.Sqlite 10.0.12 for the SQL check", "security analyzer rules as shipped in SDK 10.0.401", "re-run 2026-12-02: SDK 10.0.404 (runtime 10.0.15) on macOS 26.1 arm64, with Microsoft.Data.Sqlite 10.0.15"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, best-practices, security, cryptography, randomness, pbkdf2, binaryformatter, sql-injection, path-traversal, zip-slip, xxe, tls, process, aes-gcm, analyzers]
ranked-sources: true
---

# C# best practices: secure coding

## Summary
**TL;DR:** Thirteen practices, `CS-S1` to `CS-S13`, for the security mistakes C# code makes most often; twelve were shown in the lab on .NET 10, and `CS-S12` rests on Microsoft's documentation. Unsafe inputs did what attackers want: a concatenated SQL (Structured Query Language) query with `nobody' OR '1'='1` matched all 3 rows where a parameter matched 0 ✅[^lab]; `Path.Combine("/srv/files", "/etc/passwd")` returned `/etc/passwd` ✅[^lab]; a hand-written zip loop wrote `../evil.txt` outside its folder ✅[^lab]; and an `XmlReader` allowed to parse DTDs (document type definitions) with a resolver read a local secret file into the document ✅[^lab]. The safe defaults held: `ZipFile.ExtractToDirectory` refused the same entry, `XmlReader` refused the DTD, and `BinaryFormatter` no longer compiles without suppression and throws at run time ✅[^lab]. All twelve security analyzers used here are off by default; with `AnalysisMode=All` nine reported their samples, and three did not (SQL text set through the `IDbCommand` interface, DTD processing, a trust-all certificate callback) ✅[^lab].
**Use this when:** you generate tokens or keys, store passwords, compare secrets, deserialize data, build SQL, handle file paths or archives from users, parse XML (Extensible Markup Language), configure TLS (Transport Layer Security), start processes, or encrypt data.
**Not this doc:** safe polymorphic JSON (JavaScript Object Notation) and strict input options → `dotnet/app-model/system-text-json.md`; culture-safe comparisons in security checks → `dotnet/fundamentals/strings-and-text.md`; regular-expression denial of service and match timeouts → `dotnet/fundamentals/regular-expressions.md`; how `Path` APIs (application programming interfaces) treat separators and roots → `dotnet/io/streams-files-and-encodings.md`; token storage in browser apps → `security/`.

## Scope
Thirteen practices, `CS-S1` to `CS-S13`; all but `CS-S12` ran on 2026-12-01 with the .NET 10 SDK (10.0.401, runtime 10.0.12, C# 14) on macOS 26.1 arm64 ✅[^lab]. Behaviours come from file-based apps; the SQL check used the `Microsoft.Data.Sqlite` 10.0.12 package with an in-memory database; the analyzer results come from a `dotnet new classlib` project with one sample per rule, built with default settings and with `-p:AnalysisMode=All`. Each rule's default state was read on its rule page. The one timing (key derivation) is a single run on a shared machine and is quoted only for scale. Password-hashing work factors come from the OWASP (Open Worldwide Application Security Project) cheat sheet, a curated Rank 3 reference; everything else rests on Microsoft's documentation and the lab.

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default), `untrusted input` (where data comes from outside the trust boundary: users, files, network, other services), `no gain` (the advice gives no real protection). In the **Check** column, `—` means that no analyzer or compiler rule finds the practice.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Cryptographically secure random | Numbers nobody can predict, even after seeing earlier ones | Dice rolled out of sight, versus a list printed in advance |
| Timing side channel | Learning a secret from how long a comparison takes | Hearing which digit of a combination lock clicks |
| Key derivation function | A deliberately slow, salted function that turns a password into a key or hash | A lock that takes a second per try, so guessing millions takes days |
| Injection | Input that the program executes as code (SQL, shell) instead of treating as data | A form field filled with instructions for the clerk |
| Path traversal, zip slip | A file name such as `../x` that escapes the intended folder | A delivery addressed "next door, through the wall" |
| XXE (XML external entity) | XML that tells the parser to read a file or URL (web address) and paste it into the document | A letter that says "staple the safe's contents here" |
| Authenticated encryption | Encryption that also detects any change to the ciphertext | A sealed envelope that shows if it was opened |
| AES, ECB, CBC, GCM | The Advanced Encryption Standard cipher, and three of its modes: electronic codebook, cipher block chaining and Galois/Counter Mode | A lock, and the ways its keys are cut for each door |
| MD5, SHA-1, SHA-256; MAC, HMAC | Hash functions (Message-Digest Algorithm 5, Secure Hash Algorithms 1 and 2 with a 256-bit result); a message authentication code, and one built from a hash and a secret key | A fingerprint anyone can take, versus a wax seal only the key holder can press |
| PBKDF2, FIPS-140 | Password-Based Key Derivation Function 2; Federal Information Processing Standard 140, the United States rules for cryptographic modules | A deliberately slow puzzle, and the certificate that approves it |

Already covered elsewhere, not repeated here: never letting JSON choose a .NET type (`dotnet/app-model/system-text-json.md`), `OrdinalIgnoreCase` for protocol checks (`dotnet/fundamentals/strings-and-text.md`), `stackalloc` size limits (`dotnet/performance/span-and-memory.md`).

## Catalog
| Id | Situation in the code | Practice | Applies | Check | Evidence |
|---|---|---|---|---|---|
| `CS-S1` | `new Random().Next()` for a token, code, password or salt | `RandomNumberGenerator` (`GetBytes`, `GetInt32`, `GetHexString`) | always | `CA5394`, off | Two `new Random(42)` gave the same sequence ✅[^lab] |
| `CS-S2` | `if (providedMac == expectedMac)` or `SequenceEqual` on secrets | `CryptographicOperations.FixedTimeEquals` | always | — | Its time depends on length, not values ✅[^fixedtime] |
| `CS-S3` | Passwords stored as plain hashes, or with `new Rfc2898DeriveBytes(pw, salt)` | A slow, salted password hash: Argon2id first in OWASP's order; with PBKDF2, `Rfc2898DeriveBytes.Pbkdf2` with SHA-256, a random 16-byte salt and at least 600,000 iterations | always | `SYSLIB0060` (warning); `CA5379`, `CA5387`, off | The old constructors warn SYSLIB0060 on .NET 10; 600,000 iterations took 93 ms ✅[^lab] |
| `CS-S4` | `BinaryFormatter`, or a plan to suppress SYSLIB0011 | Use `System.Text.Json` or another safe serializer | always | `SYSLIB0011` (error); `CA2300`, `CA2301`, off | Error SYSLIB0011 at build; `PlatformNotSupportedException` at run time ✅[^lab] |
| `CS-S5` | `"… WHERE Name = '" + name + "'"` | Parameters (`$name`, `@name`) for every value | untrusted input | `CA2100`, off; silent for `IDbCommand`, reported for `DbCommand` | 3 rows with concatenation, 0 with a parameter ✅[^lab] |
| `CS-S6` | `Path.Combine(root, userPath)` then open the file | Resolve with `Path.GetFullPath`, check the result is under the root, and open the checked path | untrusted input | — | `Path.Combine` returned `/etc/passwd`; the check rejected `../` inputs, but not a symbolic link inside the root ✅[^lab] |
| `CS-S7` | A loop that extracts `entry.FullName` with `Path.Combine` | A new, empty folder; entry-count and size limits; then `ZipFile.ExtractToDirectory`, or extraction to the path the `CS-S6` check returned | untrusted input | — | The loop wrote outside the folder; `ExtractToDirectory` threw `IOException` ✅[^lab] |
| `CS-S8` | `DtdProcessing.Parse` with an `XmlResolver` | Keep the default `DtdProcessing.Prohibit` and no resolver | untrusted input | `CA3075`, off, and silent in the lab | The default threw `XmlException`; `Parse` plus a resolver read a local file ✅[^lab] |
| `CS-S9` | `ServerCertificateCustomValidationCallback = (…) => true`; `SslProtocols.Tls12` hard-coded | Default certificate validation; let the OS (operating system) choose the TLS version | always | `CA5398`, off; `CA5359`, off, and silent for the callback | CA5398 reported the hard-coded version; no rule reported the callback ✅[^lab] |
| `CS-S10` | `Arguments = "/c " + userInput` or `UseShellExecute = true` | `ProcessStartInfo.ArgumentList`, no shell | untrusted input | — | An argument with a quote and `; rm -rf x` arrived as one literal argument ✅[^lab] |
| `CS-S11` | `CipherMode.ECB`, AES without a MAC, MD5 or SHA-1 for security | `AesGcm` with a unique nonce per key; HMAC-SHA-256 or a signature where attackers could change data; SHA-256 or better for plain hashes | always | `CA5358`, `CA5351`, `CA5350`, off | A tampered ciphertext threw `AuthenticationTagMismatchException` ✅[^lab] |
| `CS-S12` | `SecureString` to protect passwords in memory | Do not use it in new code; minimize the lifetime of secrets instead | no gain | — | Microsoft recommends against it on .NET ✅[^securestring] |
| `CS-S13` | A project relying on default analyzers for security | Enable the security rules and review what they cannot see | always | the rules themselves | Default build: only SYSLIB0060; `AnalysisMode=All`: nine of twelve rules reported ✅[^lab] |

## Lookup notes
### `CS-S1` Secrets come from a cryptographic random number generator
**Seen in code as:** `new Random().Next(100000, 999999)` for a one-time code; `Guid.NewGuid()` or `Random` used for reset tokens or salts.
**Prefer:**
```csharp
string token = RandomNumberGenerator.GetHexString(32);        // .NET 8+
int code = RandomNumberGenerator.GetInt32(100_000, 1_000_000);
byte[] salt = RandomNumberGenerator.GetBytes(16);
```
**Why:** Microsoft's `Random` documentation sends anything that must be cryptographically secure, such as a password, to the static methods of `RandomNumberGenerator` ✅[^random]. CA5394 flags `Random` used where security may matter ✅[^ca5394].
**Evidence:** two instances of `new Random(42)` produced the same first values, 1434747710 and 302596119; `RandomNumberGenerator.GetHexString(32)` returned a 32-character string such as `90D393B70EED2883E2D480CDEC7A8E9D` ✅[^lab].
**Exceptions:** simulations, games and tests, where predictability is harmless or wanted.
**Check it:** `CA5394` is off by default in .NET 10 ✅[^ca5394]; it reported the sample under `AnalysisMode=All` ✅[^lab].

### `CS-S2` Secrets are compared in constant time
**Seen in code as:** `if (signature == expected)` on strings, `a.SequenceEqual(b)` on MAC (message authentication code) bytes, an early `return false` on the first different byte.
**Prefer:** `CryptographicOperations.FixedTimeEquals(expectedMac, providedMac)` on the bytes.
**Why:** `FixedTimeEquals` takes an amount of time that depends on the length of the sequences but not on their values ✅[^fixedtime]; an ordinary comparison stops at the first difference, which leaks how many leading bytes were right.
**Evidence:** the API returned `True` for two equal SHA-256 hashes in the lab ✅[^lab]; the timing property rests on the documentation, not on a lab timing, which a shared machine cannot measure reliably.
**Exceptions:** values that are not secret.
**Check it:** search for `==` and `SequenceEqual` on variables named token, signature, mac or hash.

### `CS-S3` Passwords go through a slow, salted key derivation function
**Seen in code as:** `SHA256.HashData(password)`; `new Rfc2898DeriveBytes(password, salt)`; a fixed salt; a few thousand iterations.
**Prefer:**
```csharp
byte[] salt = RandomNumberGenerator.GetBytes(16);
byte[] hash = Rfc2898DeriveBytes.Pbkdf2(passwordBytes, salt, 600_000, HashAlgorithmName.SHA256, 32);
// store salt, iteration count and algorithm next to the hash; verify with FixedTimeEquals (CS-S2)
```
**Why:** from .NET 10, every constructor of `Rfc2898DeriveBytes` is obsolete and produces warning SYSLIB0060 ✅[^syslib0060]. OWASP lists Argon2id first, then scrypt, bcrypt for legacy systems, and PBKDF2 with HMAC-SHA-256 and 600,000 or more iterations when FIPS-140 compliance is required ✅[^owasp-pw]; `Rfc2898DeriveBytes.Pbkdf2` is the PBKDF2 implementation in .NET's cryptography API, so the sample uses that setting. CA5379 flags weak hash algorithms in key derivation and CA5387 iteration counts below 100,000 ✅[^ca5379] ✅[^ca5387].
**Evidence:** a default build reported SYSLIB0060 for both old-constructor samples and nothing else; `AnalysisMode=All` added CA5379 for the constructor without a hash algorithm and CA5387 ("Use at least 100000 iterations") for both. `Pbkdf2` with SHA-256 and 600,000 iterations produced a 32-byte key in 93 ms on the Apple M2, one run under load ✅[^lab].
**Exceptions:** ASP.NET Core Identity and similar libraries that already hash passwords (follow their format), and Argon2id or scrypt from a vetted library where available.
**Check it:** SYSLIB0060 appears by default; enable `CA5379` and `CA5387`.

### `CS-S4` `BinaryFormatter` is gone; keep it gone
**Seen in code as:** `new BinaryFormatter().Deserialize(stream)`, `#pragma warning disable SYSLIB0011`, a project that references the unsupported compatibility package.
**Prefer:** `System.Text.Json` with known types, or another serializer that does not let the payload choose types.
**Why:** since .NET 9 the runtime contains no implementation of `BinaryFormatter`: the APIs remain but always throw `PlatformNotSupportedException`, and only the unsupported `System.Runtime.Serialization.Formatters` NuGet package replaces that throwing implementation ✅[^bf-migration]. SYSLIB0011 marks the API obsolete because of its security vulnerabilities ✅[^syslib0011].
**Evidence:** without suppression, `new BinaryFormatter()` failed the build with `error SYSLIB0011`; with the error suppressed, `Serialize` threw `PlatformNotSupportedException: BinaryFormatter serialization and deserialization have been removed`, and so did `Deserialize`. `AnalysisMode=All` also reported CA2300 and CA2301 on the call ✅[^lab].
**Exceptions:** none.
**Check it:** search for `BinaryFormatter`, `SoapFormatter`, `NetDataContractSerializer` and SYSLIB0011 suppressions.

### `CS-S5` SQL values travel as parameters
**Seen in code as:** `cmd.CommandText = "SELECT … WHERE Name = '" + name + "'"`, interpolated SQL strings.
**Prefer:**
```csharp
cmd.CommandText = "SELECT COUNT(*) FROM Users WHERE Name = $name";
cmd.Parameters.AddWithValue("$name", name);
```
**Why:** parameters make the database treat the input as a literal value, never as part of the statement ✅[^sqlite-params].
**Evidence:** an in-memory SQLite table with 3 users and the input `nobody' OR '1'='1`: the concatenated query became `… WHERE Name = 'nobody' OR '1'='1'` and counted 3 rows; the parameterized query counted 0 ✅[^lab].
**Exceptions:** identifiers (table or column names) cannot be parameters; choose them from a fixed list in code.
**Check it:** `CA2100` is off by default in .NET 10 ✅[^ca2100]. Under `AnalysisMode=All` it did not report the concatenation assigned through the `IDbCommand` interface ✅[^lab], but it did report the same concatenation assigned to a `DbCommand`, the base class of provider commands such as `SqliteCommand` ("Review if the query string passed to 'string DbCommand.CommandText' in 'B', accepts any user input") ✅[^rerun]. Enable it, and also search for `CommandText =` with `+` or `$"`.

### `CS-S6` User paths are resolved, then checked against the root
**Seen in code as:** `File.ReadAllBytes(Path.Combine(uploadRoot, request.FileName))`.
**Prefer:**
```csharp
// Returns the full path to open, or null when the input escapes the root.
static string? ResolveUnderRoot(string root, string relative)
{
    string rootFull = Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
    string candidate = Path.GetFullPath(Path.Join(rootFull, relative));
    return candidate.StartsWith(rootFull, StringComparison.Ordinal) ? candidate : null;
}
// open exactly the returned path, never the original input
```
**Why:** when a later argument to `Path.Combine` is an absolute path, the result restarts from it and discards the earlier parts; `Path.Join` does not root the result that way ✅[^path]. How the `Path` APIs normalize separators and `..` is in `dotnet/io/streams-files-and-encodings.md`.
**Evidence:** `Path.Combine("/srv/files", "/etc/passwd")` returned `/etc/passwd`, `Path.Join` returned `/srv/files/etc/passwd`. The same check returned `True` for `report.pdf`, `sub/ok.txt` and `/etc/passwd` (resolved to `/srv/files/etc/passwd`, inside the root) and `False` for `../etc/passwd` and `sub/../../etc/passwd` ✅[^lab]. The check is lexical: with a symbolic link `link` inside the root pointing to another folder, it accepted `link/secret.txt`, and reading the returned path printed the outside file's content ✅[^lab].
**Exceptions:** paths that never come from outside the program. Trees where users can create symbolic links need more than this check: keep uploads in a folder no link can be created in, or resolve links component by component with `FileSystemInfo.ResolveLinkTarget(returnFinalTarget: true)` ✅[^resolvelink]. Calling it on the returned path is not enough: for `root/link/secret.txt` it returned null, because only the `link` folder is a link, while the same call on the `link` folder returned the outside target ✅[^rerun]; call it on every directory of the path below the root. Any check that runs before the open leaves a gap: a resource can change between the check and its use, which invalidates the check ✅[^cwe367], so where users can replace a link in that gap, only the folder in which no link can be created removes the risk.
**Check it:** search for `Path.Combine` calls whose later arguments come from requests, messages or files.

### `CS-S7` Archives are extracted with a guard
**Seen in code as:** `foreach (var e in zip.Entries) e.ExtractToFile(Path.Combine(dest, e.FullName));`.
**Prefer:** extract into a new, empty folder, after checking the entry count and the sizes the archive declares (`ZipArchiveEntry.Length`); then `ZipFile.ExtractToDirectory(zipPath, dest)`, or a loop that extracts each entry to the path the `CS-S6` helper returned:
```csharp
if (zip.Entries.Count > maxEntries) throw new InvalidDataException("Too many entries.");
long total = 0;
foreach (var e in zip.Entries)
{
    string target = ResolveUnderRoot(dest, e.FullName) ?? throw new InvalidDataException($"Entry outside the destination: {e.FullName}");
    total += e.Length;
    if (e.Length > maxEntryBytes || total > maxTotalBytes) throw new InvalidDataException("Archive too large.");
    if (e.FullName.EndsWith('/')) { Directory.CreateDirectory(target); continue; }
    Directory.CreateDirectory(Path.GetDirectoryName(target)!);
    e.ExtractToFile(target);
}
```
**Why:** `ExtractToDirectory` throws `IOException` when an entry would land outside the destination directory, for example because of parent directory accessors ✅[^zipfile].
**Evidence:** a zip with one entry named `../evil.txt`: `ZipFile.ExtractToDirectory` threw `IOException: Extracting Zip entry would have resulted in a file outside the specified destination directory.` and wrote nothing outside; a hand-written loop with `Path.Combine(dest, entry.FullName)` created the file one folder above the destination ✅[^lab]. The guarded loop above threw `InvalidDataException: Entry outside the destination: ../evil.txt` and wrote nothing outside, after extracting the archive's earlier, valid entry; on a clean archive it extracted both files ✅[^lab].
**Exceptions:** none; delete the new folder when extraction fails part-way.
**Check it:** search for `ExtractToFile(` and `entry.FullName`.

### `CS-S8` XML from outside keeps DTD processing off
**Seen in code as:** `new XmlReaderSettings { DtdProcessing = DtdProcessing.Parse, XmlResolver = new XmlUrlResolver() }`, an `XmlDocument` given an `XmlUrlResolver`.
**Prefer:** `XmlReader.Create(stream)` with default settings; if a DTD is truly needed, `DtdProcessing.Parse` without an `XmlResolver`.
**Why:** the default of `XmlReaderSettings.DtdProcessing` is `Prohibit` ✅[^xmlsettings].
**Evidence:** an XML document declaring an external entity `file:///…/kb-xxe-secret.txt`: `XmlReader` with defaults threw `XmlException: For security reasons DTD is prohibited in this XML document`; with `DtdProcessing.Parse` and an `XmlUrlResolver`, the element's text became `TOP-SECRET`, the file's content; `XmlDocument.LoadXml` with defaults left it empty ✅[^lab].
**Exceptions:** trusted, internal XML with a known DTD.
**Check it:** `CA3075` is off by default in .NET 10 ✅[^ca3075] and did not report the lab's `XmlDocument` sample under `AnalysisMode=All` ✅[^lab]: search for `DtdProcessing.Parse` and `XmlUrlResolver`.

### `CS-S9` TLS stays on its defaults
**Seen in code as:** `ServerCertificateCustomValidationCallback = (_, _, _, _) => true`, `HttpClientHandler.DangerousAcceptAnyServerCertificateValidator`, `EnabledSslProtocols = SslProtocols.Tls12`.
**Prefer:** no callback (the operating system validates the certificate chain and name); no hard-coded protocol versions; for development certificates, trust the certificate on the machine instead.
**Why:** CA5398 asks to avoid hard-coded `SslProtocols` values; its message in the lab read "Avoid hardcoding SslProtocols 'Tls12' to ensure your application remains secure in the future" ✅[^ca5398] ✅[^lab]. CA5359 targets callbacks that always return `true`, but its page describes `ServicePointManager.ServerCertificateValidationCallback` ✅[^ca5359].
**Evidence:** under `AnalysisMode=All`, CA5398 reported `SslProtocols.Tls12`; no rule reported the `HttpClientHandler` callback that returns `true` ✅[^lab].
**Exceptions:** pinning a known certificate in a callback that really checks it.
**Check it:** search for `ServerCertificateCustomValidationCallback`, `DangerousAcceptAnyServerCertificateValidator` and `SslProtocols.`.

### `CS-S10` Processes get an argument list, not a command line
**Seen in code as:** `new ProcessStartInfo("sh", "-c \"convert " + file + "\"")`, `Arguments = $"--name {userName}"`, `UseShellExecute = true`.
**Prefer:**
```csharp
var psi = new ProcessStartInfo("/usr/bin/convert");
psi.ArgumentList.Add(inputPath);
psi.ArgumentList.Add(outputPath);
```
**Why:** strings added to `ArgumentList` need no escaping, which the runtime does ✅[^psi-arglist]; `UseShellExecute` is `false` by default on .NET (it was `true` on .NET Framework) ✅[^psi-shell].
**Evidence:** `printf "[%s]\n"` started with `ArgumentList` items `a b` and `c"d; rm -rf x` printed `[a b] [c"d; rm -rf x]`: two literal arguments, nothing executed; `new ProcessStartInfo().UseShellExecute` was `False` ✅[^lab].
**Exceptions:** none for input from outside. `ArgumentList` removes the shell, not the program's own parsing: a user value `-la` given to `ls` through `ArgumentList` was still read as options, and only a preceding `--` made `ls` treat it as a file name (`ls: -la: No such file or directory`) ✅[^lab]. Put `--` before user values when the program supports it, and validate values against what the program accepts.
**Check it:** search for `Arguments =` built with `+` or `$"`, and for `UseShellExecute = true`.

### `CS-S11` Encryption is authenticated; hashing for security is SHA-256 or stronger
**Seen in code as:** `aes.Mode = CipherMode.ECB`; AES-CBC with no MAC; `MD5.HashData` or `SHA1` used for integrity or signatures.
**Prefer:** `AesGcm` with a 256-bit key from `RandomNumberGenerator` and a new nonce for every message with the same key. Where an attacker could change both the data and its hash, a plain hash proves nothing: use a keyed `HMACSHA256` for integrity and a signature API (`RSA`, `ECDsa`) for signatures, and SHA-256 or stronger only for fingerprints and checksums.
**Why:** `AesGcm.Decrypt` throws `AuthenticationTagMismatchException` (on .NET 8 and later) when the tag cannot be verified, and the nonce should be unique for every operation with the same key ✅[^aesgcm]. CA5358 flags unsafe cipher modes such as ECB; CA5351 flags MD5 as broken and CA5350 SHA-1 as weak ✅[^ca5358] ✅[^ca5351] ✅[^ca5350].
**Evidence:** after one bit of an `AesGcm` ciphertext was flipped, `Decrypt` threw `AuthenticationTagMismatchException`; under `AnalysisMode=All`, CA5358, CA5351 and CA5350 reported the ECB, MD5 and SHA-1 samples ✅[^lab].
**Exceptions:** MD5 or SHA-1 as non-security checksums for interoperability.
**Check it:** enable the three rules; review every `Aes.Create()`.

### `CS-S12` `SecureString` is not a protection on .NET
**Seen in code as:** passwords converted to `SecureString` "for safety", APIs designed around it.
**Prefer:** keep secrets out of logs and long-lived objects, clear buffers you own with `CryptographicOperations.ZeroMemory`, and use the operating system's secret stores.
**Why:** Microsoft recommends not using `SecureString` for new development on .NET or when migrating from .NET Framework ✅[^securestring].
**Exceptions:** existing APIs that still require it.
**Check it:** search for `SecureString` in new code.

### `CS-S13` Security analyzers are switched on, and their blind spots known
**Seen in code as:** a project with default analyzer settings, treated as "scanned".
**Prefer:** `<AnalysisModeSecurity>All</AnalysisModeSecurity>`, an `AnalysisMode<Category>` property ✅[^msbuild-analysis], or `AnalysisMode=All` in CI (continuous integration), plus code review for the patterns no rule caught (`CS-S5`, `CS-S8`, `CS-S9`). How to set categories and severities is in `dotnet/tooling/analyzers-and-code-quality.md`.
**Why:** every security rule used here is off by default in .NET 10, according to its rule page ✅[^ca5394] ✅[^ca2100] ✅[^ca3075] ✅[^ca5359].
**Evidence:** one class with twelve samples: the default build reported only SYSLIB0060; `AnalysisMode=All` reported CA5394, CA5351, CA5350, CA5358, CA5398, CA5379, CA5387, CA2300 and CA2301, and nothing for the concatenated `IDbCommand.CommandText`, the `XmlDocument` with an `XmlUrlResolver`, or the trust-all `HttpClientHandler` callback ✅[^lab]. CA2100's silence depends on the type: it did report the same concatenation on a `DbCommand` ✅[^rerun].
**Exceptions:** none.
**Check it:** keep a small file of known-bad samples in a test project and confirm the rules still fire after SDK upgrades.

## Takeaways
- Generate every token, code, salt and random symmetric key with `RandomNumberGenerator` (password-derived keys come from `CS-S3`, asymmetric keys from their algorithm's own key generation), and compare secrets with `FixedTimeEquals`. [rule-candidate]
- Hash passwords with a slow, salted function: Argon2id first in OWASP's order, or PBKDF2 through `Rfc2898DeriveBytes.Pbkdf2` with SHA-256, a random salt and at least 600,000 iterations ✅[^owasp-pw]. [rule-candidate]
- Treat every path, archive entry, SQL value, XML document and process argument from outside as hostile: resolve and check paths, extract with `ExtractToDirectory`, parameterize SQL, keep DTDs prohibited, pass `ArgumentList`. [rule-candidate]
- Never disable certificate validation; no default or `All` analyzer caught the `HttpClientHandler` callback in the lab ✅[^lab].
- Turn the security rules on: all twelve used here are off by default, and three of them still missed their samples (CA2100 only in its `IDbCommand` form) ✅[^lab] ✅[^rerun].

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, Apple M2) where every behaviour marked with this note ran on 2026-12-01: the file-based apps `behaviours.cs`, `sql.cs` (`Microsoft.Data.Sqlite` 10.0.12 restored into a lab `NUGET_PACKAGES` folder), `binfmt.cs`, `binfmt-nopragma.cs` and `review-sec.cs` (symbolic link, guarded zip extraction, `ls` with `ArgumentList`), and a `dotnet new classlib` sample built with default settings and with `-p:AnalysisMode=All`; outputs are quoted in each note. [^lab]
- `dotnet/lab-setup.md` — review re-run on 2026-12-02 on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64, Apple M2, outbound network blocked): the same `behaviours.cs`, `review-sec.cs`, `binfmt.cs`, `binfmt-nopragma.cs` and `sql.cs` (with `Microsoft.Data.Sqlite` 10.0.15 from a local package folder) reproduced every quoted output, including `Pbkdf2` with 600,000 iterations in 92 ms; the analyzer sample reproduced exactly (default build: SYSLIB0060 only; `-p:AnalysisMode=All`: CA5394, CA5351, CA5350, CA5358, CA5398, CA5379, CA5387, CA2300, CA2301). Two new checks: (1) a class library with `A(IDbCommand cmd, string name) { cmd.CommandText = "… WHERE Name = '" + name + "'"; }`, the same body in `B(DbCommand cmd, string name)`, and `C(IDbConnection c, string name)` setting an interpolated string on `c.CreateCommand()`, built with `-p:AnalysisMode=All`: CA2100 reported `B` only; (2) a file-based app that created `root/link` as a symbolic link to a folder outside `root`: `new FileInfo(root/link/secret.txt).ResolveLinkTarget(true)` and its `LinkTarget` returned null, `new DirectoryInfo(root/link).ResolveLinkTarget(true)` returned the outside folder. [^rerun]
- [FileSystemInfo.ResolveLinkTarget(Boolean) Method](https://learn.microsoft.com/en-us/dotnet/api/system.io.filesysteminfo.resolvelinktarget) — Microsoft, living. Rank 1. Backs: gets a link's target; `returnFinalTarget: true` follows links to the final target. [^resolvelink]
- [Random Class](https://learn.microsoft.com/en-us/dotnet/api/system.random) — Microsoft, living. Rank 1. Backs: use `RandomNumberGenerator` for cryptographically secure numbers. [^random]
- [CryptographicOperations.FixedTimeEquals Method](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.cryptographicoperations.fixedtimeequals) — Microsoft, living. Rank 1. Backs: time depends on length, not values. [^fixedtime]
- [SYSLIB0060: Rfc2898DeriveBytes constructors are obsolete](https://learn.microsoft.com/en-us/dotnet/fundamentals/syslib-diagnostics/syslib0060) — Microsoft, living. Rank 1. Backs: all constructors obsolete from .NET 10. [^syslib0060]
- [BinaryFormatter migration guide](https://learn.microsoft.com/en-us/dotnet/standard/serialization/binaryformatter-migration-guide/) — Microsoft, living. Rank 1. Backs: no implementation since .NET 9; the APIs throw `PlatformNotSupportedException`. [^bf-migration]
- [SYSLIB0011: BinaryFormatter serialization is obsolete](https://learn.microsoft.com/en-us/dotnet/fundamentals/syslib-diagnostics/syslib0011) — Microsoft, living. Rank 1. Backs: obsolete because of its security vulnerabilities. [^syslib0011]
- [Parameters (Microsoft.Data.Sqlite)](https://learn.microsoft.com/en-us/dotnet/standard/data/sqlite/parameters) — Microsoft, living. Rank 1. Backs: parameters protect against SQL injection by treating input as a literal value. [^sqlite-params]
- [Path.Combine and Path.Join (System.IO.Path)](https://learn.microsoft.com/en-us/dotnet/api/system.io.path) — Microsoft, living. Rank 1. Backs: `Combine` restarts at an absolute path; `Join` does not root the result. [^path]
- [ZipFile.ExtractToDirectory Method](https://learn.microsoft.com/en-us/dotnet/api/system.io.compression.zipfile.extracttodirectory) — Microsoft, living. Rank 1. Backs: `IOException` when an entry would land outside the destination. [^zipfile]
- [XmlReaderSettings.DtdProcessing Property](https://learn.microsoft.com/en-us/dotnet/api/system.xml.xmlreadersettings.dtdprocessing) — Microsoft, living. Rank 1. Backs: the default is `Prohibit`. [^xmlsettings]
- [ProcessStartInfo.ArgumentList Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.processstartinfo.argumentlist) — Microsoft, living. Rank 1. Backs: items need no escaping. [^psi-arglist]
- [ProcessStartInfo.UseShellExecute Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.processstartinfo.useshellexecute) — Microsoft, living. Rank 1. Backs: `false` by default on .NET, `true` on .NET Framework. [^psi-shell]
- [AesGcm Class](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.aesgcm) — Microsoft, living. Rank 1. Backs: `AuthenticationTagMismatchException` on .NET 8+; a unique nonce per operation with the same key. [^aesgcm]
- [SecureString Class](https://learn.microsoft.com/en-us/dotnet/api/system.security.securestring) — Microsoft, living. Rank 1. Backs: not recommended for new development on .NET. [^securestring]
- [CA5394: Do not use insecure randomness](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca5394) — Microsoft, living. Rank 1. Backs: the rule; off by default in .NET 10. [^ca5394]
- [CA5379: Ensure key derivation function algorithm is sufficiently strong](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca5379) — Microsoft, living. Rank 1. Backs: the rule. [^ca5379]
- [CA5387: Do not use weak key derivation function with insufficient iteration count](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca5387) — Microsoft, living. Rank 1. Backs: the rule and its 100,000-iteration threshold. [^ca5387]
- [CA2100: Review SQL queries for security vulnerabilities](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2100) — Microsoft, living. Rank 1. Backs: off by default in .NET 10. [^ca2100]
- [CA3075: Insecure DTD Processing](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca3075) — Microsoft, living. Rank 1. Backs: off by default in .NET 10. [^ca3075]
- [CA5398: Avoid hardcoded SslProtocols values](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca5398) — Microsoft, living. Rank 1. Backs: the rule. [^ca5398]
- [CA5359: Do not disable certificate validation](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca5359) — Microsoft, living. Rank 1. Backs: the rule's scope (`ServicePointManager.ServerCertificateValidationCallback`); off by default in .NET 10. [^ca5359]
- [CA5358: Do Not Use Unsafe Cipher Modes](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca5358) — Microsoft, living. Rank 1. Backs: the rule. [^ca5358]
- [CA5351: Do Not Use Broken Cryptographic Algorithms](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca5351) — Microsoft, living. Rank 1. Backs: the rule. [^ca5351]
- [CA5350: Do Not Use Weak Cryptographic Algorithms](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca5350) — Microsoft, living. Rank 1. Backs: the rule. [^ca5350]
- [MSBuild reference for .NET SDK projects: AnalysisMode&lt;Category&gt;](https://learn.microsoft.com/en-us/dotnet/core/project-sdk/msbuild-props#analysismodecategory) — Microsoft, living. Rank 1. Backs: `AnalysisModeSecurity` turns on the security rules category. [^msbuild-analysis]
- [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) — OWASP, living. Rank 3. Backs: 600,000 iterations for PBKDF2-HMAC-SHA256. [^owasp-pw]
- [CWE-367: Time-of-check Time-of-use (TOCTOU) Race Condition](https://cwe.mitre.org/data/definitions/367.html) — MITRE, living. Rank 3. Backs: Lookup notes `CS-S6` (a resource's state can change between the check and the use, invalidating the check). [^cwe367]

## Related
- `dotnet/app-model/system-text-json.md` — safe deserialization of JSON.
- `dotnet/fundamentals/regular-expressions.md` — timeouts and the non-backtracking engine for untrusted patterns and input.
- `dotnet/io/streams-files-and-encodings.md` — how paths are combined and normalized.
- `dotnet/tooling/analyzers-and-code-quality.md` — enabling rule categories.
- `security/` — token storage and session security across stacks.
