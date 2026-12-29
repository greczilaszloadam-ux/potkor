import { h } from '../dom.js';

export function aboutView(ctx) {
  return h('article', { class: 'prose' }, h('h1', {}, ctx.t.aboutTitle), ctx.t.about.map(([title, body]) => [h('h2', {}, title), h('p', {}, body)]));
}
