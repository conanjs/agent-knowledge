export function distance() { return 1; }
export default class Point { constructor(x) { this.x = x; } static distance = distance; }
export { Point as 'module.exports' };
