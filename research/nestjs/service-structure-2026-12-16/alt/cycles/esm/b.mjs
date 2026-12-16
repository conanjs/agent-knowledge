import { A } from './a.mjs'; // evaluated before a.mjs: A exists but is not initialised yet
export class B {
  static peer = A;
}
