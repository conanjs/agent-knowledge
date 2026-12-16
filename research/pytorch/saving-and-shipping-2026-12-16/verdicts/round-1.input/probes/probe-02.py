import io
import pickle

class Payload:
    def __reduce__(self):
        return (print, ("payload ran inside pickle.loads",))

data = pickle.dumps(Payload())

class NoGlobals(pickle.Unpickler):
    def find_class(self, module, name):
        raise pickle.UnpicklingError(f"refused global {module}.{name}")

try:
    NoGlobals(io.BytesIO(data)).load()
except pickle.UnpicklingError as e:
    print(e)
