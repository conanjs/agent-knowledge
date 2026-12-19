import inlineCss from './x.css?inline'
console.log(inlineCss, import.meta.env.BASE_URL, import.meta.env['BASE_URL'])
document.onclick = async () => { (await import('./a.js')).a(); (await import('./b.js')).b() }
