"""PY-C11: an __add__ that raises stops Python before it tries the other operand's __radd__; NotImplemented lets __radd__ answer.
Run: python3.15 -I probe_radd.py"""
import sys
print(sys.version.split()[0])

class FeetAny:                        # adds itself to any left operand that has a value v in metres
    def __init__(self, v): self.v = v
    def __radd__(self, o):
        return type(o)(o.v + self.v * 0.3048) if hasattr(o, "v") else NotImplemented

class PoliteMeters:                   # returns NotImplemented for operands it does not know
    def __init__(self, v): self.v = v
    def __add__(self, o):
        if not isinstance(o, PoliteMeters): return NotImplemented
        return PoliteMeters(self.v + o.v)

class RaisingMeters:                  # raises instead
    def __init__(self, v): self.v = v
    def __add__(self, o):
        if not isinstance(o, RaisingMeters): raise TypeError("only RaisingMeters")
        return RaisingMeters(self.v + o.v)

for cls in (PoliteMeters, RaisingMeters):
    try:
        print(f"{cls.__name__}(1) + FeetAny(10) ->", round((cls(1) + FeetAny(10)).v, 3))
    except TypeError as e:
        print(f"{cls.__name__}(1) + FeetAny(10) -> TypeError: {e}")
