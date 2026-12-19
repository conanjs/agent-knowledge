---
schema: knowledge-doc/v1
type: concept
topic: fastapi/applications
status: verified
applies-to: ["FastAPI 0.168.1", "SQLModel 0.0.50 (tutorial)", "SQLAlchemy 2.1 (docs); 2.1.10 with aiosqlite 0.22.1 and greenlet 3.5.6 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, sqlalchemy, sqlmodel, asyncsession, async-sessionmaker, expire-on-commit, missinggreenlet, session-per-request, yield-dependency]
derived-from: [fastapi/applications/applications-deep-dive.md]
ranked-sources: true
---

# Database sessions in FastAPI: one session per request

## Summary
**TL;DR:** The app holds one engine, and a `yield` dependency opens a new session for each request and closes it afterwards; FastAPI's SQL tutorial does exactly this with SQLModel's `Session` ✅[^fa-sql]. With SQLAlchemy 2.1's asyncio extension the same shape uses `create_async_engine` and an `async_sessionmaker`, but implicit IO is forbidden: no lazy loading, no reading expired attributes, so `expire_on_commit` should normally be `False`, and one `AsyncSession` serves one task only ✅[^sa-asyncio][^sa-session].
**Use this when:** you wire a database session into path operations, move from `Session` to `AsyncSession`, or meet `MissingGreenlet`, `IllegalStateChangeError`, a pool timeout or `Event loop is closed` warnings.
**Not this doc:** when the code after `yield` runs and the `scope` values → `fastapi/dependencies/yield-dependencies-and-scopes.md`; a test database → `fastapi/applications/testing.md`; isolation levels and locks → `postgresql/transactions-and-isolation-deep-dive.md`.

## Problem
A session keeps the loaded objects in memory and tracks their changes ✅[^fa-sql], and it represents a single database transaction in progress ✅[^sa-asyncio]. A session that is not closed holds its pooled connection until garbage collection, which cannot be relied on to release it in time, so enough of them exhaust the pool ✅[^sa-errors]. With `AsyncSession` three things break: reading a relationship that was not loaded and reading any attribute after a commit with the default factory settings, both of which work with a synchronous `Session`, and sharing one session across concurrent tasks ✅[^sa-asyncio][^sa-errors].

## Mental model
**Analogy:** the engine is a building's water main, laid once. Each request opens its own tap (a session), draws what it needs, and closes the tap when it leaves. Under asyncio every drop must be asked for explicitly with `await`: a pipe that would fill on its own (a lazy load) is not allowed.

**Artifact:** the async version of the tutorial's dependency, as run in the lab.
```python
engine = create_async_engine("sqlite+aiosqlite:////tmp/lab.db")    # once per app
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)  # factory

async def get_session():
    async with SessionLocal() as session:   # one AsyncSession per request
        yield session                       # closed when the block exits

SessionDep = Annotated[AsyncSession, Depends(get_session)]
```
The shape is the tutorial's `get_session()` ✅[^fa-sql] with SQLAlchemy's async factory ✅[^sa-asyncio]; FastAPI's own pages show only the synchronous version.

## How it works
1. **One engine.** The engine holds the connections, and the app has one engine object for all its code ✅[^fa-sql]. For SQLite the tutorial passes `connect_args={"check_same_thread": False}`, because one request can use more than one thread, for example in dependencies ✅[^fa-sql].
2. **One session per request.** A `yield` dependency provides a new `Session` for each request: `get_session()` opens `with Session(engine) as session:` and yields it, and `SessionDep = Annotated[Session, Depends(get_session)]` is the alias path operations declare ✅[^fa-sql]. A create endpoint adds the object to the session, commits, refreshes it and returns it ✅[^fa-sql].
3. **Tables and migrations.** The tutorial creates tables at startup by registering `create_db_and_tables` as a lifespan dependency, `FastAPI(dependencies=[Depends(create_db_and_tables, scope="lifespan")])`, which FastAPI calls once before serving requests ✅[^fa-sql]. For production it suggests a migration script run before the app starts, with Alembic used directly for now ✅[^fa-sql].
4. **The async objects.** `create_async_engine()` creates an `AsyncEngine` ✅[^sa-asyncio]. `AsyncSession` is the asyncio version of `Session`, a proxy for a traditional `Session`, and `async_sessionmaker` is the configurable factory that makes new ones, like `sessionmaker` ✅[^sa-asyncio]. In SQLAlchemy 2.1 greenlet is no longer installed by default: the asyncio extension needs the `sqlalchemy[asyncio]` install target ✅[^sa-asyncio].
5. **Closing.** A session opened in `async with` is closed at the end of the block, which equals calling `AsyncSession.close()` ✅[^sa-asyncio]. Sessions should be closed explicitly when their work is done; garbage collection cannot be relied on to release connections in time ✅[^sa-errors].
6. **Commit and rollback.** A `begin()` block frames the transaction: if all operations succeed it commits, and if an exception is raised it rolls back immediately before propagating the exception ✅[^sa-session]. Database IO normally does not happen at `begin()`, because transactions start on demand ✅[^sa-asyncio]. `Session.rollback()` expires everything in the session and should be avoided outside error cases ✅[^sa-errors].
7. **No implicit IO.** In the default mode, lazy loading and other expired-attribute access must be avoided with `AsyncSession` ✅[^sa-asyncio]. Reading a relationship on a freshly loaded object without eager loading would lazy load, which usually emits IO and fails under asyncio ✅[^sa-asyncio]. The page's ways around it: `selectinload()`, which it calls the most useful eager loading strategy; the `AsyncAttrs` mixin, whose `awaitable_attrs` returns any attribute as an awaitable (`await a1.awaitable_attrs.bs`); and relationships declared `lazy="raise"`, which never emit SQL by default ✅[^sa-asyncio].
8. **`expire_on_commit`.** A commit normally expires all attributes; with `expire_on_commit=False` an attribute stays readable after `await session.commit()` ✅[^sa-asyncio]. `async_sessionmaker` defaults to `expire_on_commit=True` (and `autoflush=True`), while the asyncio page says `expire_on_commit` should normally be `False` and `refresh()` preferred over `expire()` ✅[^sa-asyncio].
9. **One `AsyncSession` per task.** A session is unsynchronized, mutable and stateful, so one `AsyncSession` must not be used in several asyncio tasks at once; the concurrency model is `Session` per thread, `AsyncSession` per task ✅[^sa-session]. Concurrent tasks, for example under `asyncio.gather()`, each need their own `AsyncSession` ✅[^sa-asyncio].
10. **Synchronous code.** `AsyncSession.run_sync()` runs a plain function inside a greenlet, so its synchronous calls become awaits at the driver; the callable runs inline in the event loop and blocks on traditional IO ✅[^sa-asyncio].
11. **Disposal.** An `AsyncEngine` used in a scope that goes away should be disposed with `await engine.dispose()`; skipping it may print warnings such as `RuntimeError: Event loop is closed` during garbage collection ✅[^sa-asyncio].

## Worked example
The artifact above, with a table `item`, ran in the lab with SQLAlchemy 2.1.10 and aiosqlite, through `httpx.AsyncClient` with `ASGITransport` ✅[^lab]:

| Request or step | Handler does | Observed |
|---|---|---|
| `POST /ok` | `s.add(Item(name="kept"))`, `await s.commit()` | 200; after the response the session was no longer in a transaction ✅[^lab] |
| `POST /fail` | `s.add(Item(name="lost"))`, `await s.flush()`, `raise RuntimeError` | 500; the session was no longer in a transaction ✅[^lab] |
| Read the table afterwards | `select(Item.name)` | `['kept']`: the flushed row was rolled back ✅[^lab] |
| Same model, `async_sessionmaker(engine, expire_on_commit=True)` | `await s.commit()`, then read `it.name` | `StatementError` wrapping `MissingGreenlet: greenlet_spawn has not been called; can't call await_() here. Was IO attempted in an unexpected place?` ✅[^lab] |

The dependency contains no explicit rollback or commit; the uncommitted, flushed row still did not survive ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `pip install sqlalchemy` only, then an async engine | In the lab greenlet was not installed and the import failed with `ImportError: The SQLAlchemy asyncio module requires that the Python 'greenlet' library is installed.`, pointing at the `sqlalchemy[asyncio]` target ✅[^lab] | 2.1 no longer installs greenlet by default ✅[^sa-asyncio] |
| `MissingGreenlet` | A call to the async driver started outside SQLAlchemy's greenlet context ✅[^sa-errors] | IO was attempted where `await` is not possible; with the ORM it is nearly always lazy loading ✅[^sa-errors] |
| One `AsyncSession` shared by tasks under `asyncio.gather()` | `IllegalStateChangeError` or a related concurrency error ✅[^sa-errors] | Since 2.0 the session detects concurrent calls; without that the objects would reach an invalid state, with hard-to-debug errors down to the driver ✅[^sa-errors] |
| A detached object asked to lazy load | "Parent instance is not bound to a Session" error, most often because the session was closed ✅[^sa-errors] | Detached objects most often reload because the last `commit()` expired them; the page says `expire_on_commit` should be `False` for them ✅[^sa-errors] |
| A new object whose collection was not given a default | After a flush the collection is unloaded and raises on access ✅[^sa-asyncio] | Assigning an empty collection, such as `A(bs=[], data="a2")`, keeps it readable ✅[^sa-asyncio] |
| Pool timeout under load | An app with a thread pool of 30 threads, one connection each, gets the pool timeout error unless the pool allows at least 30 checked-out connections ✅[^sa-errors] | Raise the pool limits or lower the thread count ✅[^sa-errors]; unclosed sessions exhaust it too ✅[^sa-errors] |
| `with AsyncSession(engine)` instead of `async with` | The SQLAlchemy page's `run_sync` reference example writes `with AsyncSession(async_engine) as async_session:` ✅[^sa-asyncio]; in the lab, SQLAlchemy 2.1.10 raised `TypeError: … does not support the context manager protocol … but it supports the asynchronous context manager protocol` ✅[^lab] | Use `async with`, the form the page's narrative explains as closing the session ✅[^sa-asyncio] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Synchronous `Session` in a `yield` dependency (the SQLModel tutorial) | The pattern FastAPI documents ✅[^fa-sql] | SQLite needs `check_same_thread=False`, because one request may use several threads ✅[^fa-sql] |
| `AsyncSession` from `async_sessionmaker(..., expire_on_commit=False)` | Attributes stay readable after commit ✅[^sa-asyncio] | No implicit IO: relationships must be eager loaded, awaited through `awaitable_attrs`, or declared `lazy="raise"` ✅[^sa-asyncio]; needs the `sqlalchemy[asyncio]` extra ✅[^sa-asyncio] |
| `async_sessionmaker` with its default `expire_on_commit=True` | A commit expires all attributes ✅[^sa-asyncio], so later reads load current values | Under asyncio the reload is implicit IO; in the lab the read raised `MissingGreenlet` ✅[^lab] |

## Takeaways
- Create the engine once per app; open one session per request in a `yield` dependency. [rule-candidate]
- Build async session factories with `expire_on_commit=False`. [rule-candidate]
- Never share an `AsyncSession` between concurrent tasks; give each task its own. [rule-candidate]
- Load relationships explicitly (`selectinload()`, `awaitable_attrs`) or declare them `lazy="raise"`.
- Install `sqlalchemy[asyncio]`, not plain `sqlalchemy`, and `await engine.dispose()` an engine whose scope ends.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [SQL (Relational) Databases](https://fastapi.tiangolo.com/tutorial/sql-databases/) — FastAPI, living. Rank 1. Backs: one engine, `check_same_thread`, the `yield` session dependency and `SessionDep`, the create endpoint, lifespan table creation, migrations. [^fa-sql]
- [Asynchronous I/O (asyncio)](https://docs.sqlalchemy.org/en/21/orm/extensions/asyncio.html) — SQLAlchemy, living (2.1 docs). Rank 1. Backs: `AsyncEngine`, `AsyncSession`, `async_sessionmaker` and its defaults, the greenlet extra, closing, implicit IO and its remedies, `expire_on_commit`, `run_sync`, `dispose()`, the `run_sync` example's plain `with`. [^sa-asyncio]
- [Session Basics](https://docs.sqlalchemy.org/en/21/orm/session_basics.html) — SQLAlchemy, living (2.1 docs). Rank 1. Backs: `begin()` framing, `AsyncSession` per task. [^sa-session]
- [Error Messages](https://docs.sqlalchemy.org/en/21/errors.html) — SQLAlchemy, living (2.1 docs). Rank 1. Backs: `MissingGreenlet`, `IllegalStateChangeError`, detached instances, pool exhaustion, closing sessions, rollback expiry. [^sa-errors]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, SQLAlchemy 2.1.10, aiosqlite 0.22.1, greenlet 3.5.6, in Docker on Windows 11); probe `p18`. [^lab]
- `fastapi/applications/applications-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/applications/applications-deep-dive.md` — the full investigation.
- `fastapi/dependencies/yield-dependencies-and-scopes.md` — when the session's exit code runs, per `scope`.
- `fastapi/applications/testing.md` — overriding `get_session` with a test database.
- `fastapi/async-and-lifecycle/async-def-vs-def.md` — why a sync dependency runs in a worker thread.
- `postgresql/transactions-and-isolation-deep-dive.md` — isolation levels behind a session's transaction.
- `postgresql/transactions-and-locks.md` — locks and transaction rules.
- `python/concurrency/` — `asyncio` tasks and threads.
