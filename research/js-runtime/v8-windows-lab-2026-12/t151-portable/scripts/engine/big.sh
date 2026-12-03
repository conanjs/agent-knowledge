node --allow-natives-syntax big.mjs
node --allow-natives-syntax --print-bytecode big.mjs | grep -o 'Bytecode length: [0-9]*' | awk '$3 > 10000' | sort -u -t: -k2 -n
node --allow-natives-syntax --trace-opt big.mjs | grep -o 'disabled optimization.*' | sed -E 's/(0x[0-9a-f]+|[0-9A-F]{16}) //' | sort | uniq -c
