// A plain function called twice, the way React calls a component once per render.
function Component() {
  const handleClick = () => {};
  const options = { page: 1 };
  return { handleClick, options };
}
const r1 = Component();
const r2 = Component();
console.log(
  `sameFn=${Object.is(r1.handleClick, r2.handleClick)} ` +
  `sameObj=${Object.is(r1.options, r2.options)} ` +
  `nanEqual=${Object.is(NaN, NaN)}`
);
