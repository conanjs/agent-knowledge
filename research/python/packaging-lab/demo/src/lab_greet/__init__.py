"""Demo package for the packaging lab."""

from importlib.metadata import version

__all__ = ["greet"]


def greet(name: str) -> str:
    return f"hello, {name}, from lab-greet {version('lab-greet')}"
