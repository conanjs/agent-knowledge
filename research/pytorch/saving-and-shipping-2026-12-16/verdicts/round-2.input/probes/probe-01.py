import pickle
import sys

class Payload:
    def __reduce__(self):
        # pickle stores "call print with this argument" instead of the object
        return (print, ("payload ran inside pickle.loads",))

print(sys.version.split()[0])  # the Python version this ran on
data = pickle.dumps(Payload())
pickle.loads(data)  # calls print while unpickling
