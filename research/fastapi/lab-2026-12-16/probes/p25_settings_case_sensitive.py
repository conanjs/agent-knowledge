# T-217: pydantic-settings case_sensitive with environment variables. Run on Linux (lab image) and on Windows (host venv).
import os, sys, platform
import pydantic_settings
from pydantic_settings import BaseSettings, SettingsConfigDict
print(platform.system(), platform.python_version(), "pydantic-settings", pydantic_settings.__version__)
os.environ.pop("APP_NAME", None); os.environ.pop("app_name", None)
os.environ["APP_NAME"] = "from-upper"
class Insensitive(BaseSettings):
    app_name: str = "default"
class Sensitive(BaseSettings):
    model_config = SettingsConfigDict(case_sensitive=True)
    app_name: str = "default"
print("env keys containing app_name:", [k for k in os.environ if k.lower() == "app_name"])
print("case_sensitive=False ->", Insensitive().app_name)
print("case_sensitive=True  ->", Sensitive().app_name)
