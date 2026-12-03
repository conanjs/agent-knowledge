"""The Worked example of knowledge/python/standard-library/sqlite3-databases.md, run as printed.

Run: python -I worked_example.py   (works in a temporary folder that it deletes)
"""
import os
import shutil
import sqlite3
import sys
import tempfile
from contextlib import closing

tmp = tempfile.mkdtemp(prefix="t84-we-")
os.chdir(tmp)
print(sys.version.split()[0])

with closing(sqlite3.connect("bank.db", autocommit=False)) as con:
    con.row_factory = sqlite3.Row
    con.execute("CREATE TABLE IF NOT EXISTS acct(name PRIMARY KEY, cents INTEGER)")
    con.executemany("INSERT OR IGNORE INTO acct VALUES (?, ?)", [("a", 1000), ("b", 0)])
    con.commit()                                  # table and two rows saved; a new transaction is open
    try:
        with con:                                 # one transfer = one transaction
            con.execute("UPDATE acct SET cents = cents - :n WHERE name = 'a'", {"n": 300})
            con.execute("UPDATE acct SET cents = cents + :n WHERE name = 'b'", {"n": 300})
    except sqlite3.Error:
        pass                                      # both updates rolled back together
    print([dict(r) for r in con.execute("SELECT * FROM acct")])

os.chdir(os.path.dirname(tmp))
shutil.rmtree(tmp)
