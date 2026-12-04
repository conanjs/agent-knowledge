"""PY-I18: -OO strips docstrings. Run: run.sh python3.15 probe_oo.py _OO -OO   (that is, python3.15 -I -OO probe_oo.py)"""
import sys

def area(r):
    """Return the area of a circle of radius r."""
    return 3.14159 * r * r

print(repr(area.__doc__), "| sys.flags.optimize:", sys.flags.optimize)
