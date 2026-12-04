"""Inline annotations plus a py.typed marker (PEP 561)."""
from typing import overload

__all__ = ["parse", "untyped_helper", "Point"]


@overload
def parse(raw: str) -> int: ...
@overload
def parse(raw: bytes) -> str: ...
def parse(raw: str | bytes) -> int | str:
    if isinstance(raw, str):
        return int(raw)
    return raw.decode()


def untyped_helper(x, y=2):          # public but unannotated: lowers type completeness
    return x * y


class Point:
    def __init__(self, x: float, y: float) -> None:
        self.x = x
        self.y = y
        self.label = None            # inferred, not declared
