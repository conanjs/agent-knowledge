# Lab: renaming a function with text replace versus an AST codemod (2026-12-08)

Backs `knowledge/ai-agents/code-retrieval-for-agents.md` → Worked example.

- **Machine:** macOS 26 (Darwin 25.1), Python 3.13.7, run inside a Claude Code 2.1.337 Bash session.
- **Repo under test:** `cart/` — three files; the function `total` in `cart/total.py` is imported by name in `checkout.py` and through a module alias in `report.py`. The word `total` also appears as a module name, an attribute (`order.total`), a string and a comment.
- **Run:** `sh run.sh`. It copies `cart/` three times into `out/`, renames with a whole-word text replace and with `rename_total.py` (Python's standard `ast` module), and runs `check.py` on each copy.

## Result (2026-12-08)

```text
word occurrences of total: 10
text rename changed: 10 occurrences
4 edits: cart/checkout.py:1, cart/checkout.py:4, cart/report.py:4, cart/total.py:1
base: 8.0 [8.0]
sed: ModuleNotFoundError: No module named 'cart.cart_total'
ast: 8.0 [8.0]
```

The text rename also rewrote the module path `cart.total` (so the import fails), the attribute `order.total`, the string `"total:"` and the comment. The AST codemod changed the 4 real references and the check still prints `8.0 [8.0]`.

The first run used BSD `sed -E 's/[[:<:]]total[[:>:]]/cart_total/g'`; `run.sh` uses `perl` for portability. Both changed all 10 occurrences.

## Side observation: search commands inside Claude Code's shell

In the same Claude Code 2.1.337 Bash session on macOS, `type grep find` printed `grep is a shell function` and `find is a shell function`, both defined in Claude Code's shell snapshot file, and `type rg` showed a function that runs the Claude Code binary with `argv0` set to `rg`. This matches the tools reference: on macOS, Linux and WSL the Grep and Glob tools are off by default and `grep` and `find` in Claude's shell run embedded versions of ugrep and bfs.
