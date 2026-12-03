import nomarker
import plainlib
from typedlib import Point, parse, untyped_helper

reveal_type(parse("1"))
reveal_type(parse(b"1"))
reveal_type(untyped_helper(3))
reveal_type(Point(1, 2).label)
reveal_type(nomarker.parse("1"))
reveal_type(plainlib.area(2, 3))
parse(3.0)                 # no overload accepts float
plainlib.area("a", 3)      # an error only if plainlib's types are known
