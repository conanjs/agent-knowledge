# The official Node.js image plus two tools:
#   strace: prints the system calls a process makes
#   gdb:    a debugger; used here only to print the native call stack at chosen moments
FROM node:24.22.1
RUN apt-get update && apt-get install -y --no-install-recommends strace gdb && rm -rf /var/lib/apt/lists/*
