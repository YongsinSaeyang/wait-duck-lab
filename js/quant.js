/**
 * 等等鴨 V4｜核心量化計算引擎
 * 完整涵蓋：全套技術指標 (K線疊圖與11種副圖)、日/週/月聚合、
 * 等等鴨 V3.1 合成資料、均線回測、八情境 Shapley 差異分攤、逐日回放、
 * 單次留出驗證、多折走勢前推連續帳本、模擬倉三秒冷靜覆核、Colab BridgeClient。
 */

export const ENGINE_VERSION = 'wait-duck-v4.0.0';
export const PAPER_CAPITAL = 100000;
export const PAPER_WAIT_MS = 3000;
export const PAPER_TTL_MS = 30000;
export const PAPER_RULES = [[5, 20], [10, 30], [20, 60]];

/* ===================== 1. 技術指標與週期聚合 ===================== */

export function aggregateBars(bars, tf = 'd') {
  if (!Array.isArray(bars) || !bars.length || tf === 'd') return bars || [];
  const buckets = new Map();
  for (const b of bars) {
    let key;
    if (tf === 'm') {
      key = b.d.slice(0, 7);
    } else {
      const dt = new Date(b.d + 'T00:00:00Z');
      const day = dt.getUTCDay() || 7;
      dt.setUTCDate(dt.getUTCDate() - day + 1);
      key = dt.toISOString().slice(0, 10);
    }
    const cur = buckets.get(key);
    if (!cur) {
      buckets.set(key, { d: b.d, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 });
    } else {
      cur.d = b.d;
      cur.h = Math.max(cur.h, b.h);
      cur.l = Math.min(cur.l, b.l);
      cur.c = b.c;
      cur.v += b.v || 0;
    }
  }
  return [...buckets.values()];
}

