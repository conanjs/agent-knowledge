node --allow-natives-syntax --trace-deopt overflow.mjs | grep -oE 'reason: [^)]*\).*JSFunction [A-Za-z0-9]+|^hashGrow.*' | sed -E 's/\): begin.*JSFunction/) in/'
node deopt-cost.mjs
