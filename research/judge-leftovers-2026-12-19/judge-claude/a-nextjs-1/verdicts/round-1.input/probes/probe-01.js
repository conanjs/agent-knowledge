const locales = ['en-US', 'nl-NL', 'nl']
const hasLocale = (pathname) =>
  locales.some((locale) => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`)
const out = ['/products', '/nl-NL/products', '/nl', '/nlx/products', '/'].map((p) =>
  `${p}->${hasLocale(p) ? 'keep' : `/en-US${p}`}`)
console.log(out.join('; '))
