function kind(a) { if (%HasDictionaryElements(a)) return 'DICT'; const h = %HasHoleyElements(a) ? 'HOLEY' : 'PACKED'; if (%HasSmiElements(a)) return h+'_SMI'; if (%HasDoubleElements(a)) return h+'_DOUBLE'; return h+'_OBJ'; }
const t=(l,a)=>console.log(l.padEnd(52), kind(a));
for (const n of [0,1,2,16,17,100,1025,5000000,10000000]) { const a=new Array(n); const b=kind(a); a.fill(0); console.log(`new Array(${n}).fill(0)`.padEnd(30), b,'->',kind(a)); }
t('new Array(5).fill(1.5)', new Array(5).fill(1.5));
t("new Array(5).fill('x')", new Array(5).fill('x'));
t('new Array(5).fill({})', new Array(5).fill({}));
t('new Array(5).fill(undefined)', new Array(5).fill(undefined));
t('new Array(5).fill(0, 0)', new Array(5).fill(0,0));
t('new Array(5).fill(0, 0, 5)', new Array(5).fill(0,0,5));
t('new Array(5).fill(0, 1)', new Array(5).fill(0,1));
t('new Array(5).fill(0, -5)', new Array(5).fill(0,-5));
t('new Array(5).fill(0, 0, 100) (end clamped)', new Array(5).fill(0,0,100));
{const a=[]; a.length=5; a.fill(0); t('[] length=5 fill(0)', a);}
{const a=[1,2,3]; a[10]=1; a.fill(0); t('[1,2,3], a[10]=1, fill(0)', a);}
{const a=[1.5,,3.5]; a.fill(0.1); t('holey double literal fill', a);}
{const a=['a',,'c']; a.fill('z'); t('holey object literal fill', a);}
{const a=new Array(5); a.fill(0,0,4); t('fill all but last', a);}
{const a=new Array(5); a.fill(0,1); t('fill all but first', a);}
{const a=new Array(2000); a.fill(0,0,1999); t('2000, fill all but last', a);}
{const a=new Array(5); a.fill(0); a.length=10; t('after fill, length=10', a);}
{const a=new Array(5); a.fill(0); a.push(1); t('after fill, push', a);}
{const a=new Array(5); a[10]=1; a.fill(0); t('new Array(5), a[10]=1 (len 11), fill', a);}
