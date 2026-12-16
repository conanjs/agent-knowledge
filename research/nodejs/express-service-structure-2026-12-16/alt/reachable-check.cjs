// The "reaches no HTTP library" rule of .dependency-cruiser.cjs, pointed at the api program instead of
// the worker: a control run that shows the rule fires when the entry file does reach express and ws.
const base = require('../.dependency-cruiser.cjs');

module.exports = {
  ...base,
  forbidden: [
    {
      name: 'api-reaches-no-http-library (control: must fail)',
      severity: 'error',
      from: { path: '(^|/)src/programs/api/main\\.ts$' },
      to: { path: 'node_modules/(express|ws)/', reachable: true },
    },
  ],
};
