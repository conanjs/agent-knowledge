/* A plain C shared library (no Python.h) for the ctypes probes. */
#include <errno.h>
#include <stdint.h>
#include <string.h>

double half(double x) { return x / 2; }
int64_t big(void) { return ((int64_t)1 << 40) + 1; }      /* needs restype = c_int64 */
const char *greet(void) { return "hello from C"; }         /* needs restype = c_char_p */

typedef struct { int x; int y; } point;
int manhattan(const point *p) { return (p->x < 0 ? -p->x : p->x) + (p->y < 0 ? -p->y : p->y); }

int fill(char *buf, size_t n) {                           /* writes into a caller buffer */
    strncpy(buf, "filled by C", n - 1); buf[n - 1] = 0; return (int)strlen(buf);
}
int apply(int (*cb)(int), int v) { return cb(v) + 1; }    /* calls back into Python */
int fail_with_errno(void) { errno = ENOENT; return -1; }
