import cart.total as t

def summary(orders):
    return [t.total(o.items) for o in orders]