export function smaArr(arr, n) {
  const out = new Array(arr.length).fill(null);
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i];
    if (i >= n) sum -= arr[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

export function emaArr(arr, n) {
  if (!arr.length) return [];
  const k = 2 / (n + 1);
  const out = [arr[0]];
  for (let i = 1; i < arr.length; i++) out.push(arr[i] * k + out[i - 1] * (1 - k));
  return out;
}

export function calcAllIndicators(bars) {
  const n = bars.length;
  const c = bars.map(b => b.c);
  const h = bars.map(b => b.h);
  const l = bars.map(b => b.l);
  const v = bars.map(b => b.v || 0);

  const ma5 = smaArr(c, 5), ma10 = smaArr(c, 10), ma20 = smaArr(c, 20), ma60 = smaArr(c, 60), ma120 = smaArr(c, 120);
  const ema12 = emaArr(c, 12), ema26 = emaArr(c, 26);

  // Bollinger Bands (20, 2)
  const bbUp = new Array(n).fill(null), bbLo = new Array(n).fill(null);
  for (let i = 19; i < n; i++) {
    const m = ma20[i];
    let sq = 0;
    for (let j = i - 19; j <= i; j++) sq += (c[j] - m) ** 2;
    const sd = Math.sqrt(sq / 20);
    bbUp[i] = m + 2 * sd;
    bbLo[i] = m - 2 * sd;
  }

  // MACD (12, 26, 9)
  const dif = c.map((_, i) => ema12[i] - ema26[i]);
  const dea = emaArr(dif, 9);
  const osc = dif.map((x, i) => x - dea[i]);

  // KD (9, 3, 3) - strictly null when high9 === low9
  let kv = 50, dv = 50;
  const K = [], D = [];
  for (let i = 0; i < n; i++) {
    let h9 = -Infinity, l9 = Infinity;
    for (let j = Math.max(0, i - 8); j <= i; j++) {
      if (h[j] > h9) h9 = h[j];
      if (l[j] < l9) l9 = l[j];
    }
    if (!(h9 > l9)) {
      K.push(null); D.push(null);
    } else {
      const rsv = (c[i] - l9) / (h9 - l9) * 100;
      kv = kv * 2 / 3 + rsv / 3;
      dv = dv * 2 / 3 + kv / 3;
      K.push(kv); D.push(dv);
    }
  }

  // RSI (Wilder)
  const rsiCalc = period => {
    let ag = 0, al = 0;
    return c.map((x, i) => {
      if (!i) return null;
      const ch = x - c[i - 1], g = Math.max(ch, 0), lo = Math.max(-ch, 0);
      if (i <= period) {
        ag += g / period; al += lo / period;
        return i < period ? null : (al ? 100 - 100 / (1 + ag / al) : (ag ? 100 : null));
      }
      ag = (ag * (period - 1) + g) / period;
      al = (al * (period - 1) + lo) / period;
      return al ? 100 - 100 / (1 + ag / al) : (ag ? 100 : null);
    });
  };
  const rsi6 = rsiCalc(6), rsi14 = rsiCalc(14);

  // ATR(14) & DMI/ADX(14)
  const tr = [h[0] - l[0]], pdm = [0], mdm = [0];
  for (let i = 1; i < n; i++) {
    tr.push(Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])));
    const up = h[i] - h[i - 1], dn = l[i - 1] - l[i];
    pdm.push(up > dn && up > 0 ? up : 0);
    mdm.push(dn > up && dn > 0 ? dn : 0);
  }
  const atr14 = smaArr(tr, 14), sp = smaArr(pdm, 14), sm = smaArr(mdm, 14);
  const pdi = new Array(n).fill(null), mdi = new Array(n).fill(null), dx = new Array(n).fill(0);
  for (let i = 13; i < n; i++) {
    if (atr14[i] > 0) {
      pdi[i] = 100 * sp[i] / atr14[i];
      mdi[i] = 100 * sm[i] / atr14[i];
      dx[i] = (pdi[i] + mdi[i]) > 0 ? 100 * Math.abs(pdi[i] - mdi[i]) / (pdi[i] + mdi[i]) : 0;
    }
  }
  const adx14 = smaArr(dx, 14).map((x, i) => i < 26 ? null : x);

  // Williams %R (14)
  const wr14 = c.map((x, i) => {
    if (i < 13) return null;
    let hi = -Infinity, lo = Infinity;
    for (let j = i - 13; j <= i; j++) { if (h[j] > hi) hi = h[j]; if (l[j] < lo) lo = l[j]; }
    return hi > lo ? -100 * (hi - x) / (hi - lo) : null;
  });

  // CCI (14)
  const tp = c.map((x, i) => (h[i] + l[i] + x) / 3);
  const tpMa = smaArr(tp, 14);
  const cci14 = tp.map((x, i) => {
    if (i < 13) return null;
    let md = 0;
    for (let j = i - 13; j <= i; j++) md += Math.abs(tp[j] - tpMa[i]);
    md /= 14;
    return md > 0 ? (x - tpMa[i]) / (0.015 * md) : 0;
  });

  // OBV
  const obv = [0];
  for (let i = 1; i < n; i++) {
    obv.push(obv[i - 1] + (c[i] > c[i - 1] ? v[i] : c[i] < c[i - 1] ? -v[i] : 0));
  }

  // BIAS (20)
  const bias20 = c.map((x, i) => ma20[i] ? (x / ma20[i] - 1) * 100 : null);

  // PSY (12)
  const psy12 = c.map((_, i) => {
    if (i < 12) return null;
    let up = 0;
    for (let j = i - 11; j <= i; j++) if (c[j] > c[j - 1]) up++;
    return (up / 12) * 100;
  });

  return {
    c, h, l, v, ma5, ma10, ma20, ma60, ma120, ema12, ema26,
    bbUp, bbLo, dif, dea, osc, K, D, rsi6, rsi14,
    atr14, pdi, mdi, adx14, wr14, cci14, obv, bias20, psy12,
  };
}

/* ===================== 2. 等等鴨 V3.1 確定性回測、Shapley、回放、留出與前推 ===================== */

export function makeSyntheticData(seed = 2401, n = 300) {
  let s = seed >>> 0;
  const rnd = () => { s = (1664525 * s + 1013904223) >>> 0; return s / 4294967296; };
  const date = new Date('2025-01-02T00:00:00Z');
  const rows = [];
  for (let i = 0; i < n; i++) {
    while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + 1);
    const close = 132 + 0.035 * i + 12 * Math.sin(i / 17) + 5 * Math.sin(i / 6.2) + (rnd() - 0.5) * 2.2;
    const open = (i ? rows[i - 1].close : close) + (rnd() - 0.5) * 2;
    rows.push({
      date: date.toISOString().slice(0, 10),
      open,
      close,
      high: Math.max(open, close) + rnd() * 1.5,
      low: Math.min(open, close) - rnd() * 1.5,
      volume: Math.floor(1500 + rnd() * 3500),
    });
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return { id: `SYNTH-${seed}-${n}-v1`, seed, symbol: 'DEMO', sourceType: 'synthetic', kind: '合成教學資料（非真實市場）', rows };
}

