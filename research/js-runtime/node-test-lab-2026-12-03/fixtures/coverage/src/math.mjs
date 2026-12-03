export function add(a, b) {
  return a + b;
}

export function sign(n) {
  if (n > 0) return 1;
  if (n < 0) return -1;
  return 0;
}

export function unused() {
  return 'never called';
}

/* node:coverage ignore next 3 */
export function ignored() {
  return 'ignored by comment';
}
