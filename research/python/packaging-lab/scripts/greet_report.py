# /// script
# requires-python = ">=3.12"
# dependencies = ["lab-greet >= 0.1, < 1"]
# ///
"""A single-file script whose dependency comes from the lab's local index."""

import importlib.metadata
import sys

from lab_greet import greet

print(greet("script"))
print("lab-greet version:", importlib.metadata.version("lab-greet"))
print("runs in a venv:", sys.prefix != sys.base_prefix)
print("prefix:", sys.prefix)
