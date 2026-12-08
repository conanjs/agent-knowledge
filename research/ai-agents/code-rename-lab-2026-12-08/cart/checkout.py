from cart.total import total

def checkout(order):
    order.total = total(order.items)
    print("total:", order.total)
    return order
