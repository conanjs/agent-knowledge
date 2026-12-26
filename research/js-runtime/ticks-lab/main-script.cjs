function inner() {
  process.nextTick(() => console.log('3. nextTick callback'));
  console.log('1. inner() returns now');
}
inner();
console.log('2. rest of the main script');
