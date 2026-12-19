import { version } from 'virtual:app-info'
console.log(version, __APP_VERSION__)
if (import.meta.hot) import.meta.hot.on('app-info:hello', (d) => console.log('app-info', d.version))
