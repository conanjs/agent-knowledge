/* fd-lab.c: the Unix side of the comparison in the Windows handles deep dive.
 * File descriptors, open file descriptions and files, with the same questions HandleLab.cs asks on Windows.
 *   cc -o fd-lab fd-lab.c && ./fd-lab
 * Each test prints what it did and what came back. Nothing is asserted: the output is the result. */
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

static const char *path = "/tmp/fd-lab-file.txt";

static void fill(void) {
  int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0644);
  write(fd, "ABCDEFGHIJKLMNOPQRSTUVWXYZ", 26);
  close(fd);
}

static long pos(int fd) { return (long) lseek(fd, 0, SEEK_CUR); }

static void readn(int fd, int n, char *out) {
  ssize_t r = read(fd, out, n);
  out[r < 0 ? 0 : r] = 0;
}

int main(void) {
  char buf[64];
  setvbuf(stdout, NULL, _IONBF, 0);

  printf("=== U1 descriptor numbers, and that a closed number is given out again\n");
  fill();
  int a = open(path, O_RDONLY), b = open(path, O_RDONLY), c = open(path, O_RDONLY);
  printf("three opens gave the descriptors %d, %d, %d\n", a, b, c);
  close(b);
  int d = open(path, O_RDONLY);
  printf("closed %d; the next open gave %d\n", b, d);
  close(a); close(c); close(d);

  printf("\n=== U2 a duplicated descriptor shares the file offset; a second open does not\n");
  int fd1 = open(path, O_RDONLY);
  readn(fd1, 5, buf);
  printf("fd1 = open: %d; read 5 bytes: \"%s\"; offset of fd1 is now %ld\n", fd1, buf, pos(fd1));
  int dupfd = dup(fd1);
  printf("dupfd = dup(fd1): %d; its offset is %ld\n", dupfd, pos(dupfd));
  readn(dupfd, 3, buf);
  printf("read 3 bytes through dupfd: \"%s\"; offset of fd1 is now %ld\n", buf, pos(fd1));
  int fd2 = open(path, O_RDONLY);
  printf("fd2 = open again: %d; its offset is %ld\n", fd2, pos(fd2));
  struct stat s1, s2;
  fstat(fd1, &s1); fstat(fd2, &s2);
  printf("file identity from fd1: device %ld, inode %ld; from fd2: device %ld, inode %ld\n",
         (long) s1.st_dev, (long) s1.st_ino, (long) s2.st_dev, (long) s2.st_ino);
  close(fd1);
  readn(dupfd, 4, buf);
  printf("closed fd1; reading 4 more bytes through dupfd: \"%s\"\n", buf);
  close(dupfd); close(fd2);

  printf("\n=== U3 a child made by fork shares the offset with its parent\n");
  int pf = open(path, O_RDONLY);
  printf("parent: offset before fork %ld\n", pos(pf));
  pid_t child = fork();
  if (child == 0) {
    char cb[8];
    readn(pf, 4, cb);
    printf("child: descriptor %d is valid here; read \"%s\"\n", pf, cb);
    _exit(0);
  }
  waitpid(child, NULL, 0);
  printf("parent: offset after the child's read %ld\n", pos(pf));

  printf("\n=== U4 is a new descriptor passed on to a program started with exec\n");
  printf("FD_CLOEXEC flag of a descriptor from open(): %d (0 = kept across exec, 1 = closed at exec)\n",
         fcntl(pf, F_GETFD) & FD_CLOEXEC);
  int ce = open(path, O_RDONLY | O_CLOEXEC);
  printf("FD_CLOEXEC flag of a descriptor from open() with O_CLOEXEC: %d\n", fcntl(ce, F_GETFD) & FD_CLOEXEC);
  close(ce); close(pf);

  printf("\n=== U5 no sharing modes: opens for reading and writing at the same time\n");
  int w1 = open(path, O_RDWR), w2 = open(path, O_WRONLY), r1 = open(path, O_RDONLY);
  printf("open(O_RDWR) = %d, then open(O_WRONLY) = %d, then open(O_RDONLY) = %d (all at least 0: all succeeded)\n", w1, w2, r1);
  close(w1); close(w2);

  printf("\n=== U6 removing a file that is open\n");
  int rc = unlink(path);
  printf("unlink while a descriptor is open returned %d\n", rc);
  struct stat st;
  int sr = stat(path, &st);
  printf("stat(path) now: %d, errno %d (%s)\n", sr, sr ? errno : 0, sr ? strerror(errno) : "ok");
  int again = open(path, O_RDONLY);
  printf("open(path) again: %d, errno %d (%s)\n", again, again < 0 ? errno : 0, again < 0 ? strerror(errno) : "ok");
  readn(r1, 10, buf);
  fstat(r1, &st);
  printf("reading through the descriptor that was open before: \"%s\"; its link count is now %ld\n", buf, (long) st.st_nlink);
  close(r1);
  printf("\ndone\n");
  return 0;
}
