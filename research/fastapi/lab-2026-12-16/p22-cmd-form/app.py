from contextlib import asynccontextmanager
from fastapi import FastAPI
@asynccontextmanager
async def lifespan(app):
    print("lifespan startup", flush=True); yield; print("lifespan shutdown ran", flush=True)
app = FastAPI(lifespan=lifespan)
@app.get("/")
def root(): return {}
