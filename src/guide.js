// The guided tour: a spotlight walks over the real app with a real example, then puts everything back.
import { h } from './dom.js';

const SEEN = 'second-lap-guide';
const CASE = { v: 'student', d: 'miskolc-spring', g: '2BG1', f: ['GEGET002-B2'], full: [], pick: [], seats: '' };
// What each step shows, and what it points at. Texts are in i18n.js under `guide.steps`, in the same order.
const STEPS = [
  {},
  { show: { ...CASE, f: [] }, at: '.ask' },
  { show: CASE, at: '.verdict' },
  { show: CASE, at: '.body > .week' },
  { show: CASE, at: '.tablist' },
  { show: { ...CASE, v: 'faculty' }, at: '.panel .verdict' },
  { show: { ...CASE, v: 'faculty' }, at: '.moves', tab: 'faculty-moves', wait: '.ranked, .moves > p:not(.wait)' },
  { show: { ...CASE, v: 'import' }, at: '.body.import' },
  { at: '#guide' },
];
const PAGE = ['top', 'main', 'foot'].map((id) => document.getElementById(id));
let open = null;

/** True until the guide has been opened once in this browser. */
export function unseen() {
  try { return !localStorage.getItem(SEEN); } catch { return false; }
}

/** `visit(patch)` shows a state without touching the address bar; `texts()` returns the current texts. */
export function startGuide({ state, texts, visit }) {
  if (open) return;
  try { localStorage.setItem(SEEN, '1'); } catch { /* private mode: the guide still works */ }
  const { guide: t } = texts();
  const before = structuredClone(state);
  let at = 0;
  let turn = 0;
  let target = null;

  const spot = h('div', { class: 'spot', 'aria-hidden': 'true' });
  const lap = h('span', { class: 'lap-count', 'aria-hidden': 'true' });
  lap.innerHTML = '<svg viewBox="0 0 60 32"><rect x="4" y="4" width="52" height="24" rx="12"/><path pathLength="100" d="M30 4h14a12 12 0 0 1 0 24H16a12 12 0 0 1 0-24z"/></svg>';
  const count = h('span', {});
  const title = h('h2', { id: 'guide-title', tabindex: '-1' });
  const text = h('p', { id: 'guide-text' });
  const skip = h('button', { class: 'link', onclick: () => close() }, t.skip);
  const back = h('button', { class: 'plain', onclick: () => go(at - 1) }, t.back);
  const next = h('button', { onclick: () => (at === STEPS.length - 1 ? close() : go(at + 1)) });
  const card = h('div', { class: 'guide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'guide-title', 'aria-describedby': 'guide-text' },
    h('p', { class: 'where' }, lap, count), title, text, h('div', { class: 'go' }, skip, back, next));

  function place() {
    const gap = 16;
    const [vw, vh] = [document.documentElement.clientWidth, innerHeight];
    const box = target?.isConnected ? target.getBoundingClientRect() : null;
    const c = card.getBoundingClientRect();
    const set = (el, style) => Object.assign(el.style, style);
    if (!box) {
      set(spot, { left: `${vw / 2}px`, top: `${vh / 2}px`, width: '0px', height: '0px' });
      return set(card, { left: `${(vw - c.width) / 2}px`, top: `${Math.max(gap, (vh - c.height) / 2)}px` });
    }
    const pad = 8;
    const r = { l: Math.max(4, box.left - pad), t: Math.max(4, box.top - pad), r: Math.min(vw - 4, box.right + pad), b: Math.min(vh - 4, box.bottom + pad) };
    set(spot, { left: `${r.l}px`, top: `${r.t}px`, width: `${Math.max(0, r.r - r.l)}px`, height: `${Math.max(0, r.b - r.t)}px` });
    const fit = (v, size, max) => Math.min(Math.max(gap, v), max - size - gap);
    let [x, y] = [vw - c.width - gap, vh - c.height - gap];
    if (vw - r.r >= c.width + 2 * gap) [x, y] = [r.r + gap, r.t];
    else if (r.l >= c.width + 2 * gap) [x, y] = [r.l - c.width - gap, r.t];
    else if (vh - r.b >= c.height + 2 * gap) [x, y] = [r.l, r.b + gap];
    else if (r.t >= c.height + 2 * gap) [x, y] = [r.l, r.t - c.height - gap];
    set(card, { left: `${fit(x, c.width, vw)}px`, top: `${fit(y, c.height, vh)}px` });
  }

  async function find(selector, mine) {
    for (const end = Date.now() + 6000; Date.now() < end && mine === turn; await new Promise((r) => setTimeout(r, 50))) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  async function go(to) {
    if (to < 0 || to >= STEPS.length) return;
    const mine = ++turn;
    at = to;
    const step = STEPS[at];
    count.textContent = t.count(at + 1, STEPS.length);
    lap.querySelector('path').style.strokeDashoffset = 100 - ((at + 1) / STEPS.length) * 100;
    [title.textContent, text.textContent] = t.steps[at];
    skip.hidden = at === STEPS.length - 1;
    back.hidden = at === 0;
    next.textContent = at === 0 ? t.start : at === STEPS.length - 1 ? t.done : t.next;
    title.focus({ preventScroll: true });
    if (step.show) await visit(step.show);
    if (mine !== turn || !open) return;
    if (step.tab) document.getElementById(step.tab)?.click();
    if (step.wait) await find(step.wait, mine);
    const el = step.at ? await find(step.at, mine) : null;
    if (mine !== turn || !open) return;
    target = el;
    if (el) {
      // Leave room for the card under the target on a narrow screen.
      const top = el.getBoundingClientRect().top + scrollY;
      const tall = el.offsetHeight > innerHeight - card.offsetHeight - 60;
      scrollTo({ top: tall || innerWidth < 760 ? top - 20 : top - (innerHeight - el.offsetHeight) / 2, behavior: 'instant' });
    }
    place();
  }

  function keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight' && at < STEPS.length - 1) go(at + 1);
    else if (e.key === 'ArrowLeft') go(at - 1);
    else if (e.key === 'Tab') {
      // Keep the focus inside the card.
      const all = [skip, back, next].filter((b) => !b.hidden);
      const i = all.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all.at(e.shiftKey ? -1 : 0).focus(); }
    }
  }

  async function close(restore = true) {
    if (!open) return;
    open = null;
    turn++;
    removeEventListener('keydown', keys);
    removeEventListener('resize', place);
    removeEventListener('scroll', place);
    spot.remove();
    card.remove();
    PAGE.forEach((el) => { el.inert = false; });
    if (restore) {
      await visit(before);
      scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById('guide')?.focus({ preventScroll: true });
    }
  }

  open = { close };
  PAGE.forEach((el) => { el.inert = true; });
  document.body.append(spot, card);
  addEventListener('keydown', keys);
  addEventListener('resize', place);
  addEventListener('scroll', place, { passive: true });
  place();
  go(0);
}

/** Closes the guide and leaves the page as it is, for example when the browser goes back. */
export const stopGuide = () => open?.close(false);
