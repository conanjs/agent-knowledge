/* kevent-trace.c: prints the kqueue system calls a process makes on macOS, without root and without dtrace.
 *
 * How: macOS loads this library into the process before it starts (environment variable DYLD_INSERT_LIBRARIES),
 * and the table at the end (section __DATA,__interpose) tells the loader to send the program's calls of kevent(),
 * kqueue(), accept() and a few others to the functions here. Each function prints one line to file descriptor 2
 * and then makes the real call. It works for the official Node.js binary because that binary is signed with the
 * entitlement com.apple.security.cs.allow-dyld-environment-variables (codesign -d --entitlements - $(which node)).
 *
 *   cc -dynamiclib -o kevent-trace.dylib kevent-trace.c
 *   DYLD_INSERT_LIBRARIES=$PWD/kevent-trace.dylib node script.cjs 2> trace.txt
 *
 * read(), write() and close() are printed only for sockets, to keep the output short.
 * A line shows: milliseconds since the first traced call, the thread, the call, its result, the time spent in it. */
#include <errno.h>
#include <pthread.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/event.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <sys/types.h>
#include <time.h>
#include <unistd.h>

static double now_ms(void) {
  static double start = -1;
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  double ms = t.tv_sec * 1000.0 + t.tv_nsec / 1e6;
  if (start < 0) start = ms;
  return ms - start;
}

static void out(const char *fmt, ...) {
  char line[2048];
  uint64_t tid = 0;
  pthread_threadid_np(NULL, &tid);
  int n = snprintf(line, sizeof line, "[%9.3f ms] [%s %llu] ", now_ms(), pthread_main_np() ? "main thread" : "thread", (unsigned long long) tid);
  va_list ap;
  va_start(ap, fmt);
  n += vsnprintf(line + n, sizeof line - n, fmt, ap);
  va_end(ap);
  if (n > (int) sizeof line - 2) n = sizeof line - 2;
  line[n++] = '\n';
  int saved = errno;
  write(2, line, n);
  errno = saved;
}

static const char *filter_name(int f) {
  switch (f) {
    case EVFILT_READ: return "EVFILT_READ";
    case EVFILT_WRITE: return "EVFILT_WRITE";
    case EVFILT_VNODE: return "EVFILT_VNODE";
    case EVFILT_PROC: return "EVFILT_PROC";
    case EVFILT_SIGNAL: return "EVFILT_SIGNAL";
    case EVFILT_TIMER: return "EVFILT_TIMER";
    case EVFILT_MACHPORT: return "EVFILT_MACHPORT";
    case EVFILT_USER: return "EVFILT_USER";
    default: return "EVFILT_?";
  }
}

static int describe(char *buf, int size, const struct kevent *ev, int n) {
  int used = snprintf(buf, size, "[");
  for (int i = 0; i < n && used < size - 96; i++) {
    used += snprintf(buf + used, size - used, "%s{ident=%lu %s", i ? ", " : "", (unsigned long) ev[i].ident, filter_name(ev[i].filter));
    if (ev[i].flags & EV_ADD) used += snprintf(buf + used, size - used, " EV_ADD");
    if (ev[i].flags & EV_DELETE) used += snprintf(buf + used, size - used, " EV_DELETE");
    if (ev[i].flags & EV_ONESHOT) used += snprintf(buf + used, size - used, " EV_ONESHOT");
    if (ev[i].flags & EV_CLEAR) used += snprintf(buf + used, size - used, " EV_CLEAR");
    if (ev[i].flags & EV_EOF) used += snprintf(buf + used, size - used, " EV_EOF");
    if (ev[i].flags & EV_ERROR) used += snprintf(buf + used, size - used, " EV_ERROR");
    if (ev[i].fflags) used += snprintf(buf + used, size - used, " fflags=0x%x", ev[i].fflags);
    if (ev[i].data) used += snprintf(buf + used, size - used, " data=%ld", (long) ev[i].data);
    used += snprintf(buf + used, size - used, "}");
  }
  used += snprintf(buf + used, size - used, "]");
  return used;
}

static int is_socket(int fd) {
  struct stat st;
  int saved = errno;
  int yes = fstat(fd, &st) == 0 && S_ISSOCK(st.st_mode);
  errno = saved;
  return yes;
}

