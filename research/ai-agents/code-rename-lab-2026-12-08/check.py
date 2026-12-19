import types
from cart.checkout import checkout
from cart import report
Item = lambda p, q: types.SimpleNamespace(price=p, qty=q)
o = types.SimpleNamespace(items=[Item(2.5, 2), Item(1.0, 3)])
print(checkout(o).total, report.summary([o]))
