#!/bin/sh
# 1-minute smoke: section A only, hard timeout 60 s
timeout 60 python3 ./futex_lab.py a
echo "exit=$?"
