// Which strings are two-byte? Prints the internal type of each; run through: grep -E '^##| - type:'
const n = Number(process.argv[2] ?? 7);              // a runtime value, so nothing is folded at parse time
const show = (label, s) => { console.log('##', label); %DebugPrint(s); };
show('"\\u00ff" + n (ÿ, code 255)', 'ÿ' + n);
show('"\\u0100" + n (Ā, code 256)', 'Ā' + n);
show('String.fromCharCode(255) + n', String.fromCharCode(255) + n);
show('String.fromCharCode(256) + n', String.fromCharCode(256) + n);
show('"€" + n (U+20AC)', '€' + n);
show('"😀" + n (U+1F600)', '😀' + n);
const wide = 'a'.repeat(200) + '—' + n;
show('200 x "a" + "—" + n', wide);
show('wide.slice(0, 100): only ASCII characters', wide.slice(0, 100));
show('same slice copied with split("").join("")', wide.slice(0, 100).split('').join(''));
show('"ÿ" x 20 .toUpperCase() + n (becomes Ÿ, U+0178)', 'ÿ'.repeat(20).toUpperCase() + n);
