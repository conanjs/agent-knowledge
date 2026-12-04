"""Write the T-203 source excerpts (one text file per source file), keeping each source's own line numbers.

Usage (from this folder): python -I make-excerpts.py <raw-dir> .
<raw-dir> holds the files fetched on 2026-12-04 with curl from raw.githubusercontent.com at the refs below, saved under
the file names in SOURCES. The fetched full files are not committed (they are public at the pinned refs).
"""
import os
import sys

DATE = "2026-12-04"
RT_TAG, RT_SHA = "v10.0.12", "4271d88e0aebf3d04f188f1334c2220d80555ef6"   # dotnet/runtime tag, commit of 2026-08-21
SDKAPI = "656e9656bfaef34dd29cd7ee9e1146aec17e924c"                      # MicrosoftDocs/sdk-api branch docs, 2026-10-09

# (excerpt file, repo, ref label, ref, path, raw file name, backs, [(first, last), ...])
SOURCES = [
    ("process-01-PasteArguments.Windows.txt", "dotnet/runtime", f"tag {RT_TAG} (commit {RT_SHA})", RT_TAG,
     "src/libraries/System.Private.CoreLib/src/System/PasteArguments.Windows.cs", "PasteArguments.Windows.cs",
     "P1: what the pasting is designed for: a string that parses back into the originals under the VC parsing rules",
     [(11, 15)]),
    ("process-02-PasteArguments.txt", "dotnet/runtime", f"tag {RT_TAG} (commit {RT_SHA})", RT_TAG,
     "src/libraries/System.Private.CoreLib/src/System/PasteArguments.cs", "PasteArguments.cs",
     "P1: AppendArgument and the parsing rules it writes for; an argument is quoted only for whitespace, a quote or empty",
     [(10, 27), (65, 72), (81, 93)]),
    ("process-03-ProcessStartInfo.txt", "dotnet/runtime", f"tag {RT_TAG} (commit {RT_SHA})", RT_TAG,
     "src/libraries/System.Diagnostics.Process/src/System/Diagnostics/ProcessStartInfo.cs", "ProcessStartInfo.cs",
     "P1: every ArgumentList item goes through PasteArguments.AppendArgument", [(198, 216)]),
    ("process-04-CommandLineToArgvW.txt", "MicrosoftDocs/sdk-api", f"branch docs (commit {SDKAPI})", SDKAPI,
     "sdk-api-src/content/shellapi/nf-shellapi-commandlinetoargvw.md", "nf-shellapi-commandlinetoargvw.md",
     "P1: a second documented Windows parser, CommandLineToArgvW: 'similar to' the C run-time argv; its backslash and "
     "quotation-mark rules (published as https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-commandlinetoargvw)",
     [(58, 58), (96, 98), (103, 107)]),
]


def main(raw_dir, out_dir):
    for name, repo, label, ref, path, raw, backs, ranges in SOURCES:
        with open(os.path.join(raw_dir, raw), encoding="utf-8") as f:
            lines = f.read().split("\n")
        if lines and lines[-1] == "":
            lines.pop()
        out = [f"Repository: https://github.com/{repo}", f"Ref: {label}",
               f"File: {path} ({len(lines)} lines)",
               f"URL: https://github.com/{repo}/blob/{ref}/{path}",
               f"Fetched from: https://raw.githubusercontent.com/{repo}/{ref}/{path}",
               f"Date read: {DATE}", f"Backs: {backs}",
               "Lines quoted: " + ", ".join(f"{a}-{b}" if a != b else f"{a}" for a, b in ranges), ""]
        for i, (a, b) in enumerate(ranges):
            if i:
                out.append("   ...")
            for n in range(a, b + 1):
                out.append(f"{n:6} | {lines[n - 1]}")
        with open(os.path.join(out_dir, name), "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(out) + "\n")
        print(name)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
