const protoLoader = require('@grpc/proto-loader');
const grpc = require('@grpc/grpc-js');
const method = (file) =>
  grpc.loadPackageDefinition(protoLoader.loadSync(`${__dirname}/${file}`, { keepCase: true, defaults: true }))
    .lab.Forms.service.Submit;
const request = { name: 'n', uploadToken: 'u', turnstileToken: 'CF-TOKEN', clientIp: '203.0.113.10' };
for (const sender of ['old.proto', 'new.proto']) {
  const bytes = method(sender).requestSerialize(request);
  const got = method('new.proto').requestDeserialize(bytes);
  console.log(`sender ${sender} -> receiver new.proto: turnstileToken=${got.turnstileToken} clientIp=${got.clientIp} uploadToken=${got.uploadToken}`);
}
