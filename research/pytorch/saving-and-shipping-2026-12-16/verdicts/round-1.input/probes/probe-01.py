import pickle

class Payload:
    def __reduce__(self):
        # pickle stores "call print with this argument" instead of the object
        return (print, ("payload ran inside pickle.loads",))

data = pickle.dumps(Payload())
pickle.loads(data)  # calls print while unpickling
