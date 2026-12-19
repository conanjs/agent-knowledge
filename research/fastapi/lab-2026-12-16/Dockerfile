FROM python:3.15.3-slim
RUN pip install --no-cache-dir \
    fastapi==0.168.1 starlette==1.10.0 pydantic==2.14.4 pydantic-core==2.50.5 \
    uvicorn==0.57.0 httpx==0.29.0 pydantic-settings==2.16.4 \
    sqlalchemy==2.1.10 sqlmodel==0.0.50 aiosqlite python-multipart==0.0.34 \
    pytest anyio pyjwt pwdlib[argon2]
WORKDIR /lab
