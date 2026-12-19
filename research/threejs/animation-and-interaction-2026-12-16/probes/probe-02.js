// The picking manual's two steps, pixel ratio 2: drawing buffer 800x600, CSS box 400x300 at (0, 0).
const canvas = { width: 800, height: 600 };
const rect = { left: 0, top: 0, width: 400, height: 300 };
const event = { clientX: 100, clientY: 75 };
const cssPosition = {
  x: (event.clientX - rect.left) * canvas.width / rect.width,
  y: (event.clientY - rect.top) * canvas.height / rect.height,
};
const pixelRatio = 2; // renderer.getPixelRatio()
console.log(`buffer position: ${cssPosition.x} ${cssPosition.y}, setViewOffset rect: ${cssPosition.x * pixelRatio | 0} ${cssPosition.y * pixelRatio | 0}`);
