import os, sys, warnings
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "0")

def show(tag, *a):
    print(f"[{tag}]", *a, flush=True)

def err(tag, fn):
    """Run fn; print the exception class and the first line of its message."""
    try:
        r = fn()
        show(tag, "no error ->", r)
    except Exception as e:  # noqa: BLE001
        lines = [l.strip() for l in str(e).strip().splitlines() if l.strip()]
        first = lines[0] if lines else ""
        if first == "in user code:" and len(lines) > 1:
            first = "in user code: ... " + lines[-1]
        show(tag, type(e).__name__ + ":", first[:400])
