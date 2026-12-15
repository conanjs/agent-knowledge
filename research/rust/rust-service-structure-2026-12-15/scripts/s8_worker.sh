#!/usr/bin/env bash
# S8: the second binary. What each binary links, then the worker running its three loops.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/../shop"
echo "== direct dependencies of each binary's package (cargo tree -e normal --depth 1)"
echo "---- api"; cargo +stable tree -q -e normal -p api --depth 1 --prefix none | sed 's/ (.*//' | tail -n +2 | tr '\n' ' '; echo
echo "---- worker"; cargo +stable tree -q -e normal -p worker --depth 1 --prefix none | sed 's/ (.*//' | tail -n +2 | tr '\n' ' '; echo
echo "---- is redis below api? cargo tree -e normal -p api -i redis"; cargo +stable tree -q -e normal -p api -i redis 2>&1 | head -2
echo "---- is axum below worker? cargo tree -e normal -p worker -i axum"; cargo +stable tree -q -e normal -p worker -i axum 2>&1 | head -2
echo "---- is orders below worker? cargo tree -e normal -p worker -i orders"; cargo +stable tree -q -e normal -p worker -i orders 2>&1 | head -2
echo
../scripts/probe.sh worker-run
