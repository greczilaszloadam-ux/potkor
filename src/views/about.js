import { h } from '../dom.js';

export function aboutView({ t }) {
  const [[, lead], ...rest] = t.about;
  return [
    h('section', { class: 'panel' }, h('h1', {}, t.aboutTitle), h('p', { class: 'lead', style: { 'margin-top': '1.1rem' } }, lead)),
    h('article', { class: 'prose' }, rest.map(([title, body]) => h('section', {}, h('h2', {}, title), h('p', {}, body)))),
  ];
}
