const { A } = require('./a'); // a.js has not finished: its exports are still an empty object
class B {
  static peer = A;
}
module.exports = { B };
