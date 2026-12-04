var assert = require('assert');
exports.addsTwoNumbers = function () { assert.strictEqual(2 + 3, 5); };
exports.reportsNodeVersion = function () { console.log('node ' + process.version + ' ' + process.arch); };
exports.failsOnPurpose = function () { assert.strictEqual(2 + 2, 5); };
