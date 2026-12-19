let before;
let after;
new ReadableStream({
  start(controller) {
    before = controller.desiredSize;
    controller.enqueue('a');
    controller.enqueue('b');
    controller.enqueue('c');
    after = controller.desiredSize;
  },
});
console.log(`before=${before},after=${after}`);
