try {
  require('@wspkg/inventory/dist/store.js');
  console.log('resolved');
} catch (error) {
  console.log(`${error.code}: ${error.message.split('\n')[0]}`);
}