static int my_kqueue(void) {
  int r = kqueue();
  out("kqueue() = %d", r);
  return r;
}

static int my_kevent(int kq, const struct kevent *changes, int nchanges, struct kevent *events, int nevents, const struct timespec *timeout) {
  char in[900], result[900], to[48];
  describe(in, sizeof in, changes, nchanges);
  if (timeout == NULL) snprintf(to, sizeof to, "NULL (no limit)");
  else snprintf(to, sizeof to, "%ld ms", (long) (timeout->tv_sec * 1000 + timeout->tv_nsec / 1000000));
  double t0 = now_ms();
  int r = kevent(kq, changes, nchanges, events, nevents, timeout);
  int saved = errno;
  double spent = now_ms() - t0;
  if (r > 0) describe(result, sizeof result, events, r); else result[0] = 0;
  out("kevent(kq=%d, changes=%s, room for %d events, timeout=%s) = %d %s <%.3f s>", kq, in, nevents, to, r, result, spent / 1000.0);
  errno = saved;
  return r;
}

static int my_socket(int domain, int type, int protocol) {
  int r = socket(domain, type, protocol);
  out("socket(domain=%d, type=%d, protocol=%d) = %d", domain, type, protocol, r);
  return r;
}

static int my_listen(int fd, int backlog) {
  int r = listen(fd, backlog);
  out("listen(%d, %d) = %d", fd, backlog, r);
  return r;
}

static int my_accept(int fd, struct sockaddr *addr, socklen_t *len) {
  int r = accept(fd, addr, len);
  int saved = errno;
  if (r < 0) out("accept(%d) = %d, errno %d (%s)", fd, r, saved, strerror(saved)); else out("accept(%d) = %d", fd, r);
  errno = saved;
  return r;
}

static int my_connect(int fd, const struct sockaddr *addr, socklen_t len) {
  int r = connect(fd, addr, len);
  int saved = errno;
  if (r < 0) out("connect(%d) = %d, errno %d (%s)", fd, r, saved, strerror(saved)); else out("connect(%d) = %d", fd, r);
  errno = saved;
  return r;
}

static int my_shutdown(int fd, int how) {
  int r = shutdown(fd, how);
  out("shutdown(%d, %s) = %d", fd, how == SHUT_WR ? "SHUT_WR" : how == SHUT_RD ? "SHUT_RD" : "SHUT_RDWR", r);
  return r;
}

static ssize_t my_read(int fd, void *buf, size_t n) {
  int sock = is_socket(fd);
  ssize_t r = read(fd, buf, n);
  int saved = errno;
  if (sock) { if (r < 0) out("read(%d, room for %zu bytes) = %zd, errno %d (%s)", fd, n, r, saved, strerror(saved)); else out("read(%d, room for %zu bytes) = %zd", fd, n, r); }
  errno = saved;
  return r;
}

static ssize_t my_write(int fd, const void *buf, size_t n) {
  int sock = is_socket(fd);
  ssize_t r = write(fd, buf, n);
  int saved = errno;
  if (sock) { if (r < 0) out("write(%d, %zu bytes) = %zd, errno %d (%s)", fd, n, r, saved, strerror(saved)); else out("write(%d, %zu bytes) = %zd", fd, n, r); }
  errno = saved;
  return r;
}

static int my_close(int fd) {
  int sock = is_socket(fd);
  int r = close(fd);
  if (sock) out("close(%d) = %d", fd, r);
  return r;
}

#define INTERPOSE(replacement, original) \
  __attribute__((used)) static const struct { const void *r; const void *o; } interpose_##original \
  __attribute__((section("__DATA,__interpose"))) = { (const void *) (unsigned long) &replacement, (const void *) (unsigned long) &original };

INTERPOSE(my_kqueue, kqueue)
INTERPOSE(my_kevent, kevent)
INTERPOSE(my_socket, socket)
INTERPOSE(my_listen, listen)
INTERPOSE(my_accept, accept)
INTERPOSE(my_connect, connect)
INTERPOSE(my_shutdown, shutdown)
INTERPOSE(my_read, read)
INTERPOSE(my_write, write)
INTERPOSE(my_close, close)
