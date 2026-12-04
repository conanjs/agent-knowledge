function firstSlowFrom(make, add, max=3000) { const o = make(); for (let n = 1; n <= max; n++) { add(o, n-1); if (!%HasFastProperties(o)) return n; } return 'never'; }
const lit = (k) => () => { const o = {}; for (let i = 0; i < k; i++) o['L' + i] = i; return o; }; // literal-like via fresh? (computed)
const litSrc = (k) => new Function(`return {${Array.from({length:k},(_, i)=>`L${i}:${i}`).join(',')}}`);
for (const k of [0, 1, 3, 10, 30, 100, 300]) console.log(`literal with ${k} keys, then computed keys: added until slow =`, firstSlowFrom(k?litSrc(k):()=>({}), (o,i)=>{o['k'+i]=i;}));
class E0 {} ; console.log('instance of empty class, computed keys:', firstSlowFrom(()=>new E0(), (o,i)=>{o['k'+i]=i;}));
console.log('Object.create({}) , computed keys:', firstSlowFrom(()=>Object.create({}), (o,i)=>{o['k'+i]=i;}));
console.log('{} , Symbol-free named via Reflect.set:', firstSlowFrom(()=>({}), (o,i)=>{Reflect.set(o,'k'+i,i);}));
console.log('{} , Object.defineProperty data props:', firstSlowFrom(()=>({}), (o,i)=>{Object.defineProperty(o,'k'+i,{value:i,writable:true,enumerable:true,configurable:true});}));
// named stores, other counts around the limit and in a loop-free function after reuse
const named = (count) => new Function('o', Array.from({ length: count }, (_, i) => `o.k${i} = ${i};`).join('\n'));
for (const c of [1019, 1020, 1021, 1022, 2000]) { const o = {}; named(c)(o); console.log(`named stores ${c}:`, 'fast', %HasFastProperties(o)); }
// named stores on an object that already has 10 props from a literal
{ const o = {a:0,b:0,c:0,d:0,e:0,f:0,g:0,h:0,i:0,j:0}; named(1010)(o); console.log('10-key literal + 1010 named stores (1020 total): fast', %HasFastProperties(o)); named(1011)(o);  }
{ const o = {a:0,b:0,c:0,d:0,e:0,f:0,g:0,h:0,i:0,j:0}; named(1011)(o); console.log('10-key literal + 1011 named stores (1021 total): fast', %HasFastProperties(o)); }
// literals
for (const c of [1019, 1020,1021,1022]) console.log(`literal ${c} keys: fast`, %HasFastProperties(new Function(`return {${Array.from({length:c},(_, i)=>`k${i}:${i}`).join(',')}}`)()));
// JSON.parse variants
const json = (n, mk) => JSON.stringify(Object.fromEntries(Array.from({length:n},(_, i)=>['k'+i, mk(i)])));
for (const n of [126,127,128,129,200]) console.log(`JSON.parse ${n} Smi-valued keys: fast`, %HasFastProperties(JSON.parse(json(n,i=>i))));
console.log('JSON.parse 128 string-valued keys: fast', %HasFastProperties(JSON.parse(json(128,i=>'v'+i))));
console.log('JSON.parse 128 nested {} values: fast', %HasFastProperties(JSON.parse(json(128,i=>({a:i})))));
console.log('JSON.parse 100 keys: fast', %HasFastProperties(JSON.parse(json(100,i=>i))));
const inner = JSON.parse('{"o":'+json(200,i=>i)+'}'); console.log('JSON.parse nested 200-key inner object: outer fast', %HasFastProperties(inner), 'inner fast', %HasFastProperties(inner.o));
console.log('JSON.parse array of 3 x 200-key objects: each fast', JSON.parse('['+[1,2,3].map(()=>json(200,i=>i)).join(',')+']').map(o=>%HasFastProperties(o)).join());
console.log('JSON.parse reviver, 128 keys: fast', %HasFastProperties(JSON.parse(json(128,i=>i),(k,v)=>v)));
