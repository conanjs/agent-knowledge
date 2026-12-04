#!/bin/sh
# Line-by-line comparison of the Windows container probe outputs with the native Windows run and the
# Linux container run (research/dotnet/httpclient-dns-lab/out). Before diffing, each line is normalised:
# addresses become web1/web2/dnsd, client ports, DNS IDs, query numbers and source ports become *, and
# CR line ends are dropped. What is left are differences in outcomes and counts.
# With STRICT=0 the AAAA, answered and pending counts, the number of released queries and the AAAA lines of
# the DNS logs are dropped too, so that only the A counts and the outcomes are compared.
# Usage: sh compare.sh; STRICT=0 STRICT_SUFFIX=-a-and-outcomes sh compare.sh  (from the wincontainer folder)
set -u
LAB=/d/Company/ak-wt/t183/research/dotnet/httpclient-dns-lab/out
OUT=out
norm() {
    tr -d '\r' < "$1" | sed -E \
        -e 's/(10|127)\.203\.21\.11/web1-ip/g' -e 's/(10|127)\.203\.21\.12/web2-ip/g' -e 's/(10|127)\.203\.21\.53/dnsd-ip/g' \
        -e 's/clientPort=[0-9]+/clientPort=*/g' -e 's/id=[0-9a-f]{4}/id=*/g' -e 's/^#[0-9]+ /#* /' \
        -e 's/from [0-9.]+:[0-9]+/from *:*/g' \
        -e 's/^runtime: .*/runtime: */' -e 's/^resolver: .*/resolver: */' -e 's/^resolv.conf: .*/resolver: */' |
    if [ "${STRICT:-1}" = 0 ]; then sed -E -e 's/ AAAA=[0-9]+//' -e 's/ answered=[0-9]+//' -e 's/ pending=[0-9]+//' -e 's/released [0-9]+/released */' -e '/ (recv|held|answer) [a-z.]+ AAAA/d'; else cat; fi
}
cmp_pair() { # label fileA fileB
    echo "##### $1"
    echo "# --- $2"
    echo "# +++ $3"
    norm "$2" > /tmp/cmp-a.txt; norm "$3" > /tmp/cmp-b.txt
    diff /tmp/cmp-a.txt /tmp/cmp-b.txt && echo "(no difference after normalising)"
    echo
}
{
    echo "# $(date -Iseconds) compare.sh: normalised diffs (see the header of compare.sh)"
    for i in 1 2; do
        cmp_pair "default scenarios pass $i: native Windows (---) vs Windows container (+++)" "$LAB/dnsprobe-windows-pass$i.txt" "$OUT/dnsprobe-wincontainer-pass$i.txt"
    done
    cmp_pair "default scenarios: Windows container pass 1 (---) vs pass 2 (+++)" "$OUT/dnsprobe-wincontainer-pass1.txt" "$OUT/dnsprobe-wincontainer-pass2.txt"
    cmp_pair "default scenarios: Linux container out/dnsprobe.txt (---) vs Windows container pass 1 (+++)" "$LAB/dnsprobe.txt" "$OUT/dnsprobe-wincontainer-pass1.txt"
    for i in 1 2; do
        cmp_pair "pending-infinite pass $i: native Windows (---) vs Windows container (+++)" "$LAB/dnsprobe-windows-pending-infinite-pass$i.txt" "$OUT/dnsprobe-wincontainer-pending-infinite-pass$i.txt"
    done
    cmp_pair "pending-infinite: Linux container (---) vs Windows container pass 1 (+++)" "$LAB/dnsprobe-pending-infinite.txt" "$OUT/dnsprobe-wincontainer-pending-infinite-pass1.txt"
    for i in 1 2; do
        cmp_pair "dns-direct pass $i: native Windows (---) vs Windows container (+++)" "$LAB/dnsprobe-windows-dns-direct-pass$i.txt" "$OUT/dnsprobe-wincontainer-dns-direct-pass$i.txt"
    done
    cmp_pair "dns-direct pass 1: Linux container (---) vs Windows container (+++)" "$LAB/dnsprobe-linux-dns-direct-pass1.txt" "$OUT/dnsprobe-wincontainer-dns-direct-pass1.txt"
    cmp_pair "pending-infinite: Windows container pass 1 (---) vs pass 2 (+++)" "$OUT/dnsprobe-wincontainer-pending-infinite-pass1.txt" "$OUT/dnsprobe-wincontainer-pending-infinite-pass2.txt"
    cmp_pair "dns-direct: Windows container pass 1 (---) vs pass 2 (+++)" "$OUT/dnsprobe-wincontainer-dns-direct-pass1.txt" "$OUT/dnsprobe-wincontainer-dns-direct-pass2.txt"
} > compare-wincontainer${STRICT_SUFFIX:-}.txt 2>&1
echo "wrote compare-wincontainer${STRICT_SUFFIX:-}.txt ($(wc -l < compare-wincontainer${STRICT_SUFFIX:-}.txt) lines)"
