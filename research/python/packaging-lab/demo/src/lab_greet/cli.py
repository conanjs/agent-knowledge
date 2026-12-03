"""The lab-greet command (a console_scripts entry point)."""

import sys

from lab_greet import greet


def main() -> int:
    name = sys.argv[1] if len(sys.argv) > 1 else "world"
    print(greet(name))
    print("argv[0]:", sys.argv[0])
    print("executable:", sys.executable)
    return 0
