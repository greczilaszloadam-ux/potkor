import { prepare, cases, rankMoves, planMoves } from './engine.js';

onmessage = ({ data: { id, data, nextOnly, weights, plan } }) => {
  const ds = prepare(data);
  const all = cases(ds).filter((k) => !nextOnly || k.next);
  const weight = (k) => weights[k.failed] ?? 1;
  if (!plan) return postMessage({ id, moves: rankMoves(ds, all, { weight }).slice(0, 40) });
  const plans = planMoves(ds, all, { weight, width: 4, onStep: (step) => postMessage({ id, step }) });
  postMessage({ id, plans, now: all.filter((k) => !k.result.fits).reduce((n, k) => n + weight(k), 0) });
};
