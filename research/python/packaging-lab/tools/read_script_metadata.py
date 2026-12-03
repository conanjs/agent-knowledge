"""Read a script's inline metadata with the specification's reference implementation.

Usage: python -I read_script_metadata.py <script>
The read() function is copied from the "Inline script metadata" specification
(packaging.python.org). The script is read twice: in text mode, where Python
turns CRLF into LF, and as bytes decoded without that translation.
"""

import re
import sys
import tomllib

REGEX = r'(?m)^# /// (?P<type>[a-zA-Z0-9-]+)$\s(?P<content>(^#(| .*)$\s)+)^# ///$'


def read(script: str) -> dict | None:
    name = 'script'
    matches = list(
        filter(lambda m: m.group('type') == name, re.finditer(REGEX, script))
    )
    if len(matches) > 1:
        raise ValueError(f'Multiple {name} blocks found')
    elif len(matches) == 1:
        content = ''.join(
            line[2:] if line.startswith('# ') else line[1:]
            for line in matches[0].group('content').splitlines(keepends=True)
        )
        return tomllib.loads(content)
    else:
        return None


path = sys.argv[1]
for label, text in (
    ("text mode", lambda: open(path, encoding="utf-8").read()),
    ("bytes, no newline translation", lambda: open(path, "rb").read().decode("utf-8")),
):
    try:
        print(f"{label}: {read(text())!r}")
    except ValueError as exc:
        print(f"{label}: {type(exc).__name__}: {exc}")
