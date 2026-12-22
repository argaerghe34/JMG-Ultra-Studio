// Scoring: rows of {q, truth, pred, lp: {option: log-probability}, group} -> how good, and whether the answer moves at all.
'use strict';
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0), pc = x => Math.round(x * 1000) / 10;
/** Mean of each class's own hit rate: always giving the same answer scores 1/classes, however uneven the set is. */
function balanced(rows, key = 'pred') { const c = {}; for (const r of rows) (c[r.truth] = c[r.truth] || []).push(r[key] === r.truth ? 1 : 0); return mean(Object.values(c).map(mean)); }
/** Does the probability of the right answer rank the right clips first? 0.5 = no hearing at all, whatever answer it favours. */
function auc(rows) {
  const cs = Array.from(new Set(rows.map(r => r.truth))), out = [];
  if (!rows.length || !rows.every(r => r.lp)) return null;
  for (const c of cs) { const p = rows.filter(r => r.truth === c).map(r => r.lp[c]), n = rows.filter(r => r.truth !== c).map(r => r.lp[c]); let s = 0; for (const a of p) for (const b of n) s += a > b ? 1 : a === b ? 0.5 : 0; if (p.length && n.length) out.push(s / p.length / n.length); }
  return mean(out);
}
/** The favourite answer taken out: each option's own average over the set is subtracted (no labels used). */
function levelled(rows) {
  if (!rows.length || !rows.every(r => r.lp)) return rows;
  const os = Object.keys(rows[0].lp), m = {}; for (const o of os) m[o] = mean(rows.map(r => r.lp[o]));
  return rows.map(r => Object.assign({}, r, { pred: os.reduce((b, o) => (r.lp[o] - m[o] > r.lp[b] - m[b] ? o : b), os[0]) }));
}
function summary(rows) {
  const ok = rows.filter(r => r.pred != null), counts = {}; for (const r of ok) counts[r.pred] = (counts[r.pred] || 0) + 1;
  const classes = new Set(rows.map(r => r.truth)).size, a = auc(rows), top = Object.entries(counts).sort((x, y) => y[1] - x[1])[0] || ['', 0];
  return { n: rows.length, failed: rows.length - ok.length, chance: pc(1 / classes), acc: pc(mean(rows.map(r => (r.pred === r.truth ? 1 : 0)))), bal: pc(balanced(rows)), levelled: a == null ? null : pc(balanced(levelled(rows))), auc: a == null ? null : Math.round(a * 100) / 100, favourite: `${top[0]} ${pc(top[1] / (ok.length || 1))}%`, answers: counts, perClass: Object.fromEntries(Array.from(new Set(rows.map(r => r.truth))).map(c => { const l = rows.filter(r => r.truth === c); return [c, pc(mean(l.map(r => (r.pred === c ? 1 : 0))))]; })), ms: Math.round(mean(rows.map(r => r.ms || 0))) };
}
/** Softmax regression with ridge, tested on voices it has never seen (one group left out at a time). x: rows of numbers. */
function unseen(rows, xs, { l2 = 0.03, steps = 400, rate = 0.3 } = {}) {
  const cs = Array.from(new Set(rows.map(r => r.truth))), groups = Array.from(new Set(rows.map(r => r.group))), pred = [];
  for (const g of groups) {
    const tr = rows.map((_, i) => i).filter(i => rows[i].group !== g), te = rows.map((_, i) => i).filter(i => rows[i].group === g), d = xs[0].length;
    const mu = [], sd = []; for (let k = 0; k < d; k++) { mu[k] = mean(tr.map(i => xs[i][k])); sd[k] = Math.sqrt(mean(tr.map(i => (xs[i][k] - mu[k]) ** 2))) || 1; }
    const z = i => xs[i].map((v, k) => Math.max(-4, Math.min(4, (v - mu[k]) / sd[k]))).concat(1), w = cs.map(() => new Float64Array(d + 1)), Z = tr.map(z);
    const soft = v => { const s = w.map(a => a.reduce((t, q, k) => t + q * v[k], 0)), m = Math.max(...s), e = s.map(q => Math.exp(q - m)), t = e.reduce((a, b) => a + b, 0); return e.map(q => q / t); };
    for (let s = 0; s < steps; s++) { const gr = cs.map(() => new Float64Array(d + 1)); Z.forEach((v, n) => { const p = soft(v); cs.forEach((c, j) => { const e = p[j] - (rows[tr[n]].truth === c ? 1 : 0); for (let k = 0; k <= d; k++) gr[j][k] += e * v[k] / tr.length; }); }); cs.forEach((_, j) => { for (let k = 0; k <= d; k++) w[j][k] -= rate * (gr[j][k] + (k < d ? l2 * w[j][k] : 0)); }); }
    for (const i of te) { const p = soft(z(i)); pred[i] = cs[p.indexOf(Math.max(...p))]; }
  }
  return rows.map((r, i) => Object.assign({}, r, { pred: pred[i], lp: null }));
}
module.exports = { summary, balanced, auc, levelled, unseen, mean, pc };
