// Shared helper: a jsdom window as the global DOM, so vue's runtime-dom can mount in Node.js.
import { JSDOM } from 'jsdom';
export function installDom(html = '<!DOCTYPE html><div id="app"></div>') {
  const dom = new JSDOM(html);
  for (const k of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'MathMLElement', 'Text', 'Comment', 'Event', 'CustomEvent', 'history', 'location'])
    globalThis[k] = k === 'window' ? dom.window : (dom.window[k] ?? globalThis[k] ?? class {});
  return dom;
}
