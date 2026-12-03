"""No annotations and no py.typed: types come from plainlib-stubs."""


def area(width, height):
    return width * height


def scale(values, factor=2):
    return [v * factor for v in values]
