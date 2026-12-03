/* T-159: the two str.count loops of CPython 3.15.2 Objects/stringlib/fastsearch.h, copied verbatim for one-byte
   strings (STRINGLIB(x) = ucs1lib_x, STRINGLIB_CHAR = Py_UCS1), compiled on their own to see whether the compiler
   vectorizes them. Not a timing. */
#include <stddef.h>
typedef unsigned char Py_UCS1;
typedef ptrdiff_t Py_ssize_t;

Py_ssize_t
ucs1lib_count_char(const Py_UCS1 *s, Py_ssize_t n,
                   const Py_UCS1 p0, Py_ssize_t maxcount)
{
    Py_ssize_t i, count = 0;
    for (i = 0; i < n; i++) {
        if (s[i] == p0) {
            count++;
            if (count == maxcount) {
                return maxcount;
            }
        }
    }
    return count;
}

Py_ssize_t
ucs1lib_count_char_no_maxcount(const Py_UCS1 *s, Py_ssize_t n,
                               const Py_UCS1 p0)
/* A specialized function of count_char that does not cut off at a maximum.
   As a result, the compiler is able to vectorize the loop. */
{
    Py_ssize_t count = 0;
    for (Py_ssize_t i = 0; i < n; i++) {
        if (s[i] == p0) {
            count++;
        }
    }
    return count;
}