export function validateParams(p) {
  const ranges = { initialCash: [1000, 10000000], fast: [2, 80], slow: [5, 150], feeBps: [0, 100], slipBps: [0, 100] };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) throw Error(`${key} 超出允許範圍`);
  }
  if (!Number.isInteger(p.fast) || !Number.isInteger(p.slow) || p.fast >= p.slow) throw Error('短均線必須小於長均線，且使用整數。');
  if (![1, 1000].includes(p.lot)) throw Error('股數單位僅支援 1 或 1000。');
  return p;
}

export const meanRows = (rows, i, n) => i < n - 1 ? null : rows.slice(i - n + 1, i + 1).reduce((a, x) => a + x.close, 0) / n;
export const regimeRows = (rows, i, p) => i < p.slow - 1 ? false : meanRows(rows, i, p.fast) > meanRows(rows, i, p.slow);

export function executeFill(state, side, bar, p) {
  const fee = p.feeBps / 10000, slip = p.slipBps / 10000, tax = p.feeBps > 0 ? 0.001 : 0;
  const price = bar.open * (side === 'buy' ? 1 + slip : 1 - slip);
  const qty = side === 'buy' ? Math.floor((state.cash / (price * (1 + fee))) / p.lot) * p.lot : state.shares;
  if (!qty) return { ok: false, reason: side === 'buy' ? '現金不足一個設定股數單位' : '目前沒有持股' };
  const gross = qty * price, cost = gross * (fee + (side === 'sell' ? tax : 0));
  if (side === 'buy') { state.cash -= gross + cost; state.shares += qty; }
  else { state.cash += gross - cost; state.shares = 0; }
  if (Math.abs(state.cash) < 1e-8) state.cash = 0;
  return { ok: true, side, date: bar.date, qty, price, cost, slippage: Math.abs(price - bar.open) * qty, cash: state.cash, shares: state.shares };
}

export function runMaBacktest(data, params, benchmark = false) {
  const p = validateParams({ ...params }), rows = data.rows;
  const state = { cash: p.initialCash, shares: 0 }, curve = [], trades = [];
  let blocked = 0, peak = p.initialCash, maxDD = 0;
  for (let i = p.slow; i < rows.length; i++) {
    const target = benchmark ? true : regimeRows(rows, i - 1, p);
    if (target && !state.shares) {
      const t = executeFill(state, 'buy', rows[i], p);
      if (t.ok) trades.push({ ...t, signalDate: rows[i - 1].date });
      else blocked++;
    } else if (!target && state.shares) {
      const t = executeFill(state, 'sell', rows[i], p);
      if (t.ok) trades.push({ ...t, signalDate: rows[i - 1].date });
    }
    const equity = state.cash + state.shares * rows[i].close;
    peak = Math.max(peak, equity);
    const dd = equity / peak - 1;
    maxDD = Math.max(maxDD, -dd);
    curve.push({ date: rows[i].date, equity, drawdown: dd, cash: state.cash, shares: state.shares, index: i });
  }
  const end = curve.at(-1)?.equity ?? p.initialCash;
  return { params: p, curve, trades, end, returnPct: (end / p.initialCash - 1) * 100, maxDD: maxDD * 100, blocked, cash: state.cash, shares: state.shares, cost: trades.reduce((s, t) => s + t.cost, 0) };
}

export function runEightScenariosShapley(data, p) {
  const runs = Array.from({ length: 8 }, (_, mask) => {
    const params = { ...p, feeBps: mask & 1 ? p.feeBps : 0, slipBps: mask & 2 ? p.slipBps : 0, lot: mask & 4 ? 1000 : 1 };
    return { mask, ...runMaBacktest(data, params) };
  });
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const phi = [0, 0, 0];
  for (const perm of perms) {
    let mask = 0;
    for (const bit of perm) {
      const next = mask | (1 << bit);
      phi[bit] += (runs[next].end - runs[mask].end) / 6;
      mask = next;
    }
  }
  return { runs, phi, total: runs[7].end - runs[0].end };
}

