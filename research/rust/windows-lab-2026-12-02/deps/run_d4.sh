set -u
# D4 again (T-102): cargo deny init, then the advisories and licenses checks, then all checks, in vuln/.
export PATH=/opt/tools/bin:$PATH
cd /lab/vuln
cargo deny --version
rm -f deny.toml Cargo.lock; cargo generate-lockfile -q; grep -A1 'name = "smallvec"' Cargo.lock | paste - -
echo "=== cargo deny init"; cargo deny init > /tmp/o.txt 2>&1; echo "exit=$?"; cat /tmp/o.txt | head -5
echo "--- [licenses] in the generated deny.toml (comments and blank lines dropped)"; sed -n '/^\[licenses\]/,/^\[bans\]/p' deny.toml | grep -vE '^\s*#|^\s*$' | head -20
for c in advisories licenses; do echo "=== cargo deny check $c"; cargo deny check $c > /tmp/o.txt 2>&1; echo "exit=$?"; grep -vE "^\s*$" /tmp/o.txt | head -60; done
echo "=== cargo deny check (all four)"; cargo deny check > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)\[|FAILED|ok$" /tmp/o.txt | sort | uniq -c