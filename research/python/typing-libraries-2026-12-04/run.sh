#!/bin/sh
# Runs inside container c4-typing (python:3.15, network disconnected after
# mypy and pyright were installed into /tmp/venv). Works on a copy of /lab.
set -u
V=/tmp/venv/bin
W=/tmp/work; rm -rf $W; cp -r /lab $W; cd $W
python -VV
$V/mypy --version
$V/pyright --version
mkdir -p dist
echo "== T01 build wheels with mkwheel.py"
for p in typedlib nomarker plainlib plainlib-stubs; do python mkwheel.py src/$p $p 1.0 dist; done
echo "== T02 install typedlib, nomarker, plainlib (no stubs yet)"
$V/pip uninstall -y -q plainlib-stubs typedlib nomarker plainlib 2>/dev/null
$V/pip install --no-index --no-deps -q --disable-pip-version-check dist/typedlib-1.0-py3-none-any.whl dist/nomarker-1.0-py3-none-any.whl dist/plainlib-1.0-py3-none-any.whl
ls /tmp/venv/lib/python3.15/site-packages/typedlib /tmp/venv/lib/python3.15/site-packages/nomarker
cd consumer
echo "== T03 mypy consumer.py, no stubs"
$V/mypy --no-incremental consumer.py; echo "rc=$?"
echo "== T04 pyright consumer.py, no stubs"
$V/pyright --pythonpath $V/python consumer.py; echo "rc=$?"
echo "== T05 install plainlib-stubs"
$V/pip install --no-index --no-deps -q --disable-pip-version-check ../dist/plainlib_stubs-1.0-py3-none-any.whl
ls /tmp/venv/lib/python3.15/site-packages/plainlib-stubs
echo "== T06 mypy consumer.py, with plainlib-stubs"
$V/mypy --no-incremental consumer.py; echo "rc=$?"
echo "== T07 pyright consumer.py, with plainlib-stubs"
$V/pyright --pythonpath $V/python consumer.py; echo "rc=$?"
echo "== T08 stubtest plainlib"
$V/python -m mypy.stubtest plainlib; echo "rc=$?"
echo "== T09 pyright --verifytypes typedlib"
PATH=$V:$PATH pyright --verifytypes typedlib; echo "rc=$?"
echo "== T10 pyright --verifytypes nomarker"
PATH=$V:$PATH pyright --verifytypes nomarker; echo "rc=$?"
echo "== T11 mypy --warn-unused-ignores typing_tests"
$V/mypy --no-incremental --warn-unused-ignores typing_tests; echo "rc=$?"
echo "== T12 pyright typing_tests (reportUnnecessaryTypeIgnoreComment on)"
printf '{"reportUnnecessaryTypeIgnoreComment": "error"}\n' > pyrightconfig.json
$V/pyright --pythonpath $V/python typing_tests; echo "rc=$?"
rm pyrightconfig.json
echo "== T13 runtime view of the overloads"
$V/python -c "
import typing, typedlib
print('parse(\"7\") ->', repr(typedlib.parse('7')), '| parse(b\"x\") ->', repr(typedlib.parse(b'x')))
print('get_overloads ->', len(typing.get_overloads(typedlib.parse)))
@typing.overload
def lonely(x: int) -> int: ...
try:
    lonely(1)
except NotImplementedError as e:
    print('calling a function that has only @overload definitions ->', type(e).__name__, e)
"
echo "== END"
