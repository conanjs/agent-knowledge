"""AST codemod: rename function cart.total.total -> cart_total, edit only real references."""
import ast, sys, pathlib
OLD, NEW, MOD = "total", "cart_total", "cart.total"
root = pathlib.Path(sys.argv[1]); edits = []
for path in sorted(root.rglob("*.py")):
    src = path.read_text(); tree = ast.parse(src); lines = src.splitlines(keepends=True)
    is_def_module = path.with_suffix("").as_posix().endswith(MOD.replace(".", "/"))
    from_names, mod_aliases = set(), set()
    for n in ast.walk(tree):
        if isinstance(n, ast.ImportFrom) and n.module == MOD:
            from_names |= {a.asname or a.name for a in n.names if a.name == OLD}
        if isinstance(n, ast.Import):
            mod_aliases |= {a.asname or a.name for a in n.names if a.name == MOD}
    spans = []  # (line, col_start, col_end)
    for n in ast.walk(tree):
        if isinstance(n, ast.FunctionDef) and n.name == OLD and is_def_module:
            col = lines[n.lineno-1].index("def ") + 4; spans.append((n.lineno, col, col+len(OLD)))
        elif isinstance(n, ast.ImportFrom) and n.module == MOD:
            for a in n.names:
                if a.name == OLD:  # alias nodes carry positions on Python >= 3.10
                    spans.append((a.lineno, a.col_offset, a.col_offset+len(OLD)))
        elif isinstance(n, ast.Name) and n.id == OLD and (OLD in from_names or is_def_module):
            spans.append((n.lineno, n.col_offset, n.end_col_offset))
        elif isinstance(n, ast.Attribute) and n.attr == OLD and isinstance(n.value, ast.Name) and n.value.id in mod_aliases:
            spans.append((n.end_lineno, n.end_col_offset-len(OLD), n.end_col_offset))
    for ln, a, b in sorted(spans, reverse=True):
        s = lines[ln-1]; lines[ln-1] = s[:a] + NEW + s[b:]; edits.append(f"{path.relative_to(root)}:{ln}")
    path.write_text("".join(lines))
print(len(edits), "edits:", ", ".join(sorted(edits)))
