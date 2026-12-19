def total(items):
    # total of all line prices, before tax
    return sum(i.price * i.qty for i in items)
