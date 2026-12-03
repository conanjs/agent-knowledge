// Logs clonefile, fcopyfile, copyfile and kevent64 calls made by the process, through dyld interposing.
#include <stdio.h>
#include <stdint.h>
#include <sys/clonefile.h>
#include <copyfile.h>
#include <sys/event.h>
#include <sys/time.h>
#include <time.h>
#include <stdlib.h>
#include <errno.h>
#include <string.h>
#define INTERPOSE(rep, orig) __attribute__((used)) static struct { const void *r; const void *o; } _i_##orig \
  __attribute__((section("__DATA,__interpose"))) = { (const void *)(unsigned long)&rep, (const void *)(unsigned long)&orig };
static double ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
int my_clonefile(const char *s, const char *d, uint32_t f) {
  int r = clonefile(s, d, f); int e = errno; fprintf(stderr, "[trace] clonefile(\"%s\", \"%s\", 0x%x) = %d errno=%d (%s)\n", s, d, f, r, r ? e : 0, r ? strerror(e) : "-"); errno = e; return r; }
INTERPOSE(my_clonefile, clonefile)
int my_fcopyfile(int from, int to, copyfile_state_t st, copyfile_flags_t f) {
  int r = fcopyfile(from, to, st, f); fprintf(stderr, "[trace] fcopyfile(%d, %d, flags=0x%x) = %d\n", from, to, f, r); return r; }
INTERPOSE(my_fcopyfile, fcopyfile)
int my_copyfile(const char *s, const char *d, copyfile_state_t st, copyfile_flags_t f) {
  int r = copyfile(s, d, st, f); fprintf(stderr, "[trace] copyfile(\"%s\", \"%s\", flags=0x%x) = %d\n", s, d, f, r); return r; }
INTERPOSE(my_copyfile, copyfile)
int my_kevent64(int kq, const struct kevent64_s *ch, int nch, struct kevent64_s *ev, int nev, unsigned int fl, const struct timespec *to) {
  double t0 = ms(); int r = kevent64(kq, ch, nch, ev, nev, fl, to);
  if (getenv("TRACE_KEVENT")) {
    if (to) fprintf(stderr, "[trace] kevent64(kq=%d, changes=%d, timeout=%ld.%09lds) = %d after %.1f ms\n", kq, nch, (long)to->tv_sec, to->tv_nsec, r, ms() - t0);
    else fprintf(stderr, "[trace] kevent64(kq=%d, changes=%d, timeout=NULL) = %d after %.1f ms\n", kq, nch, r, ms() - t0);
  }
  return r; }
INTERPOSE(my_kevent64, kevent64)
