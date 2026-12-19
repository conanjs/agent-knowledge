// The manual's two steps, pixel ratio 1: drawing buffer 800x600, CSS box 800x600 at (100, 50).
const canvas = { width: 800, height: 600 };
const rect = { left: 100, top: 50, width: 800, height: 600 };
const event = { clientX: 500, clientY: 200 };
const pos = {
  x: (event.clientX - rect.left) * canvas.width / rect.width,
  y: (event.clientY - rect.top) * canvas.height / rect.height,
};
const x = (pos.x / canvas.width) * 2 - 1;
const y = (pos.y / canvas.height) * -2 + 1;
console.log(`canvas-relative: ${pos.x} ${pos.y}, ndc: ${x} ${y}`);
