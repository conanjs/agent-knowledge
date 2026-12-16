const { B } = require('./b');
class A {
  static peer = B;
}
module.exports = { A };
