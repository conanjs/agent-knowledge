// Which keys are stored as elements (array indices) and which as named properties?
// A named property adds a map transition; an element changes the map only if the elements kind changes.
for (const key of ['0', '1', '01', '-1', '1.5', '4294967294', '4294967295']) {
  const o = {}; o[key] = true;
  console.log(`o[${JSON.stringify(key)}] = true`.padEnd(26), 'map changed:', String(!%HaveSameMap(o, {})).padEnd(6), '| dictionary elements:', %HasDictionaryElements(o));
}
console.log('key order of { b: 1, 2: 1, a: 1, 1: 1 }:', Object.keys({ b: 1, 2: 1, a: 1, 1: 1 }).join(', '));
