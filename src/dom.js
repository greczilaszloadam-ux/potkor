/** Builds DOM nodes; text is always set as text, so imported data cannot inject markup. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(9).filter((c) => c != null && c !== false));
  return el;
}
export function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const opened = new Map(); // which tab was last open, by tab set
/** Accessible tabs: [[key, label, content]]. Content stays in the page, so nothing is computed twice. */
export function tabs(id, label, entries) {
  const list = entries.filter((e) => e?.[2]);
  if (!list.length) return null;
  const open = () => (list.some(([k]) => k === opened.get(id)) ? opened.get(id) : list[0][0]);
  const show = (key) => {
    opened.set(id, key);
    buttons.forEach((b, i) => {
      const on = list[i][0] === key;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      panes[i].hidden = !on;
    });
  };
  const step = (e) => {
    const i = buttons.indexOf(e.currentTarget);
    const to = { ArrowRight: (i + 1) % list.length, ArrowLeft: (i + list.length - 1) % list.length, Home: 0, End: list.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    show(list[to][0]);
    buttons[to].focus();
  };
  const buttons = list.map(([key, text]) => h('button', { role: 'tab', id: `${id}-${key}`, 'aria-controls': `${id}-${key}-pane`, onclick: () => show(key), onkeydown: step }, text));
  const panes = list.map(([key, , content]) => h('div', { role: 'tabpanel', id: `${id}-${key}-pane`, 'aria-labelledby': `${id}-${key}` }, content));
  show(open());
  return h('div', { class: 'tabs' }, h('div', { class: 'tablist', role: 'tablist', 'aria-label': label }, buttons), panes);
}
