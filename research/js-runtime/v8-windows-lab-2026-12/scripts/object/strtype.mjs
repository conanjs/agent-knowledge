// Prints the string's internal type from %DebugPrint; run through: grep -E '^##|type:'
const show = (label, s) => { console.log('##', label); %DebugPrint(s); };
const n = Number(process.argv[2] ?? 7);            // a runtime value, so nothing is folded at parse time
const twelve = 'abcdefghijk' + String(n);          // 11 + 1 = 12 characters
const thirteen = 'abcdefghijkl' + String(n);       // 12 + 1 = 13 characters
const long = 'x'.repeat(100) + String(n);
show('literal "hello"', 'hello');
show('"caf\\u00e9" (é is U+00E9, fits in one byte)', 'café' + String(n));
show('"\\u2014" em dash (U+2014) in the text', 'a—b' + String(n));
show('12-character concatenation', twelve);
show('13-character concatenation', thirteen);
show('long.slice(1, 13) (12 characters)', long.slice(1, 13));
show('long.slice(1, 14) (13 characters)', long.slice(1, 14));
let s = ''; for (let i = 0; i < 100; i++) s += String(i % 10);
show('s += digit, 100 times', s);
console.log('flat before:', %StringIsFlat(s)); s.charCodeAt(50); console.log('flat after s.charCodeAt(50):', %StringIsFlat(s));
const k = 'key' + String(n);
console.log('computed "key7" internalized:', %IsInternalizedString(k));
const o = {}; o[k] = 1;
show('the same string after o[k] = 1', k);