export function replayStart(p) { return { index: p.slow, cash: p.initialCash, shares: 0, pending: null, events: [], confirmed: new Set() }; }
export function replayProposal(data, p, r) { const trend = regimeRows(data.rows, r.index, p); return trend && !r.shares ? 'buy' : !trend && r.shares ? 'sell' : 'observe'; }
export function replayConfirm(data, p, r, side) {
  if (r.index >= data.rows.length - 1) throw Error('已到資料末日。');
  if (r.confirmed.has(r.index)) throw Error('今天已記錄決策，請前進下一日。');
  if (!['buy', 'sell', 'observe'].includes(side)) throw Error('未知決策。');
  if (side !== replayProposal(data, p, r) && side !== 'observe') throw Error('決策不符合目前規則。');
  r.confirmed.add(r.index);
  r.pending = side === 'observe' ? null : { side, signalDate: data.rows[r.index].date };
  const event = { type: 'decision', date: data.rows[r.index].date, side, cash: r.cash, shares: r.shares };
  r.events.push(event);
  return event;
}
export function replayAdvance(data, p, r) {
  if (r.index >= data.rows.length - 1) throw Error('已到資料末日。');
  r.index++;
  if (r.pending) {
    const res = executeFill(r, r.pending.side, data.rows[r.index], p);
    r.events.push({ type: 'fill', signalDate: r.pending.signalDate, date: data.rows[r.index].date, ...res });
    r.pending = null;
  }
  return r;
}

function windowBacktest(rows, params, start, end, { benchmark = false, lag = 1 } = {}) {
  const p = validateParams({ ...params });
  const state = { cash: p.initialCash, shares: 0 }, curve = [], trades = [];
  let peak = p.initialCash, maxDD = 0;
  for (let i = start; i < end; i++) {
    const sigIdx = i - lag;
    const target = benchmark || meanRows(rows, sigIdx, p.fast) > meanRows(rows, sigIdx, p.slow);
    const side = target && !state.shares ? 'buy' : !target && state.shares ? 'sell' : null;
    if (side) {
      const t = executeFill(state, side, rows[i], p);
      if (t.ok) trades.push({ ...t, signalDate: rows[sigIdx].date });
    }
    const equity = state.cash + state.shares * rows[i].close;
    peak = Math.max(peak, equity);
    const drawdown = equity / peak - 1;
    maxDD = Math.max(maxDD, -drawdown);
    curve.push({ date: rows[i].date, equity, drawdown, cash: state.cash, shares: state.shares });
  }
  const endEquity = curve.at(-1).equity;
  return { params: p, start: rows[start].date, endDate: rows[end - 1].date, bars: end - start, end: endEquity, returnPct: (endEquity / p.initialCash - 1) * 100, maxDD: maxDD * 100, tradeCount: trades.length, shares: state.shares, cost: trades.reduce((s, t) => s + t.cost, 0), trades, curve };
}

function candidateParams(p, mode) {
  if (mode === 'fixed') return [{ ...p }];
  const vals = (v, mn, mx) => [...new Set([0.75, 1, 1.25].map(f => Math.min(mx, Math.max(mn, Math.floor(v * f + 0.5)))))].sort((a, b) => a - b);
  return vals(p.slow, 5, 150).flatMap(slow => vals(p.fast, 2, 80).filter(fast => fast < slow).map(fast => ({ ...p, fast, slow })));
}

