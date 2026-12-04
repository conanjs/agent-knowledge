require('reflect-metadata');
const { Controller, Global, Inject, Injectable, Module, UseGuards, mixin } = require('@nestjs/common');
const { Test } = require('@nestjs/testing');

class VerifyClient {}
const TurnstileGuard = (options) => {
  class TurnstileMixinGuard {
    constructor(client) { this.client = client; }
    canActivate() { return options.flag; }
  }
  Inject(VerifyClient)(TurnstileMixinGuard, undefined, 0);
  Injectable()(TurnstileMixinGuard);
  return mixin(TurnstileMixinGuard);
};

const a = TurnstileGuard({ flag: 'a' });
const b = TurnstileGuard({ flag: 'b' });
console.log('two calls give two classes:', a !== b, '| names:', a.name, b.name, '| length', a.name.length);

const build = async (exportClient) => {
  class FormsController { submit() {} }
  const d = Object.getOwnPropertyDescriptor(FormsController.prototype, 'submit');
  UseGuards(TurnstileGuard({ flag: 'f' }))(FormsController.prototype, 'submit', d);
  Controller()(FormsController);
  class SharedModule {}
  Module({ providers: [VerifyClient], exports: exportClient ? [VerifyClient] : [] })(SharedModule);
  Global()(SharedModule);
  class FeatureModule {}
  Module({ controllers: [FormsController] })(FeatureModule);
  try {
    const ref = await Test.createTestingModule({ imports: [SharedModule, FeatureModule] }).compile();
    await ref.close();
    return 'compiled';
  } catch (e) {
    return e.message.split('\n')[0];
  }
};
(async () => {
  console.log('global module exports the dependency:', await build(true));
  console.log('global module does not export it   :', await build(false));
})();
