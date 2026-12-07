#!/usr/bin/env bash
# Builds a throwaway git repo, stages before.ts then after.ts, and runs the check on each staged diff.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
cd "$work" && git init -q && git config user.email lab@example.invalid && git config user.name lab
mkdir -p docs src/billing && cp "$here/glossary.md" docs/glossary.md && git add docs && git commit -qm glossary
cp "$here/before.ts" src/billing/bill-validator.ts && git add src
echo "== before (staged diff adds bill-validator.ts)"; "$here/check-avoid-terms.sh" docs/glossary.md --cached; echo "exit $?"
git commit -qm before && git rm -q src/billing/bill-validator.ts && mkdir -p src/billing && cp "$here/after.ts" src/billing/invoice-approver.ts && git add src
echo "== after (staged diff renames to invoice-approver.ts)"; "$here/check-avoid-terms.sh" docs/glossary.md --cached; echo "exit $?"
rm -rf "$work"
