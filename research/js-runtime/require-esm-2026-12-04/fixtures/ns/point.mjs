export default class Point { constructor(x, y) { this.x = x; this.y = y; } }
export function distance(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
