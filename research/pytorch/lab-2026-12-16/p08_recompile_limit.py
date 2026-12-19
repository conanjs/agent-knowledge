"""Which name does the recompile limit have in this build?"""
import torch, torch._dynamo.config as c
print("torch", torch.__version__)
for name in ("recompile_limit", "cache_size_limit", "accumulated_recompile_limit", "accumulated_cache_size_limit"):
    try:
        print(name, "=", getattr(c, name))
    except AttributeError as e:
        print(name, "-> AttributeError:", str(e)[:120])