export function prepareHoldout(data, params, { trainPercent = 70, mode = 'grid' } = {}) {
  const rows = data.rows, p = validateParams({ ...params }), candidates = candidateParams(p, mode);
  const split = Math.floor(rows.length * trainPercent / 100);
  const warmup = Math.max(...candidates.map(q => q.slow));
  if (split - warmup < 20 || rows.length - split < 20) throw Error(`資料不足：目前 ${rows.length} 根，需暖機 ${warmup} 根且訓練與留出各至少 20 根。`);
  const training = candidates.map(q => ({ params: q, ...windowBacktest(rows, q, warmup, split) }));
  const ranked = training.filter(r => r.tradeCount > 0).sort((a, b) => b.returnPct - a.returnPct || a.maxDD - b.maxDD);
  const selected = mode === 'fixed' ? { ...p } : ranked[0]?.params ? { ...ranked[0].params } : null;
  return { datasetId: data.id, params: p, trainPercent, mode, split, warmup, trainRange: { start: rows[warmup].date, end: rows[split - 1].date, bars: split - warmup }, holdoutRange: { start: rows[split].date, end: rows.at(-1).date, bars: rows.length - split }, training, selected };
}

export function revealHoldout(data, plan) {
  if (!plan.selected) throw Error('訓練候選全部未成交，無法揭露留出結果。');
  const p = plan.selected, rows = data.rows, s = plan.split, e = rows.length;
  const strategy = windowBacktest(rows, p, s, e);
  const benchmark = windowBacktest(rows, p, s, e, { benchmark: true });
  const doubled = { ...p, feeBps: Math.min(100, 2 * p.feeBps), slipBps: Math.min(100, 2 * p.slipBps) };
  return {
    selected: p, strategy, benchmark,
    stress: [
      { label: '成本與滑價 ×2', ...windowBacktest(rows, doubled, s, e) },
      { label: '訊號額外延遲 1 日', ...windowBacktest(rows, p, s, e, { lag: 2 }) },
    ],
  };
}

export function runWalkForwardAll(data, params, { initialTrainPercent = 60, folds = 3, window = 'expanding', mode = 'grid', gap = 0 } = {}) {
  const rows = data.rows, p = validateParams({ ...params }), candidates = candidateParams(p, mode);
  const warmup = Math.max(...candidates.map(q => q.slow)), initialTrain = Math.floor(rows.length * initialTrainPercent / 100);
  const remaining = rows.length - initialTrain - gap, base = Math.floor(remaining / folds), extra = remaining % folds;
  if (initialTrain - warmup < 20 || base < 20) throw Error(`資料不足：${rows.length} 根無法切分 ${folds} 折。`);
  let next = initialTrain + gap;
  const foldSpecs = Array.from({ length: folds }, (_, i) => {
    const testStart = next, testEnd = testStart + base + (i < extra ? 1 : 0);
    const trainEnd = testStart - gap, trainStart = window === 'expanding' ? 0 : trainEnd - initialTrain;
    next = testEnd;
    return { fold: i + 1, trainStart, trainEvalStart: trainStart + warmup, trainEnd, testStart, testEnd, trainFrom: rows[trainStart + warmup].date, trainTo: rows[trainEnd - 1].date, testFrom: rows[testStart].date, testTo: rows[testEnd - 1].date };
  });

  const stStrat = { cash: p.initialCash, shares: 0 }, stBh = { cash: p.initialCash, shares: 0 };
  const foldResults = [], allCurve = [], bhCurve = [];
  for (const f of foldSpecs) {
    const trainRuns = candidates.map(q => ({ params: q, ...windowBacktest(rows, q, f.trainEvalStart, f.trainEnd) }));
    const best = mode === 'fixed' ? p : (trainRuns.filter(x => x.tradeCount > 0).sort((a, b) => b.returnPct - a.returnPct || a.maxDD - b.maxDD)[0]?.params || null);
    const q = best || p, cashPolicy = !best;
    const initEq = stStrat.cash + stStrat.shares * rows[f.testStart - 1].close;
    const fTrades = [];
    for (let i = f.testStart; i < f.testEnd; i++) {
      const target = !cashPolicy && meanRows(rows, i - 1, q.fast) > meanRows(rows, i - 1, q.slow);
      const side = target && !stStrat.shares ? 'buy' : !target && stStrat.shares ? 'sell' : null;
      if (side) { const t = executeFill(stStrat, side, rows[i], q); if (t.ok) fTrades.push(t); }
      if (!stBh.shares) executeFill(stBh, 'buy', rows[i], p);
      allCurve.push({ date: rows[i].date, equity: stStrat.cash + stStrat.shares * rows[i].close });
      bhCurve.push({ date: rows[i].date, equity: stBh.cash + stBh.shares * rows[i].close });
    }
    const endEq = allCurve.at(-1).equity;
    foldResults.push({ ...f, selected: best, initialEquity: initEq, endEquity: endEq, returnPct: (endEq / initEq - 1) * 100, trades: fTrades.length });
  }
  let peak = p.initialCash, maxDD = 0;
  for (const pt of allCurve) { peak = Math.max(peak, pt.equity); maxDD = Math.max(maxDD, (1 - pt.equity / peak) * 100); }
  const end = allCurve.at(-1).equity, bhEnd = bhCurve.at(-1).equity;
  return { folds: foldResults, curve: allCurve, bhCurve, end, returnPct: (end / p.initialCash - 1) * 100, bhReturnPct: (bhEnd / p.initialCash - 1) * 100, maxDD, totalTrades: foldResults.reduce((s, f) => s + f.trades, 0), shares: stStrat.shares };
}

