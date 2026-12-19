# SQLAlchemy 2.1.10 async with aiosqlite: without greenlet; then a yield dependency over
# async_sessionmaker: closed after the response? rolled back when the handler raises?
# expire_on_commit=True and reading an attribute after commit; `with AsyncSession(...)` (not async with).
import asyncio, subprocess, sys
code_no_greenlet = "from sqlalchemy.ext.asyncio import create_async_engine\nimport asyncio\nasync def m():\n  e=create_async_engine('sqlite+aiosqlite:///:memory:')\n  async with e.connect() as c: pass\nasyncio.run(m())"
r = subprocess.run([sys.executable, "-c", code_no_greenlet], capture_output=True, text=True)
print("without greenlet: exit", r.returncode, "|", (r.stderr.strip().splitlines() or ["ok"])[-1][:220])
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--disable-pip-version-check", "greenlet"], check=True, capture_output=True)
import importlib.metadata as md; print("installed greenlet", md.version("greenlet"))

import httpx
from typing import Annotated
from fastapi import Depends, FastAPI
from sqlalchemy import String, select
from sqlalchemy.exc import MissingGreenlet
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

class Base(DeclarativeBase): pass
class Item(Base):
    __tablename__ = "item"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(30))

engine = create_async_engine("sqlite+aiosqlite:////tmp/lab.db")
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)
seen = {}
async def get_session():
    async with SessionLocal() as session:
        seen["session"] = session
        yield session

app = FastAPI()
@app.post("/ok")
async def ok(s: Annotated[AsyncSession, Depends(get_session)]):
    s.add(Item(name="kept")); await s.commit(); return {}
@app.post("/fail")
async def fail(s: Annotated[AsyncSession, Depends(get_session)]):
    s.add(Item(name="lost")); await s.flush(); raise RuntimeError("handler failed")

async def main():
    async with engine.begin() as c: await c.run_sync(Base.metadata.drop_all); await c.run_sync(Base.metadata.create_all)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app, raise_app_exceptions=False), base_url="http://t") as c:
        r = await c.post("/ok"); print("/ok:", r.status_code, "| session still in a transaction after the response:", seen["session"].in_transaction())
        r = await c.post("/fail"); print("/fail:", r.status_code, "| session in transaction after:", seen["session"].in_transaction())
    async with SessionLocal() as s:
        print("rows in table:", (await s.scalars(select(Item.name))).all())
    async with async_sessionmaker(engine, expire_on_commit=True)() as s:
        it = Item(name="x"); s.add(it); await s.commit()
        try:
            print("expire_on_commit=True, read it.name after commit:", it.name)
        except Exception as e:   # SQLAlchemy wraps MissingGreenlet in StatementError
            print("expire_on_commit=True, read it.name after commit:", type(e).__name__, "-", str(e).splitlines()[0][:160])
    try:
        with AsyncSession(engine) as s:
            print("plain with AsyncSession(engine): entered", type(s).__name__)
        print("after the block: session closed?", not s.in_transaction())
    except Exception as e:
        print("plain with AsyncSession(engine):", type(e).__name__, str(e)[:160])
asyncio.run(main())
