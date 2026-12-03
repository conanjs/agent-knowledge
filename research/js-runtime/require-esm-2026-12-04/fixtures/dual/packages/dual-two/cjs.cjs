class Thing {}
const state = { loads: 0, flavour: 'cjs' };
state.loads++;
module.exports = { Thing, state };
