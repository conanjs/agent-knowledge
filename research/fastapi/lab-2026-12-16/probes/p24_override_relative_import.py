# T-217: does a dependency override miss when the test imports the dependency under another module name?
import os, sys, textwrap, tempfile
root = tempfile.mkdtemp()
os.makedirs(f"{root}/app")
open(f"{root}/app/__init__.py", "w").close()
open(f"{root}/app/deps.py", "w").write("def get_db():\n    return 'real'\n")
open(f"{root}/app/main.py", "w").write(textwrap.dedent("""
    from fastapi import FastAPI, Depends
    from .deps import get_db          # relative import inside the package
    app = FastAPI()
    @app.get("/")
    def read(db=Depends(get_db)): return {"db": db}
"""))
sys.path[:0] = [root, f"{root}/app"]   # both the project root and the package folder on sys.path
from fastapi.testclient import TestClient
from app.main import app
import app.deps as absolute            # same module the app used: app.deps
import deps as toplevel                # same file, imported as a different module: deps
print("same module object:", absolute is toplevel, "| same function:", absolute.get_db is toplevel.get_db)
c = TestClient(app)
app.dependency_overrides[toplevel.get_db] = lambda: "fake"
print("override keyed by deps.get_db     ->", c.get("/").json())
app.dependency_overrides.clear()
from app.deps import get_db
app.dependency_overrides[get_db] = lambda: "fake"
print("override keyed by app.deps.get_db ->", c.get("/").json())
