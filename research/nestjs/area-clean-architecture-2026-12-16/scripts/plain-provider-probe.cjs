// What Nest does with a class that has no decorator. Plain JavaScript, no compiler involved.
// The packages are resolved from shop/node_modules.
const path = require('node:path');
const from = (name) => require(require.resolve(name, { paths: [path.join(__dirname, '..', 'shop')] }));
from('reflect-metadata');
const { Module } = from('@nestjs/common');
const { NestFactory } = from('@nestjs/core');

class Repository {}
class UseCase {
  constructor(repository) {
    this.repository = repository;
  }
}
const moduleOf = (providers) => {
  class ProbeModule {}
  Module({ providers })(ProbeModule);
  return ProbeModule;
};
const show = async (label, providers) => {
  const app = await NestFactory.createApplicationContext(moduleOf(providers), { logger: false });
  const useCase = app.get(UseCase);
  console.log(`${label}\n    -> started; useCase.repository is ${useCase.repository === undefined ? 'undefined' : `an instance of ${useCase.repository.constructor.name}`}`);
  await app.close();
};
(async () => {
  await show('providers: [Repository, UseCase]', [Repository, UseCase]);
  await show('providers: [Repository, { provide: UseCase, inject: [Repository], useFactory: (r) => new UseCase(r) }]', [
    Repository,
    { provide: UseCase, inject: [Repository], useFactory: (r) => new UseCase(r) },
  ]);
})().catch((error) => {
  console.log(`${error.name}: ${error.message}`);
  process.exit(1);
});