/* ===================== 3. 等等鴨模擬倉帳本與三秒冷靜覆核 ===================== */

const round2 = n => Math.round(n * 100) / 100;

export function paperPortfolio(log) {
  let balance = PAPER_CAPITAL, shares = 0, basis = 0, realized = 0, fees = 0, version = 1, rule = 2, losses = 0;
  const exits = [];
  for (const e of log || []) {
    if (e.type === 'version') { rule = e.rule; version = e.version; continue; }
    if (e.type !== 'fill') continue;
    const buy = e.side === 'buy';
    const gross = round2(e.price * e.qty), fee = round2(gross * (buy ? 0.001 : 0.002));
    fees = round2(fees + fee);
    if (buy) {
      basis = round2(basis + gross + fee); shares += e.qty; balance = round2(balance - gross - fee);
    } else {
      const portion = round2(basis * e.qty / Math.max(shares, 1));
      const net = round2(gross - fee - portion);
      realized = round2(realized + net); balance = round2(balance + gross - fee);
      basis = round2(basis - portion); shares -= e.qty; exits.push(net);
      losses = net < 0 ? losses + 1 : 0;
    }
  }
  return { balance, shares, basis, realized, fees, version, rule, exits, losses };
}

export function paperEstimate(state, side, qty, price) {
  if (!Number.isSafeInteger(qty) || qty <= 0 || qty > 1000000) throw Error('股數須為 1 至 1,000,000 的整數。');
  if (!Number.isFinite(price) || price <= 0) throw Error('目前無有效成交報價。');
  const buy = side === 'buy', gross = round2(qty * price), fee = round2(gross * (buy ? 0.001 : 0.002));
  const balance = round2(state.balance + (buy ? -gross : gross) - fee), shares = state.shares + (buy ? qty : -qty);
  if (shares < 0) throw Error('模擬持股不足，無法賣出。');
  if (balance < 0) throw Error('可用現金不足，請縮小股數。');
  const realized = buy ? null : round2(gross - fee - round2(state.basis * qty / Math.max(state.shares, 1)));
  return { gross, fee, balance, shares, realized, shock: round2(shares * price * 0.05) };
}

export function shadowPairedCompare(rows, horizon = 10, gate = 60, fast = 5, slow = 20) {
  const cases = [];
  for (let i = gate - 1; i < rows.length; i++) {
    if (meanRows(rows, i, fast) <= meanRows(rows, i, slow)) continue;
    const price = rows[i].close, trend = meanRows(rows, i, gate);
    const obs = { date: rows[i].date, price, gate: trend, pass: price > trend, ret: null };
    if (i + horizon < rows.length) {
      const entry = rows[i + 1], exit = rows[i + horizon];
      const cost = entry.open * 1.0005 * 1.001;
      obs.ret = (exit.close * 0.9995 * 0.998 / cost - 1) * 100;
      obs.enter = entry.date; obs.exit = exit.date;
    }
    cases.push(obs);
    i += horizon - 1;
  }
  const agg = grp => {
    const done = grp.filter(x => Number.isFinite(x.ret));
    return { n: done.length, waiting: grp.length - done.length, mean: done.length ? done.reduce((s, x) => s + x.ret, 0) / done.length : null, wins: done.filter(x => x.ret > 0).length };
  };
  return { cases, pass: agg(cases.filter(x => x.pass)), skip: agg(cases.filter(x => !x.pass)) };
}
