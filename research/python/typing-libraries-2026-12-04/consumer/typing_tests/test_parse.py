"""Annotation tests in the style of the typing docs' quality page:
assert_type for what must hold, type: ignore for what must fail.
Run with mypy --warn-unused-ignores."""
from typing import assert_type

from typedlib import parse

assert_type(parse("1"), int)
assert_type(parse(b"1"), str)
parse(3.0)  # type: ignore[call-overload]
# The next ignore is wrong on purpose: the call is valid, so there is nothing to ignore.
parse("1")  # type: ignore[call-overload]
