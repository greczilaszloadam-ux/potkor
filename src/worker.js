import { prepare, cases, rankMoves } from './engine.js';

onmessage = ({ data: { id, data, nextOnly, weights, useSeats } }) => {
  const ds = prepare(data);
  const all = cases(ds, { useSeats });
  const chosen = nextOnly ? all.filter((k) => k.next) : all;
  const weight = (k) => weights[k.failed] ?? 1;
  postMessage({ id, all, moves: rankMoves(ds, chosen, { weight }).slice(0, 40) });
};
