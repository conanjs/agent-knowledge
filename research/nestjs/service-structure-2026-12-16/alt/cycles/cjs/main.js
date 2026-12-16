const { A } = require('./a');
const { B } = require('./b');
console.log('A.peer =', A.peer && A.peer.name, '| B.peer =', B.peer && B.peer.name);
