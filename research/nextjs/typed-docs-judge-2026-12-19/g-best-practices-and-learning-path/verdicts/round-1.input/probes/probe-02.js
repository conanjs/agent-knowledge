const dictionaries = {
  en: () => Promise.resolve({ products: { cart: 'Add to Cart' } }),
  nl: () => Promise.resolve({ products: { cart: 'Toevoegen aan Winkelwagen' } }),
}
const hasLocale = (locale) => locale in dictionaries
const r = ['en', 'nl', 'de', 'toString', 'constructor'].map((l) => `${l}=${hasLocale(l)}`)
console.log(`${r.join(' ')} | hasOwn toString=${Object.hasOwn(dictionaries, 'toString')}`)
