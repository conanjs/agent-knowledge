try {
  require('@wspkg/inventory');
  console.log('resolved');
} catch (error) {
  console.log(`${error.code}: ${error.message.split('\n')[0]}`);
}
