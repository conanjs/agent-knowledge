import warnings
@warnings.deprecated("old_total() is deprecated; use total()")
def old_total(xs): return sum(xs)
def older_total(xs):
    warnings.warn("older_total() is deprecated", DeprecationWarning, stacklevel=2)
    return sum(xs)
