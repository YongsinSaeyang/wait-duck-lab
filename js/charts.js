/**
 * 等等鴨 V4｜專業金融視覺化引擎（零外部套件，原生高解析 SVG）
 * 支援：互動式多週期 K 線（疊圖 MA/EMA/BB + 11 種可切換副圖 + 十字準星）、
 * 折線／資產曲線、20 日迷你 K 線、半圓儀表、甜甜圈配置圖、雙向柱狀圖、Sparkline。
 */
import { aggregateBars, calcAllIndicators } from './quant.js';

const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const fmtNum = (n, d = 2) => Number.isFinite(n) ? n.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const fmtInt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—';

export function sparkSvg(values, color, w = 96, h = 28) {
  if (!values || values.length < 2) return '';
  const mn = Math.min(...values), mx = Math.max(...values), span = mx - mn || 1;
  const pts = values.map((v, i) => `${(2 + (w - 4) * i / (values.length - 1)).toFixed(1)},${(h - 3 - (h - 6) * (v - mn) / span).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="display:block"><polyline fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
}

export function renderGaugeSvg(score, label, sub = '') {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  const ang = Math.PI - (s / 100) * Math.PI;
  const cx = 110, cy = 100, r = 78;
  const nx = cx + (r - 12) * Math.cos(ang), ny = cy - (r - 12) * Math.sin(ang);
  const tone = s >= 65 ? cssVar('--up') : s <= 35 ? cssVar('--down') : cssVar('--gold');
  return `<svg viewBox="0 0 220 142" style="max-width:220px;margin:0 auto;display:block">
    <path d="M 32 98 A 78 78 0 0 1 188 98" fill="none" stroke="var(--soft-2)" stroke-width="14" stroke-linecap="round"/>
    <path d="M 32 98 A 78 78 0 0 1 78 28" fill="none" stroke="var(--down)" stroke-width="14" stroke-linecap="round" opacity=".55"/>
    <path d="M 80 26 A 78 78 0 0 1 140 26" fill="none" stroke="var(--gold)" stroke-width="14" opacity=".55"/>
    <path d="M 142 28 A 78 78 0 0 1 188 98" fill="none" stroke="var(--up)" stroke-width="14" stroke-linecap="round" opacity=".55"/>
    <line x1="${cx}" y1="98" x2="${nx.toFixed(1)}" y2="${(ny - 2).toFixed(1)}" stroke="${tone}" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="${cx}" cy="98" r="6" fill="${tone}"/>
    <text x="${cx}" y="80" text-anchor="middle" font-size="27" font-weight="800" fill="var(--ink)">${s}</text>
    <text x="${cx}" y="121" text-anchor="middle" font-size="13.5" font-weight="750" fill="${tone}">${label}</text>
    ${sub ? `<text x="${cx}" y="137" text-anchor="middle" font-size="10.5" fill="var(--muted)">${sub}</text>` : ''}
  </svg>`;
}

export function renderDonutSvg(slices, centerTop, centerBottom) {
  const total = slices.reduce((a, x) => a + Math.max(0, x.value), 0) || 1;
  const r = 64, cx = 86, cy = 86, circ = 2 * Math.PI * r;
  let offset = 0;
  const segs = slices.map(s => {
    const pct = Math.max(0, s.value) / total;
    const len = pct * circ;
    const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${s.label}: ${(pct * 100).toFixed(1)}%</title></circle>`;
    offset += len;
    return seg;
  }).join('');
  return `<svg viewBox="0 0 172 172" style="width:172px;height:172px;display:block;flex-shrink:0">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--soft-2)" stroke-width="22"/>
    ${segs}
    <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="18" font-weight="800" fill="var(--ink)">${centerTop}</text>
    <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="11" fill="var(--muted)">${centerBottom}</text>
  </svg>`;
}

export function renderLineChart(el, series, { height = 220, percent = false, lower = null, upper = null, formatY } = {}) {
  if (!el) return;
  const w = 680, h = height, pad = { l: 62, r: 16, t: 18, b: 28 };
  const all = series.flatMap(s => s.values.map(x => x.value).filter(Number.isFinite));
  if (!all.length) { el.innerHTML = '<div class="card-sub" style="padding:36px;text-align:center">尚無足夠繪圖資料</div>'; return; }
  let lo = lower ?? Math.min(...all), hi = upper ?? Math.max(...all);
  if (hi === lo) { lo -= 1; hi += 1; }
  const gap = (hi - lo) * 0.1;
  if (lower === null) lo -= gap;
  if (upper === null) hi += gap;
  const count = Math.max(...series.map(s => s.values.length));
  const X = i => pad.l + (w - pad.l - pad.r) * (count <= 1 ? 0 : i / (count - 1));
  const Y = v => pad.t + (hi - v) / (hi - lo) * (h - pad.t - pad.b);
  const fy = formatY || (v => percent ? (v * 100).toFixed(1) + '%' : fmtInt(v));

  let svg = `<svg viewBox="0 0 ${w} ${h}" role="img">`;
  for (let t = 0; t <= 3; t++) {
    const v = lo + (hi - lo) * t / 3, yy = Y(v);
    svg += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 4"/>`;
    svg += `<text x="${pad.l - 8}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--muted)">${fy(v)}</text>`;
  }
  for (const s of series) {
    let d = '', firstIdx = -1, lastIdx = -1;
    for (let i = 0; i < s.values.length; i++) {
      const val = s.values[i].value;
      if (!Number.isFinite(val)) continue;
      if (firstIdx < 0) firstIdx = i;
      lastIdx = i;
      d += `${d ? 'L' : 'M'}${X(i).toFixed(1)},${Y(val).toFixed(1)} `;
    }
    if (s.fill && d && firstIdx >= 0) {
      const baseLine = Y(Math.max(lo, Math.min(hi, s.fillBase ?? lo)));
      svg += `<path d="${d}L${X(lastIdx).toFixed(1)},${baseLine.toFixed(1)} L${X(firstIdx).toFixed(1)},${baseLine.toFixed(1)}Z" fill="${s.color}" opacity=".12"/>`;
    }
    if (d) svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.3}" stroke-linejoin="round" stroke-linecap="round" ${s.dashed ? 'stroke-dasharray="5 4"' : ''}/>`;
  }
  const labels = series[0].values;
  const ticks = [...new Set([0, Math.floor((labels.length - 1) * 0.25), Math.floor((labels.length - 1) * 0.5), Math.floor((labels.length - 1) * 0.75), labels.length - 1])];
  for (const i of ticks) {
    if (labels[i]) svg += `<text x="${X(i).toFixed(1)}" y="${h - 7}" text-anchor="${i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}" font-size="10" fill="var(--muted)">${labels[i].date}</text>`;
  }
  svg += '</svg>';
  el.innerHTML = svg;
}

export function renderMiniCandles(el, bars) {
  if (!el || !bars || !bars.length) return;
  const w = 360, h = 128, pad = { l: 8, r: 8, t: 10, b: 14 };
  const mn = Math.min(...bars.map(b => b.l)), mx = Math.max(...bars.map(b => b.h)), span = mx - mn || 1;
  const step = (w - pad.l - pad.r) / bars.length;
  const Y = v => pad.t + (mx - v) / span * (h - pad.t - pad.b);
  const upC = cssVar('--up'), dnC = cssVar('--down');
  let body = '';
  bars.forEach((b, i) => {
    const cx = pad.l + step * (i + 0.5), up = b.c >= b.o, col = up ? upC : dnC;
    const top = Y(Math.max(b.o, b.c)), bot = Y(Math.min(b.o, b.c)), bh = Math.max(1.5, bot - top);
    body += `<line x1="${cx.toFixed(1)}" y1="${Y(b.h).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${Y(b.l).toFixed(1)}" stroke="${col}" stroke-width="1.3"/>`;
    body += `<rect x="${(cx - step * 0.32).toFixed(1)}" y="${top.toFixed(1)}" width="${Math.max(2, step * 0.64).toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" rx="1"/>`;
  });
  // MA5 & MA10
  const maLine = (n, col) => {
    let d = '';
    for (let i = n - 1; i < bars.length; i++) {
      const m = bars.slice(i - n + 1, i + 1).reduce((a, x) => a + x.c, 0) / n;
      d += `${d ? 'L' : 'M'}${(pad.l + step * (i + 0.5)).toFixed(1)},${Y(m).toFixed(1)} `;
    }
    return d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.5"/>` : '';
  };
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="近 20 日 K 線">${body}${maLine(5, '#c69137')}${maLine(10, '#9b8bc0')}</svg>`;
}

export function renderBarChart(el, items, { height = 175, unit = '', diverging = true } = {}) {
  if (!el || !items || !items.length) return;
  const w = 680, h = height, pad = { l: 54, r: 12, t: 16, b: 24 };
  const vals = items.map(x => x.value || 0);
  const mx = Math.max(1, ...vals.map(Math.abs));
  const upC = cssVar('--up'), dnC = cssVar('--down');
  const zeroY = diverging ? pad.t + (h - pad.t - pad.b) / 2 : h - pad.b;
  const scaleH = diverging ? (h - pad.t - pad.b) / 2 - 4 : (h - pad.t - pad.b) - 4;
  const step = (w - pad.l - pad.r) / items.length;
  let svg = `<svg viewBox="0 0 ${w} ${h}">`;
  svg += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${zeroY.toFixed(1)}" y2="${zeroY.toFixed(1)}" stroke="var(--line-strong)"/>`;
  svg += `<text x="${pad.l - 6}" y="${pad.t + 6}" text-anchor="end" font-size="10" fill="var(--muted)">+${fmtNum(mx, 0)}${unit}</text>`;
  if (diverging) svg += `<text x="${pad.l - 6}" y="${h - pad.b}" text-anchor="end" font-size="10" fill="var(--muted)">-${fmtNum(mx, 0)}${unit}</text>`;
  items.forEach((it, i) => {
    const val = it.value || 0, bh = Math.max(1.5, Math.abs(val) / mx * scaleH);
    const x = pad.l + i * step + step * 0.16, bw = Math.max(2, step * 0.68);
    const y = val >= 0 ? zeroY - bh : zeroY;
    const col = it.color || (val >= 0 ? upC : dnC);
    svg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" rx="2"><title>${it.label}: ${fmtNum(val, 1)}${unit}</title></rect>`;
    if (items.length <= 12 || i === 0 || i === Math.floor(items.length / 2) || i === items.length - 1) {
      svg += `<text x="${(x + bw / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="9.5" fill="var(--muted)">${it.label}</text>`;
    }
  });
  svg += '</svg>';
  el.innerHTML = svg;
}

/* ===================== 專業互動式 K 線引擎 ===================== */

export const KL_OVERLAYS = [
  ['ma5', 'MA5', '#c69137'],
  ['ma10', 'MA10', '#9b8bc0'],
  ['ma20', 'MA20', '#c9788d'],
  ['ma60', 'MA60', '#488579'],
  ['ma120', 'MA120', '#6d8db5'],
  ['ema', 'EMA12/26', '#d68153'],
  ['bb', '布林通道', '#85857d'],
];

export const KL_SUBPANES = [
  ['vol', '成交量'],
  ['macd', 'MACD (12,26,9)'],
  ['kd', 'KD (9,3,3)'],
  ['rsi', 'RSI (6/14)'],
  ['adx', 'DMI / ADX (14)'],
  ['wr', '威廉 %R (14)'],
  ['atr', 'ATR (14)'],
  ['cci', 'CCI (14)'],
  ['obv', 'OBV 能量潮'],
  ['bias', '乖離率 BIAS20'],
  ['psy', '心理線 PSY12'],
];

export function mountInteractiveKline(root, rawBars, state, onChange) {
  if (!root || !rawBars || !rawBars.length) return;
  const st = state;
  const agg = aggregateBars(rawBars, st.tf);
  const fullInd = calcAllIndicators(agg);
  const rangeCount = { '1M': 22, '3M': 66, '6M': 130, '1Y': 242, 'ALL': agg.length }[st.range] || 130;
  const startIdx = Math.max(0, agg.length - rangeCount);
  const visBars = agg.slice(startIdx);
  const n = visBars.length;

  const ovChips = KL_OVERLAYS.map(([k, lbl, col]) =>
    `<button class="chip-btn ${st.ovs.includes(k) ? 'on' : ''}" data-ov="${k}" style="${st.ovs.includes(k) ? `background:${col}` : ''}">${lbl}</button>`
  ).join('');

  const subOpts = KL_SUBPANES.filter(([k]) => !st.subs.includes(k))
    .map(([k, lbl]) => `<option value="${k}">+ 新增副圖：${lbl}</option>`).join('');

  root.innerHTML = `
    <div class="kline-wrap">
      <div class="kline-toolbar">
        <div class="chip-group">
          <div class="tabs">
            ${[['d', '日K'], ['w', '週K'], ['m', '月K']].map(([k, l]) => `<button class="${st.tf === k ? 'on' : ''}" data-tf="${k}">${l}</button>`).join('')}
          </div>
          <div class="tabs">
            ${['1M', '3M', '6M', '1Y', 'ALL'].map(r => `<button class="${st.range === r ? 'on' : ''}" data-rng="${r}">${r}</button>`).join('')}
          </div>
          <button class="chip-btn ${st.log ? 'on' : ''}" data-log="1">對數座標</button>
        </div>
        <div class="chip-group">
          ${ovChips}
          ${st.subs.length < 3 ? `<select id="kl-add-sub" style="width:auto;min-height:30px;padding:4px 8px;font-size:11px"><option value="">＋ 副圖 (${st.subs.length}/3)</option>${subOpts}</select>` : ''}
        </div>
      </div>
      <div class="kline-hud" id="kl-hud"></div>
      <div id="kl-svg-host" style="position:relative"></div>
    </div>
  `;

  // Bind toolbar events
  root.querySelectorAll('[data-tf]').forEach(b => b.onclick = () => { st.tf = b.dataset.tf; onChange?.(); mountInteractiveKline(root, rawBars, st, onChange); });
  root.querySelectorAll('[data-rng]').forEach(b => b.onclick = () => { st.range = b.dataset.rng; onChange?.(); mountInteractiveKline(root, rawBars, st, onChange); });
  const logBtn = root.querySelector('[data-log]');
  if (logBtn) logBtn.onclick = () => { st.log = !st.log; onChange?.(); mountInteractiveKline(root, rawBars, st, onChange); };
  root.querySelectorAll('[data-ov]').forEach(b => b.onclick = () => {
    const k = b.dataset.ov, i = st.ovs.indexOf(k);
    if (i >= 0) st.ovs.splice(i, 1); else st.ovs.push(k);
    onChange?.(); mountInteractiveKline(root, rawBars, st, onChange);
  });
  const addSel = root.querySelector('#kl-add-sub');
  if (addSel) addSel.onchange = () => {
    if (addSel.value && !st.subs.includes(addSel.value) && st.subs.length < 3) {
      st.subs.push(addSel.value); onChange?.(); mountInteractiveKline(root, rawBars, st, onChange);
    }
  };

  // Layout geometry
  const W = 900, padL = 56, padR = 56, mainTop = 14, mainH = 260, subH = 92, subGap = 24;
  const totalH = mainTop + mainH + st.subs.length * (subH + subGap) + 28;
  const plotW = W - padL - padR;
  const step = plotW / Math.max(1, n);
  const X = i => padL + step * (i + 0.5);

  const upC = cssVar('--up'), dnC = cssVar('--down');
  const mapVal = v => st.log ? Math.log(Math.max(0.01, v)) : v;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const gi = startIdx + i;
    lo = Math.min(lo, visBars[i].l);
    hi = Math.max(hi, visBars[i].h);
    if (st.ovs.includes('bb') && fullInd.bbLo[gi]) {
      lo = Math.min(lo, fullInd.bbLo[gi]);
      hi = Math.max(hi, fullInd.bbUp[gi]);
    }
  }
  const mLo = mapVal(lo), mHi = mapVal(hi), mSpan = (mHi - mLo) || 1;
  const pLo = mLo - mSpan * 0.06, pHi = mHi + mSpan * 0.06;
  const Y = v => mainTop + (pHi - mapVal(v)) / (pHi - pLo) * mainH;

  let svg = `<svg viewBox="0 0 ${W} ${totalH}" id="kl-svg" style="width:100%;height:auto;display:block;cursor:crosshair">`;
  // Main grid
  for (let g = 0; g <= 4; g++) {
    const frac = g / 4, yy = mainTop + frac * mainH;
    const rawV = st.log ? Math.exp(pHi - frac * (pHi - pLo)) : (pHi - frac * (pHi - pLo));
    svg += `<line x1="${padL}" x2="${W - padR}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 4"/>`;
    svg += `<text x="${W - padR + 6}" y="${(yy + 3.5).toFixed(1)}" font-size="10" fill="var(--muted)">${fmtNum(rawV, rawV >= 100 ? 0 : 2)}</text>`;
  }

  // Bollinger shading
  if (st.ovs.includes('bb')) {
    let upP = '', loP = '';
    for (let i = 0; i < n; i++) {
      const u = fullInd.bbUp[startIdx + i], l = fullInd.bbLo[startIdx + i];
      if (u != null && l != null) {
        upP += `${upP ? 'L' : 'M'}${X(i).toFixed(1)},${Y(u).toFixed(1)} `;
        loP = `${X(i).toFixed(1)},${Y(l).toFixed(1)} ` + loP;
      }
    }
    if (upP) {
      svg += `<path d="${upP} L${loP}Z" fill="var(--purple)" opacity=".08"/>`;
      svg += `<path d="${upP}" fill="none" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 3"/>`;
    }
  }

  // Candlesticks
  const bw = Math.max(1.8, Math.min(12, step * 0.66));
  for (let i = 0; i < n; i++) {
    const b = visBars[i], cx = X(i), up = b.c >= b.o, col = up ? upC : dnC;
    const top = Y(Math.max(b.o, b.c)), bot = Y(Math.min(b.o, b.c)), bh = Math.max(1.2, bot - top);
    svg += `<line x1="${cx.toFixed(1)}" y1="${Y(b.h).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${Y(b.l).toFixed(1)}" stroke="${col}" stroke-width="1.2"/>`;
    svg += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" rx="0.8"/>`;
  }

  // Moving average overlays
  const drawLine = (arr, col, width = 1.5, dashed = false) => {
    let d = '';
    for (let i = 0; i < n; i++) {
      const v = arr[startIdx + i];
      if (v != null && Number.isFinite(v)) d += `${d ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)} `;
    }
    if (d) svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${width}" ${dashed ? 'stroke-dasharray="4 3"' : ''}/>`;
  };
  const ovMap = { ma5: [fullInd.ma5, '#c69137'], ma10: [fullInd.ma10, '#9b8bc0'], ma20: [fullInd.ma20, '#c9788d'], ma60: [fullInd.ma60, '#488579'], ma120: [fullInd.ma120, '#6d8db5'] };
  for (const k of st.ovs) {
    if (ovMap[k]) drawLine(ovMap[k][0], ovMap[k][1]);
    if (k === 'ema') { drawLine(fullInd.ema12, '#d68153', 1.4, true); drawLine(fullInd.ema26, '#6d8db5', 1.4, true); }
  }

  // Sub-panes
  st.subs.forEach((sk, sIdx) => {
    const top = mainTop + mainH + subGap + sIdx * (subH + subGap);
    const title = (KL_SUBPANES.find(x => x[0] === sk) || [sk, sk])[1];
    svg += `<rect x="${padL}" y="${top}" width="${plotW}" height="${subH}" fill="var(--soft)" opacity=".35" rx="6"/>`;
    svg += `<text x="${padL + 6}" y="${top - 5}" font-size="10.5" font-weight="700" fill="var(--ink-2)">${title}</text>`;
    const sLine = (arr, mn, mx, col, w = 1.5) => {
      let d = '';
      const sp = (mx - mn) || 1;
      for (let i = 0; i < n; i++) {
        const val = arr[startIdx + i];
        if (val != null && Number.isFinite(val)) d += `${d ? 'L' : 'M'}${X(i).toFixed(1)},${(top + subH - 6 - (val - mn) / sp * (subH - 12)).toFixed(1)} `;
      }
      if (d) svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
    };
    const minMax = (...arrs) => {
      let a = Infinity, b = -Infinity;
      for (const arr of arrs) for (let i = 0; i < n; i++) { const v = arr[startIdx + i]; if (v != null && Number.isFinite(v)) { if (v < a) a = v; if (v > b) b = v; } }
      return a < b ? [a, b] : [0, 1];
    };

    if (sk === 'vol') {
      const mxV = Math.max(1, ...visBars.map(b => b.v || 0));
      for (let i = 0; i < n; i++) {
        const b = visBars[i], vh = (b.v || 0) / mxV * (subH - 10);
        svg += `<rect x="${(X(i) - bw / 2).toFixed(1)}" y="${(top + subH - vh).toFixed(1)}" width="${bw.toFixed(1)}" height="${vh.toFixed(1)}" fill="${b.c >= b.o ? upC : dnC}" opacity=".75"/>`;
      }
      svg += `<text x="${W - padR + 6}" y="${top + 12}" font-size="9.5" fill="var(--muted)">${fmtInt(mxV)} 張</text>`;
    } else if (sk === 'macd') {
      const [mn, mx] = minMax(fullInd.dif, fullInd.dea, fullInd.osc);
      const absM = Math.max(Math.abs(mn), Math.abs(mx), 0.01);
      const mid = top + subH / 2;
      svg += `<line x1="${padL}" x2="${W - padR}" y1="${mid}" y2="${mid}" stroke="var(--line-strong)"/>`;
      for (let i = 0; i < n; i++) {
        const o = fullInd.osc[startIdx + i] || 0, oh = Math.abs(o) / absM * (subH / 2 - 6);
        svg += `<rect x="${(X(i) - bw / 2).toFixed(1)}" y="${(o >= 0 ? mid - oh : mid).toFixed(1)}" width="${bw.toFixed(1)}" height="${oh.toFixed(1)}" fill="${o >= 0 ? upC : dnC}" opacity=".65"/>`;
      }
      sLine(fullInd.dif, -absM, absM, '#c69137');
      sLine(fullInd.dea, -absM, absM, '#9b8bc0');
    } else if (sk === 'kd') {
      [20, 50, 80].forEach(lv => {
        const yy = top + subH - 6 - (lv / 100) * (subH - 12);
        svg += `<line x1="${padL}" x2="${W - padR}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="var(--line)" stroke-dasharray="2 3"/>`;
      });
      sLine(fullInd.K, 0, 100, '#c9788d');
      sLine(fullInd.D, 0, 100, '#488579');
      svg += `<text x="${W - padR + 6}" y="${top + 14}" font-size="9.5" fill="var(--muted)">80 / 20</text>`;
    } else if (sk === 'rsi') {
      [30, 50, 70].forEach(lv => {
        const yy = top + subH - 6 - (lv / 100) * (subH - 12);
        svg += `<line x1="${padL}" x2="${W - padR}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="var(--line)" stroke-dasharray="2 3"/>`;
      });
      sLine(fullInd.rsi14, 0, 100, '#9b8bc0', 1.6);
      sLine(fullInd.rsi6, 0, 100, '#c69137', 1.2);
    } else if (sk === 'adx') {
      sLine(fullInd.adx14, 0, 65, '#c9788d', 1.8);
      sLine(fullInd.pdi, 0, 65, upC, 1.2);
      sLine(fullInd.mdi, 0, 65, dnC, 1.2);
    } else if (sk === 'wr') {
      sLine(fullInd.wr14, -100, 0, '#488579', 1.6);
    } else if (sk === 'atr') {
      const [mn, mx] = minMax(fullInd.atr14);
      sLine(fullInd.atr14, mn, mx, '#c69137', 1.6);
    } else if (sk === 'cci') {
      const [mn, mx] = minMax(fullInd.cci14);
      sLine(fullInd.cci14, Math.min(mn, -120), Math.max(mx, 120), '#9b8bc0', 1.6);
    } else if (sk === 'obv') {
      const [mn, mx] = minMax(fullInd.obv);
      sLine(fullInd.obv, mn, mx, '#488579', 1.6);
    } else if (sk === 'bias') {
      const [mn, mx] = minMax(fullInd.bias20);
      const a = Math.max(Math.abs(mn), Math.abs(mx), 5);
      sLine(fullInd.bias20, -a, a, '#c9788d', 1.6);
    } else if (sk === 'psy') {
      sLine(fullInd.psy12, 0, 100, '#6d8db5', 1.6);
    }
  });

  // Date ticks
  const xTicks = [...new Set([0, Math.floor(n * 0.25), Math.floor(n * 0.5), Math.floor(n * 0.75), n - 1])];
  for (const idx of xTicks) {
    if (visBars[idx]) svg += `<text x="${X(idx).toFixed(1)}" y="${totalH - 6}" text-anchor="middle" font-size="10" fill="var(--muted)">${visBars[idx].d}</text>`;
  }

  // Crosshair line
  svg += `<line id="kl-cross" x1="0" x2="0" y1="${mainTop}" y2="${totalH - 20}" stroke="var(--rose)" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>`;
  svg += '</svg>';

  // Sub-pane remove controls
  const subBar = st.subs.length ? `<div class="chip-group" style="margin-top:6px"><span class="card-sub">已開啟副圖：</span>${st.subs.map((k, idx) => {
    const lbl = (KL_SUBPANES.find(x => x[0] === k) || [k, k])[1];
    return `<button class="chip-btn" data-delsub="${idx}" title="移除此副圖">${lbl} ✕</button>`;
  }).join('')}</div>` : '';

  const host = root.querySelector('#kl-svg-host');
  host.innerHTML = svg + subBar;
  host.querySelectorAll('[data-delsub]').forEach(b => b.onclick = () => {
    st.subs.splice(Number(b.dataset.delsub), 1);
    onChange?.(); mountInteractiveKline(root, rawBars, st, onChange);
  });

  // HUD updater
  const hud = root.querySelector('#kl-hud');
  const showIdx = idx => {
    const i = Math.max(0, Math.min(n - 1, idx)), gi = startIdx + i, b = visBars[i];
    const prev = gi > 0 ? agg[gi - 1].c : b.o;
    const chg = prev ? (b.c / prev - 1) * 100 : 0;
    const cls = chg > 0 ? 'up' : chg < 0 ? 'down' : 'flat';
    const parts = [
      `<b>${b.d}</b>`,
      `開 <b>${fmtNum(b.o)}</b>`,
      `高 <b>${fmtNum(b.h)}</b>`,
      `低 <b>${fmtNum(b.l)}</b>`,
      `收 <b class="${cls}">${fmtNum(b.c)} (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)</b>`,
      `量 <b>${fmtInt(b.v)} 張</b>`,
    ];
    if (st.ovs.includes('ma5') && fullInd.ma5[gi]) parts.push(`<span style="color:#c69137">MA5 ${fmtNum(fullInd.ma5[gi])}</span>`);
    if (st.ovs.includes('ma20') && fullInd.ma20[gi]) parts.push(`<span style="color:#c9788d">MA20 ${fmtNum(fullInd.ma20[gi])}</span>`);
    if (st.ovs.includes('ma60') && fullInd.ma60[gi]) parts.push(`<span style="color:#488579">MA60 ${fmtNum(fullInd.ma60[gi])}</span>`);
    if (st.subs.includes('rsi') && fullInd.rsi14[gi] != null) parts.push(`RSI14 <b>${fullInd.rsi14[gi].toFixed(1)}</b>`);
    if (st.subs.includes('kd') && fullInd.K[gi] != null) parts.push(`K/D <b>${fullInd.K[gi].toFixed(1)}/${fullInd.D[gi].toFixed(1)}</b>`);
    if (st.subs.includes('macd')) parts.push(`MACD <b>${fullInd.osc[gi].toFixed(2)}</b>`);
    hud.innerHTML = parts.join(' · ');
  };
  showIdx(n - 1);

  const svgEl = host.querySelector('#kl-svg');
  const cross = host.querySelector('#kl-cross');
  svgEl.onmousemove = e => {
    const rect = svgEl.getBoundingClientRect();
    const sx = (e.clientX - rect.left) / rect.width * W;
    const idx = Math.round((sx - padL) / step - 0.5);
    if (idx >= 0 && idx < n) {
      cross.setAttribute('x1', X(idx).toFixed(1));
      cross.setAttribute('x2', X(idx).toFixed(1));
      cross.setAttribute('visibility', 'visible');
      showIdx(idx);
    }
  };
  svgEl.onmouseleave = () => { cross.setAttribute('visibility', 'hidden'); showIdx(n - 1); };
}

/* ===================== 旗艦市場視覺化引擎（直方圖 / Treemap / 泡泡 / 五線譜 / 雷達 / 河流 / PK疊圖） ===================== */

function heatColor(pct, maxAbs = 14) {
  const isUs = document.documentElement.dataset.color === 'us';
  const isDark = document.documentElement.dataset.theme === 'dark';
  const v = Number(pct) || 0;
  if (Math.abs(v) < 0.05) return isDark ? '#3a3538' : '#e7e2da';
  const t = Math.min(1, Math.abs(v) / maxAbs);
  const upIsGreen = isUs;
  const useRed = v > 0 ? !upIsGreen : upIsGreen;
  // Soft editorial Wait-Duck heat ramp (pale coral -> deep rose/red; pale sage -> deep forest green)
  if (useRed) {
    const r = Math.round(isDark ? (95 + t * 135) : (247 - t * 38));
    const g = Math.round(isDark ? (46 + (1 - t) * 24) : (214 - t * 145));
    const b = Math.round(isDark ? (52 + (1 - t) * 24) : (216 - t * 138));
    return `rgb(${r},${g},${b})`;
  } else {
    const r = Math.round(isDark ? (42 + (1 - t) * 25) : (216 - t * 146));
    const g = Math.round(isDark ? (88 + t * 88) : (234 - t * 92));
    const b = Math.round(isDark ? (72 + t * 44) : (210 - t * 124));
    return `rgb(${r},${g},${b})`;
  }
}

function heatTextColor(pct, maxAbs = 14) {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const t = Math.min(1, Math.abs(Number(pct) || 0) / maxAbs);
  if (isDark) return '#f7f3ed';
  return t >= 0.42 ? '#ffffff' : '#2f292c';
}

export function renderHistogram11(el, data, onBucketClick, { compact = false } = {}) {
  if (!el || !data || !data.buckets) return;
  const upC = cssVar('--up'), dnC = cssVar('--down');
  const maxCnt = Math.max(1, ...data.buckets.map(b => b.count));
  const H = compact ? 132 : 168;
  const W = 680;
  const padL = 12, padR = 12, padT = 24, padB = 26;
  const step = (W - padL - padR) / data.buckets.length;
  const barW = step * 0.76;
  const chartH = H - padT - padB;

  let barsSvg = '';
  data.buckets.forEach((b, i) => {
    const bh = Math.max(b.count > 0 ? 5 : 2, (b.count / maxCnt) * chartH);
    const x = padL + i * step + (step - barW) / 2;
    const y = padT + chartH - bh;
    const col = b.dir === 'up' ? upC : (b.dir === 'down' ? dnC : '#9b9690');
    const active = data.activeBucket === b.key;
    const op = data.activeBucket && !active ? '0.38' : '0.92';
    barsSvg += `
      <g class="hist-col" data-bkey="${b.key}" style="cursor:pointer">
        <rect x="${(x - 3).toFixed(1)}" y="${padT - 18}" width="${(barW + 6).toFixed(1)}" height="${(chartH + 40).toFixed(1)}" fill="transparent"/>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${col}" opacity="${op}" ${active ? 'stroke="var(--ink)" stroke-width="2.2"' : ''}/>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" font-size="${compact ? 10 : 11}" font-weight="${active ? 800 : 700}" fill="var(--ink-2)">${b.count}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="${compact ? 9.5 : 10.5}" font-weight="${active ? 800 : 600}" fill="${active ? 'var(--ink)' : 'var(--muted)'}">${b.label}</text>
      </g>`;
  });

  const totUD = Math.max(1, (data.upCount || 0) + (data.downCount || 0));
  const dnPct = ((data.downCount || 0) / totUD * 100).toFixed(1);
  const upPct = ((data.upCount || 0) / totUD * 100).toFixed(1);

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">${barsSvg}</svg>
    <div style="margin-top:4px">
      <div style="height:6px;border-radius:999px;overflow:hidden;display:flex;background:var(--soft-2)">
        <div style="width:${dnPct}%;background:var(--down)"></div>
        <div style="width:${upPct}%;background:var(--up)"></div>
      </div>
      <div class="row-between" style="margin-top:6px;font-size:12px;font-weight:700">
        <span class="down">下跌：${fmtInt(data.downCount)} 家</span>
        ${data.activeBucket ? `<button class="chip-btn on" data-clear-bkt="1" style="padding:2px 9px;font-size:11px">清除區間篩選 ✕</button>` : `<span class="card-sub" style="font-size:11px">點擊上方任一柱狀可即時篩選該漲跌區間</span>`}
        <span class="up">上漲：${fmtInt(data.upCount)} 家</span>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-bkey]').forEach(g => {
    g.onclick = () => onBucketClick?.(g.dataset.bkey === data.activeBucket ? '' : g.dataset.bkey);
  });
  const clr = el.querySelector('[data-clear-bkt]');
  if (clr) clr.onclick = () => onBucketClick?.('');
}

/* Squarified Treemap layout (Bruls-Huizing-van Wijk) */
function squarifyLayout(items, x, y, w, h) {
  const valid = items.filter(it => it.value > 0).sort((a, b) => b.value - a.value);
  const total = valid.reduce((a, b) => a + b.value, 0);
  if (!valid.length || total <= 0 || w <= 1 || h <= 1) return [];
  const scale = (w * h) / total;
  const scaled = valid.map(it => ({ ...it, area: it.value * scale }));
  const rects = [];

  const worst = (row, side) => {
    const s = row.reduce((a, b) => a + b.area, 0);
    const mx = Math.max(...row.map(r => r.area));
    const mn = Math.min(...row.map(r => r.area));
    if (!s || !mn || !side) return Infinity;
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };

  let rx = x, ry = y, rw = w, rh = h;
  let i = 0;
  while (i < scaled.length) {
    const horiz = rw >= rh;
    const side = horiz ? rh : rw;
    const row = [scaled[i++]];
    while (i < scaled.length) {
      const next = [...row, scaled[i]];
      if (worst(next, side) <= worst(row, side)) {
        row.push(scaled[i++]);
      } else {
        break;
      }
    }
    const rowArea = row.reduce((a, b) => a + b.area, 0);
    const thick = rowArea / Math.max(side, 0.001);
    let offset = 0;
    for (const item of row) {
      const len = item.area / Math.max(thick, 0.001);
      if (horiz) {
        rects.push({ ...item, x: rx, y: ry + offset, w: thick, h: len });
      } else {
        rects.push({ ...item, x: rx + offset, y: ry, w: len, h: thick });
      }
      offset += len;
    }
    if (horiz) { rx += thick; rw = Math.max(0, rw - thick); }
    else { ry += thick; rh = Math.max(0, rh - thick); }
  }
  return rects;
}

export function renderSquarifiedTreemap(el, sectors, { mode = 'sector', maxScale = 16, onPickStock } = {}) {
  if (!el || !sectors || !sectors.length) {
    if (el) el.innerHTML = '<div class="card-sub" style="padding:40px;text-align:center">此篩選條件下無熱力圖資料</div>';
    return;
  }
  const W = 1040, H = 560;
  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;border-radius:12px;overflow:hidden;background:var(--line)">`;

  const renderTile = (t) => {
    const bg = heatColor(t.chg, maxScale);
    const fg = heatTextColor(t.chg, maxScale);
    const area = t.w * t.h;
    const chgStr = `${t.chg >= 0 ? '+' : ''}${Number(t.chg).toFixed(2)}%`;
    let label = '';
    if (t.w >= 110 && t.h >= 66) {
      const fs = Math.min(28, Math.max(13, Math.sqrt(area) / 7.5));
      label = `
        <text x="${(t.x + t.w / 2).toFixed(1)}" y="${(t.y + t.h / 2 - fs * 0.18).toFixed(1)}" text-anchor="middle" font-size="${fs.toFixed(1)}" font-weight="800" fill="${fg}">${t.name}</text>
        <text x="${(t.x + t.w / 2).toFixed(1)}" y="${(t.y + t.h / 2 + fs * 0.95).toFixed(1)}" text-anchor="middle" font-size="${Math.max(11, fs * 0.62).toFixed(1)}" font-weight="700" fill="${fg}" opacity=".92">${chgStr}</text>`;
    } else if (t.w >= 54 && t.h >= 34) {
      const fs = Math.min(13, Math.max(9.5, t.w / 6.2));
      const nm = t.name.length > 5 ? t.name.slice(0, 4) + '…' : t.name;
      label = `
        <text x="${(t.x + t.w / 2).toFixed(1)}" y="${(t.y + t.h / 2 - 1).toFixed(1)}" text-anchor="middle" font-size="${fs.toFixed(1)}" font-weight="750" fill="${fg}">${nm}</text>
        <text x="${(t.x + t.w / 2).toFixed(1)}" y="${(t.y + t.h / 2 + 11).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="650" fill="${fg}" opacity=".9">${chgStr}</text>`;
    } else if (t.w >= 30 && t.h >= 18) {
      label = `<text x="${(t.x + t.w / 2).toFixed(1)}" y="${(t.y + t.h / 2 + 3).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${fg}">${t.name.slice(0, 3)}</text>`;
    }
    return `
      <g class="tm-tile" data-tmcode="${t.code}" style="cursor:pointer">
        <rect x="${(t.x + 0.8).toFixed(1)}" y="${(t.y + 0.8).toFixed(1)}" width="${Math.max(0.5, t.w - 1.6).toFixed(1)}" height="${Math.max(0.5, t.h - 1.6).toFixed(1)}" fill="${bg}" rx="2"/>
        ${label}
        <title>${t.name} (${t.code})｜${t.industry}｜收盤 ${fmtNum(t.close)}｜漲跌幅 ${chgStr}</title>
      </g>`;
  };

  if (mode === 'stock') {
    const flat = sectors.flatMap(s => s.children).sort((a, b) => b.value - a.value).slice(0, 90);
    const rects = squarifyLayout(flat, 0, 0, W, H);
    rects.forEach(t => { svg += renderTile(t); });
  } else {
    const secRects = squarifyLayout(sectors, 0, 0, W, H);
    secRects.forEach(sr => {
      const hdrH = (sr.h >= 46 && sr.w >= 72) ? 18 : 0;
      svg += `<rect x="${(sr.x + 1).toFixed(1)}" y="${(sr.y + 1).toFixed(1)}" width="${Math.max(1, sr.w - 2).toFixed(1)}" height="${Math.max(1, sr.h - 2).toFixed(1)}" fill="var(--surface)" stroke="var(--bg)" stroke-width="2" rx="3"/>`;
      if (hdrH) {
        const title = `${sr.sector} (${sr.avgChg >= 0 ? '+' : ''}${sr.avgChg}%)`;
        const maxChars = Math.max(4, Math.floor((sr.w - 10) / 8.5));
        const clipped = title.length > maxChars ? title.slice(0, maxChars - 1) + '…' : title;
        svg += `<text x="${(sr.x + 6).toFixed(1)}" y="${(sr.y + 13.5).toFixed(1)}" font-size="10.5" font-weight="800" fill="var(--ink-2)">${clipped}</text>`;
      }
      const inner = squarifyLayout(sr.children || [], sr.x + 2, sr.y + hdrH + 1, Math.max(1, sr.w - 4), Math.max(1, sr.h - hdrH - 3));
      inner.forEach(t => { svg += renderTile(t); });
    });
  }

  svg += '</svg>';
  // Heat scale legend bar
  const stops = [-maxScale, -maxScale * 0.65, -maxScale * 0.35, 0, maxScale * 0.35, maxScale * 0.65, maxScale];
  const legend = `
    <div class="row-between" style="margin-top:8px;flex-wrap:wrap;gap:8px">
      <div style="display:flex;align-items:center;gap:2px;font-size:10.5px;font-weight:700">
        ${stops.map(s => `<span style="background:${heatColor(s, maxScale)};color:${heatTextColor(s, maxScale)};padding:2px 7px;border-radius:4px">${s > 0 ? '+' : ''}${Math.round(s)}%</span>`).join('')}
      </div>
      <span class="card-sub">面積代表權重／成交額 · 點擊任一個股方塊開啟深度研究</span>
    </div>`;
  el.innerHTML = svg + legend;
  el.querySelectorAll('[data-tmcode]').forEach(g => {
    g.onclick = () => onPickStock?.(g.dataset.tmcode);
  });
}

export function renderMotionBubbleChart(el, themes, frameIdx, { logX = false, visibleSet = null, onPickTheme } = {}) {
  if (!el || !themes || !themes.length) return;
  const W = 820, H = 400, pad = { l: 58, r: 28, t: 24, b: 38 };
  const list = themes.filter(t => !visibleSet || visibleSet.has(t.name));
  const pts = list.map(t => {
    const f = t.frames[Math.min(frameIdx, t.frames.length - 1)] || t.frames[t.frames.length - 1];
    return { ...t, curRet: f.ret60, curTv: f.tv60Yi, curMcap: f.mcapYi };
  });

  const allTv = themes.flatMap(t => t.frames.map(f => f.tv60Yi));
  const allRet = themes.flatMap(t => t.frames.map(f => f.ret60));
  const minTv = Math.max(300, Math.min(...allTv) * 0.85), maxTv = Math.max(...allTv) * 1.12;
  const minR = Math.min(-12, Math.floor(Math.min(...allRet) / 5) * 5 - 3);
  const maxR = Math.max(18, Math.ceil(Math.max(...allRet) / 5) * 5 + 3);
  const maxMcap = Math.max(1, ...themes.map(t => t.mcapYi));

  const mapX = v => logX ? Math.log10(Math.max(100, v)) : v;
  const x0 = mapX(minTv), x1 = mapX(maxTv);
  const X = v => pad.l + (mapX(v) - x0) / Math.max(0.001, x1 - x0) * (W - pad.l - pad.r);
  const Y = v => pad.t + (maxR - v) / Math.max(1, maxR - minR) * (H - pad.t - pad.b);
  const R = m => 16 + Math.sqrt(m / maxMcap) * 32;

  const fmtTv = yi => yi >= 10000 ? (yi / 10000).toFixed(1) + '兆' : Math.round(yi / 1000 * 10) / 10 + '千億';

  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">`;
  // Y gridlines
  for (let v = Math.ceil(minR / 5) * 5; v <= maxR; v += 5) {
    const yy = Y(v);
    const isZero = v === 0;
    svg += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="${isZero ? 'var(--ink-2)' : 'var(--line)'}" ${isZero ? 'stroke-dasharray="4 3" opacity=".55"' : 'stroke-dasharray="2 4"'}/>`;
    svg += `<text x="${pad.l - 8}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--muted)">${v > 0 ? '+' : ''}${v}%</text>`;
  }
  // X gridlines
  for (let k = 0; k <= 4; k++) {
    const rawV = logX ? Math.pow(10, x0 + (x1 - x0) * k / 4) : (minTv + (maxTv - minTv) * k / 4);
    const xx = X(rawV);
    svg += `<line x1="${xx.toFixed(1)}" x2="${xx.toFixed(1)}" y1="${pad.t}" y2="${H - pad.b}" stroke="var(--line)" stroke-dasharray="2 4"/>`;
    svg += `<text x="${xx.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="10.5" fill="var(--muted)">${fmtTv(rawV)}</text>`;
  }
  svg += `<text x="16" y="${H / 2}" transform="rotate(-90 16 ${H / 2})" text-anchor="middle" font-size="11" font-weight="700" fill="var(--muted)">近 60 日報酬率</text>`;

  // Sort bigger bubbles behind smaller ones so labels remain clickable
  pts.sort((a, b) => b.curMcap - a.curMcap).forEach(p => {
    const cx = X(p.curTv), cy = Y(p.curRet), r = R(p.curMcap);
    const bg = heatColor(p.curRet, 18);
    const fg = heatTextColor(p.curRet, 18);
    const maxChars = r >= 34 ? 5 : r >= 25 ? 4 : 3;
    const shortNm = p.name.length > maxChars ? p.name.slice(0, maxChars) : p.name;
    svg += `
      <g class="bubble-node" data-theme="${p.name}" style="cursor:pointer">
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${bg}" fill-opacity="0.88" stroke="var(--surface)" stroke-width="2"/>
        <text x="${cx.toFixed(1)}" y="${(cy - 1).toFixed(1)}" text-anchor="middle" font-size="${r > 32 ? 11.5 : 9.5}" font-weight="800" fill="${fg}">${shortNm}</text>
        <text x="${cx.toFixed(1)}" y="${(cy + 11.5).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="${fg}" opacity=".92">${p.curRet >= 0 ? '+' : ''}${p.curRet}%</text>
        <title>${p.name} (${p.count}檔)｜近60日報酬 ${p.curRet >= 0 ? '+' : ''}${p.curRet}%｜60日成交 ${fmtTv(p.curTv)}｜市值 ${fmtTv(p.curMcap)}</title>
      </g>`;
  });
  svg += '</svg>';
  el.innerHTML = svg;
  el.querySelectorAll('[data-theme]').forEach(g => {
    g.onclick = () => onPickTheme?.(g.dataset.theme);
  });
}

export function renderLohasFiveLines(el, lohas) {
  if (!el || !lohas || !lohas.valid) {
    if (el) el.innerHTML = '<div class="card-sub" style="padding:24px;text-align:center">歷史交易日不足，暫無樂活五線譜</div>';
    return;
  }
  const s = lohas.series;
  const W = 680, H = 250, pad = { l: 16, r: 78, t: 18, b: 26 };
  const allV = s.flatMap(p => [p.close, p.p2, p.m2]);
  const lo = Math.min(...allV) * 0.97, hi = Math.max(...allV) * 1.03;
  const X = i => pad.l + (W - pad.l - pad.r) * (i / Math.max(1, s.length - 1));
  const Y = v => pad.t + (hi - v) / Math.max(0.01, hi - lo) * (H - pad.t - pad.b);

  const polyArea = (topKey, botKey, fill, op = 0.14) => {
    const topPts = s.map((p, i) => `${X(i).toFixed(1)},${Y(p[topKey]).toFixed(1)}`).join(' L');
    const botPts = [...s].reverse().map((p, idx) => `${X(s.length - 1 - idx).toFixed(1)},${Y(p[botKey]).toFixed(1)}`).join(' L');
    return `<path d="M${topPts} L${botPts} Z" fill="${fill}" opacity="${op}"/>`;
  };
  const lineOf = (key, col, w = 1.5, dash = '') => {
    const d = s.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(' ');
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
  };

  const last = s[s.length - 1];
  const bands = [
    ['p2', '+2SD', '#c85046', 1.4, ''],
    ['p1', '+1SD', '#d98a5f', 1.2, '4 3'],
    ['tl', 'TL', '#c69137', 1.8, ''],
    ['m1', '-1SD', '#488579', 1.2, '4 3'],
    ['m2', '-2SD', '#2f7a53', 1.4, ''],
  ];

  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">`;
  svg += polyArea('p2', 'p1', '#c85046', 0.10);
  svg += polyArea('p1', 'm1', '#c69137', 0.07);
  svg += polyArea('m1', 'm2', '#488579', 0.11);
  bands.forEach(([k, lbl, col, w, dash]) => {
    svg += lineOf(k, col, w, dash);
    svg += `<text x="${W - pad.r + 6}" y="${(Y(last[k]) + 3.5).toFixed(1)}" font-size="10" font-weight="750" fill="${col}">${lbl} ${fmtNum(last[k], last[k] >= 100 ? 0 : 1)}</text>`;
  });
  svg += lineOf('close', 'var(--ink)', 2.4);
  svg += `<circle cx="${X(s.length - 1).toFixed(1)}" cy="${Y(last.close).toFixed(1)}" r="4" fill="var(--rose)" stroke="var(--surface)" stroke-width="1.5"/>`;
  [0, Math.floor(s.length / 2), s.length - 1].forEach(i => {
    svg += `<text x="${X(i).toFixed(1)}" y="${H - 7}" text-anchor="${i === 0 ? 'start' : i === s.length - 1 ? 'end' : 'middle'}" font-size="10" fill="var(--muted)">${s[i].date}</text>`;
  });
  svg += '</svg>';
  el.innerHTML = svg;
}

export function renderPentagonRadar(el, axes) {
  if (!el || !axes || axes.length !== 5) return;
  const W = 250, H = 228, cx = 125, cy = 118, R = 74;
  const ang = i => -Math.PI / 2 + (i * 2 * Math.PI) / 5;
  const pt = (i, lvl) => [cx + R * (lvl / 5) * Math.cos(ang(i)), cy + R * (lvl / 5) * Math.sin(ang(i))];

  let svg = `<svg viewBox="0 0 ${W} ${H}" style="max-width:250px;width:100%;margin:0 auto;display:block">`;
  [1, 2, 3, 4, 5].forEach(lv => {
    const pts = axes.map((_, i) => pt(i, lv).map(n => n.toFixed(1)).join(',')).join(' ');
    svg += `<polygon points="${pts}" fill="none" stroke="var(--line-strong)" stroke-width="${lv === 5 ? 1.2 : 0.8}" opacity="${lv === 5 ? 0.85 : 0.55}"/>`;
  });
  axes.forEach((_, i) => {
    const [x, y] = pt(i, 5);
    svg += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--line)" stroke-width="1"/>`;
  });
  const dataPts = axes.map((a, i) => pt(i, a.score).map(n => n.toFixed(1)).join(',')).join(' ');
  svg += `<polygon points="${dataPts}" fill="var(--teal)" fill-opacity="0.22" stroke="var(--teal)" stroke-width="2.2" stroke-linejoin="round"/>`;
  axes.forEach((a, i) => {
    const [vx, vy] = pt(i, a.score);
    const [lx, ly] = pt(i, 6.35);
    svg += `<circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="4" fill="var(--rose)" stroke="var(--surface)" stroke-width="1.5"/>`;
    svg += `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="800" fill="var(--ink)">${a.key} ${a.score}</text>`;
  });
  svg += '</svg>';
  el.innerHTML = svg;
}

export function renderPeRiverChart(el, peRiver) {
  if (!el || !peRiver || !peRiver.valid) {
    if (el) el.innerHTML = '<div class="card-sub" style="padding:20px;text-align:center">此標的為 ETF 或無正數本益比，不適用本益比河流圖</div>';
    return;
  }
  const s = peRiver.series, mults = peRiver.multiples;
  const W = 680, H = 230, pad = { l: 16, r: 66, t: 16, b: 26 };
  const allV = s.flatMap(p => [p.close, ...p.bands]);
  const lo = Math.min(...allV) * 0.94, hi = Math.max(...allV) * 1.04;
  const X = i => pad.l + (W - pad.l - pad.r) * (i / Math.max(1, s.length - 1));
  const Y = v => pad.t + (hi - v) / Math.max(0.01, hi - lo) * (H - pad.t - pad.b);

  const bandCols = ['#488579', '#8cb89f', '#e0b868', '#d97a6c'];
  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">`;
  for (let b = 0; b < 4; b++) {
    const topPts = s.map((p, i) => `${X(i).toFixed(1)},${Y(p.bands[b + 1]).toFixed(1)}`).join(' L');
    const botPts = [...s].reverse().map((p, idx) => `${X(s.length - 1 - idx).toFixed(1)},${Y(p.bands[b]).toFixed(1)}`).join(' L');
    svg += `<path d="M${topPts} L${botPts} Z" fill="${bandCols[b]}" opacity="0.25"/>`;
  }
  const last = s[s.length - 1];
  mults.forEach((m, idx) => {
    const d = s.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.bands[idx]).toFixed(1)}`).join(' ');
    svg += `<path d="${d}" fill="none" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="3 3"/>`;
    svg += `<text x="${W - pad.r + 6}" y="${(Y(last.bands[idx]) + 3.5).toFixed(1)}" font-size="10" font-weight="700" fill="var(--muted)">${m}x</text>`;
  });
  const priceD = s.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.close).toFixed(1)}`).join(' ');
  svg += `<path d="${priceD}" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round"/>`;
  [0, Math.floor(s.length / 2), s.length - 1].forEach(i => {
    svg += `<text x="${X(i).toFixed(1)}" y="${H - 7}" text-anchor="${i === 0 ? 'start' : i === s.length - 1 ? 'end' : 'middle'}" font-size="10" fill="var(--muted)">${s[i].date}</text>`;
  });
  svg += '</svg>';
  el.innerHTML = svg;
}

export const PK_COLORS = ['#c9788d', '#488579', '#c69137', '#9b8bc0', '#5c86b5'];

export function renderNormalizedCompareChart(el, items, rangeDays = 242) {
  if (!el || !items || !items.length) return;
  const sliced = items.map((it, idx) => {
    const arr = it.series.slice(-rangeDays);
    const base = arr[0]?.c || 1;
    return {
      code: it.code,
      name: it.name,
      color: PK_COLORS[idx % PK_COLORS.length],
      pts: arr.map(p => ({ d: p.d, pct: ((p.c / base) - 1) * 100 })),
    };
  });
  const n = Math.max(...sliced.map(s => s.pts.length));
  const allP = sliced.flatMap(s => s.pts.map(p => p.pct));
  const lo = Math.min(-2, ...allP) - 2, hi = Math.max(2, ...allP) + 2;
  const W = 820, H = 260, pad = { l: 54, r: 22, t: 18, b: 28 };
  const X = i => pad.l + (W - pad.l - pad.r) * (i / Math.max(1, n - 1));
  const Y = v => pad.t + (hi - v) / Math.max(1, hi - lo) * (H - pad.t - pad.b);

  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">`;
  for (let g = 0; g <= 4; g++) {
    const v = lo + (hi - lo) * g / 4, yy = Y(v);
    svg += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 4"/>`;
    svg += `<text x="${pad.l - 8}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--muted)">${v >= 0 ? '+' : ''}${v.toFixed(0)}%</text>`;
  }
  const y0 = Y(0);
  svg += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="var(--ink-2)" stroke-dasharray="4 3" opacity=".45"/>`;
  sliced.forEach(s => {
    const d = s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.pct).toFixed(1)}`).join(' ');
    svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    const last = s.pts[s.pts.length - 1];
    if (last) svg += `<circle cx="${X(s.pts.length - 1).toFixed(1)}" cy="${Y(last.pct).toFixed(1)}" r="3.8" fill="${s.color}"/>`;
  });
  const ref = sliced[0].pts;
  [0, Math.floor(ref.length / 2), ref.length - 1].forEach(i => {
    if (ref[i]) svg += `<text x="${X(i).toFixed(1)}" y="${H - 7}" text-anchor="${i === 0 ? 'start' : i === ref.length - 1 ? 'end' : 'middle'}" font-size="10" fill="var(--muted)">${ref[i].d}</text>`;
  });
  svg += '</svg>';

  const legend = `<div class="chip-group" style="margin-bottom:8px">${sliced.map(s => {
    const last = s.pts[s.pts.length - 1]?.pct || 0;
    return `<span class="badge" style="border-color:${s.color};color:${s.color};background:var(--surface)">● ${s.code} ${s.name} (${last >= 0 ? '+' : ''}${last.toFixed(1)}%)</span>`;
  }).join('')}</div>`;
  el.innerHTML = legend + svg;
}

/* ===================== 進階財報與機構預測圖表引擎（桑基圖 / 目標價扇形 / 共識光譜 / 行業中值條圖） ===================== */

const fmtYiShort = yi => {
  if (!Number.isFinite(yi)) return '—';
  if (Math.abs(yi) >= 10000) return `${(yi / 10000).toFixed(2)}兆`;
  return `${fmtNum(yi, yi >= 100 ? 0 : 1)}億`;
};

export function renderIncomeSankey(el, sk) {
  if (!el || !sk || !sk.valid) {
    if (el) el.innerHTML = '<div class="card-sub" style="padding:28px;text-align:center">ETF 或非一般業暫無收支構成桑基圖</div>';
    return;
  }
  const W = 640, H = 232;
  const rev = Math.max(0.01, sk.revenueYi);
  const scaleH = 148;
  const barW = 14;
  const x0 = 112, x1 = 314, x2 = 496;
  const topY = 38;

  const hRev = scaleH;
  const hCost = Math.max(10, (sk.costYi / rev) * scaleH);
  const hGross = Math.max(14, scaleH - hCost);
  const yCost = topY;
  const yGross = topY + hCost + 12;

  const grossSafe = Math.max(0.01, sk.grossYi);
  const hOpex = Math.max(8, (sk.opexYi / grossSafe) * hGross);
  const hTax = Math.max(6, (sk.taxYi / grossSafe) * hGross);
  const hNet = Math.max(10, hGross - hOpex - hTax);

  const yOpex = topY + 2;
  const yNet = yGross + 4;
  const yTax = yNet + hNet + 10;

  const ribbon = (xa, ya0, ya1, xb, yb0, yb1, col, op = 0.28) => {
    const mx = (xa + xb) / 2;
    return `<path d="M${xa},${ya0.toFixed(1)} C${mx},${ya0.toFixed(1)} ${mx},${yb0.toFixed(1)} ${xb},${yb0.toFixed(1)} L${xb},${yb1.toFixed(1)} C${mx},${yb1.toFixed(1)} ${mx},${ya1.toFixed(1)} ${xa},${ya1.toFixed(1)} Z" fill="${col}" opacity="${op}"/>`;
  };

  // Flow split points on Col 0 (Revenue) -> Cost (top), Gross (bottom)
  const r0CostEnd = topY + (hCost / (hCost + hGross)) * hRev;
  // Flow split points on Col 1 (Gross) -> Opex (top), Net (mid), Tax (bot)
  const totG = hOpex + hNet + hTax;
  const g1 = yGross + (hOpex / totG) * hGross;
  const g2 = g1 + (hNet / totG) * hGross;

  const svg = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
      <!-- Legend -->
      <circle cx="18" cy="14" r="4" fill="#d49a3a"/><text x="27" y="18" font-size="11" fill="var(--muted)">收入</text>
      <circle cx="68" cy="14" r="4" fill="#7c9cc4"/><text x="77" y="18" font-size="11" fill="var(--muted)">成本與費用</text>
      <circle cx="152" cy="14" r="4" fill="#c9788d"/><text x="161" y="18" font-size="11" fill="var(--muted)">毛利與淨利</text>
      <text x="${W - 10}" y="18" text-anchor="end" font-size="10.5" fill="var(--muted)">證交所財報 ${sk.period}</text>

      <!-- Ribbons Col 0 -> Col 1 -->
      ${ribbon(x0 + barW, topY, r0CostEnd, x1, yCost, yCost + hCost, '#7c9cc4', 0.26)}
      ${ribbon(x0 + barW, r0CostEnd, topY + hRev, x1, yGross, yGross + hGross, '#c9788d', 0.28)}

      <!-- Ribbons Col 1 (Gross) -> Col 2 -->
      ${ribbon(x1 + barW, yGross, g1, x2, yOpex, yOpex + hOpex, '#7c9cc4', 0.24)}
      ${ribbon(x1 + barW, g1, g2, x2, yNet, yNet + hNet, '#c84b61', 0.30)}
      ${ribbon(x1 + barW, g2, yGross + hGross, x2, yTax, yTax + hTax, '#a39d92', 0.24)}

      <!-- Nodes -->
      <rect x="${x0}" y="${topY}" width="${barW}" height="${hRev}" rx="3" fill="#d49a3a"/>
      <rect x="${x1}" y="${yCost}" width="${barW}" height="${hCost}" rx="3" fill="#7c9cc4"/>
      <rect x="${x1}" y="${yGross}" width="${barW}" height="${hGross}" rx="3" fill="#c9788d"/>
      <rect x="${x2}" y="${yOpex}" width="${barW}" height="${hOpex}" rx="3" fill="#7c9cc4"/>
      <rect x="${x2}" y="${yNet}" width="${barW}" height="${hNet}" rx="3" fill="#c84b61"/>
      <rect x="${x2}" y="${yTax}" width="${barW}" height="${hTax}" rx="3" fill="#a39d92"/>

      <!-- Left Labels (Revenue) -->
      <text x="${x0 - 8}" y="${topY + hRev / 2 - 10}" text-anchor="end" font-size="12" font-weight="800" fill="var(--ink)">營業收入</text>
      <text x="${x0 - 8}" y="${topY + hRev / 2 + 6}" text-anchor="end" font-size="12" font-weight="800" fill="#c69137">${fmtYiShort(sk.revenueYi)}</text>
      <text x="${x0 - 8}" y="${topY + hRev / 2 + 21}" text-anchor="end" font-size="10.5" font-weight="700" fill="${sk.revYoY >= 0 ? 'var(--up)' : 'var(--down)'}">YoY ${sk.revYoY >= 0 ? '+' : ''}${sk.revYoY}%</text>

      <!-- Mid Labels (Cost & Gross) -->
      <text x="${x1 + barW + 8}" y="${yCost + hCost / 2 - 2}" font-size="11" font-weight="750" fill="var(--ink)">營業成本</text>
      <text x="${x1 + barW + 8}" y="${yCost + hCost / 2 + 12}" font-size="10.5" fill="#5b7fa8" font-weight="700">${fmtYiShort(sk.costYi)} (${sk.costPct}%)</text>

      <text x="${x1 + barW + 8}" y="${yGross + hGross / 2 - 2}" font-size="11" font-weight="750" fill="var(--ink)">營業毛利</text>
      <text x="${x1 + barW + 8}" y="${yGross + hGross / 2 + 12}" font-size="10.5" fill="var(--rose-dark)" font-weight="700">${fmtYiShort(sk.grossYi)} (${sk.grossPct}%)</text>

      <!-- Right Labels (Opex, Net Profit, Tax) -->
      <text x="${x2 + barW + 8}" y="${yOpex + hOpex / 2 + 2}" font-size="10.5" font-weight="700" fill="var(--ink-2)">營業費用 ${fmtYiShort(sk.opexYi)} (${sk.opexPct}%)</text>
      <text x="${x2 + barW + 8}" y="${yNet + hNet / 2 - 2}" font-size="11.5" font-weight="800" fill="var(--ink)">估計淨利</text>
      <text x="${x2 + barW + 8}" y="${yNet + hNet / 2 + 12}" font-size="11" font-weight="800" fill="var(--up)">${fmtYiShort(sk.netYi)} (${sk.netPct}%)</text>
      <text x="${x2 + barW + 8}" y="${Math.min(H - 6, yTax + hTax / 2 + 4)}" font-size="10" fill="var(--muted)">稅費與其他 ${fmtYiShort(sk.taxYi)}</text>
    </svg>`;
  el.innerHTML = svg;
}

export function renderTargetForecastFan(el, tf) {
  if (!el || !tf || !tf.history || !tf.history.length) return;
  const W = 620, H = 220, pad = { l: 50, r: 108, t: 18, b: 26 };
  const hist = tf.history;
  const vals = [...hist.map(p => p.c), tf.high, tf.mean, tf.low];
  const lo = Math.min(...vals) * 0.94, hi = Math.max(...vals) * 1.05;
  const splitX = pad.l + (W - pad.l - pad.r) * 0.72;
  const endX = W - pad.r;
  const Xh = i => pad.l + (splitX - pad.l) * (i / Math.max(1, hist.length - 1));
  const Y = v => pad.t + (hi - v) / Math.max(0.01, hi - lo) * (H - pad.t - pad.b);

  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">`;
  for (let g = 0; g <= 3; g++) {
    const v = lo + (hi - lo) * g / 3, yy = Y(v);
    svg += `<line x1="${pad.l}" x2="${endX}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 4"/>`;
    svg += `<text x="${pad.l - 7}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--muted)">${fmtNum(v, v >= 100 ? 0 : 1)}</text>`;
  }

  // Fan shading
  const yCur = Y(tf.current), yHi = Y(tf.high), yMean = Y(tf.mean), yLo = Y(tf.low);
  svg += `<polygon points="${splitX.toFixed(1)},${yCur.toFixed(1)} ${endX},${yHi.toFixed(1)} ${endX},${yLo.toFixed(1)}" fill="var(--teal)" opacity="0.10"/>`;

  // Historical line
  const d = hist.map((p, i) => `${i ? 'L' : 'M'}${Xh(i).toFixed(1)},${Y(p.c).toFixed(1)}`).join(' ');
  svg += `<path d="${d}" fill="none" stroke="#488579" stroke-width="2.1" stroke-linejoin="round"/>`;
  svg += `<circle cx="${splitX.toFixed(1)}" cy="${yCur.toFixed(1)}" r="4" fill="var(--ink)" stroke="var(--surface)" stroke-width="1.5"/>`;

  // Forecast dashed rays + right callout pills
  const rays = [
    [yHi, tf.high, '最高', '#c84b61'],
    [yMean, tf.mean, '均標', '#488579'],
    [yLo, tf.low, '最低', '#2e7d6b'],
  ];
  rays.forEach(([yy, val, lbl, col]) => {
    svg += `<line x1="${splitX.toFixed(1)}" y1="${yCur.toFixed(1)}" x2="${endX}" y2="${yy.toFixed(1)}" stroke="${col}" stroke-width="1.7" stroke-dasharray="4 3"/>`;
    svg += `<circle cx="${endX}" cy="${yy.toFixed(1)}" r="3.2" fill="${col}"/>`;
    svg += `<rect x="${endX + 6}" y="${(yy - 9).toFixed(1)}" width="94" height="18" rx="5" fill="${col}"/>`;
    svg += `<text x="${endX + 53}" y="${(yy + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="750" fill="#fff">${lbl} ${fmtNum(val, val >= 100 ? 0 : 1)}</text>`;
  });

  svg += `<text x="${pad.l}" y="${H - 7}" font-size="10" fill="var(--muted)">${hist[0].date}</text>`;
  svg += `<text x="${splitX.toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="10" fill="var(--muted)">今日現價</text>`;
  svg += `<text x="${endX}" y="${H - 7}" text-anchor="end" font-size="10" fill="var(--muted)">12M 預測</text>`;
  svg += '</svg>';
  el.innerHTML = svg;
}

export function renderConsensusBar(el, ac) {
  if (!el || !ac) return;
  const pct = Math.max(3, Math.min(97, ((ac.score - 1.0) / 4.0) * 100));
  const segs = ['#c84b61', '#dc7563', '#e6a05b', '#e5c668', '#9ec285', '#5ba27c', '#2e7d6b'];
  el.innerHTML = `
    <div class="row-between" style="margin-bottom:6px;font-size:12.5px">
      <span>最新機構共識：<b class="up" style="font-size:14px">${ac.label}（${ac.score}）</b></span>
      <span class="card-sub">${ac.buyCount} 買入 · ${ac.addCount} 增持 · ${ac.holdCount} 中性${ac.sellCount ? ` · ${ac.sellCount} 減持` : ''}</span>
    </div>
    <div style="position:relative;padding:12px 0 6px">
      <div style="position:absolute;left:${pct.toFixed(1)}%;top:0;transform:translateX(-50%);font-size:11px;font-weight:800;color:var(--rose-dark)">▼</div>
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;height:10px;border-radius:99px;overflow:hidden">
        ${segs.map(c => `<div style="background:${c}"></div>`).join('')}
      </div>
      <div class="row-between" style="margin-top:4px;font-size:10.5px;color:var(--muted)">
        <span class="up" style="font-weight:700">1.0 強力買入</span>
        <span>3.0 中性持有</span>
        <span class="down" style="font-weight:700">5.0 賣出</span>
      </div>
    </div>
  `;
}

export function renderPeerMedianBars(el, metricObj) {
  if (!el || !metricObj || !metricObj.items) return;
  const items = metricObj.items;
  const med = metricObj.median || 0;
  const maxV = Math.max(1, med, ...items.map(i => Math.abs(i.val || 0))) * 1.15;
  const medPct = Math.max(2, Math.min(96, (med / maxV) * 100));

  el.innerHTML = `
    <div style="position:relative;display:grid;gap:9px;padding:4px 0">
      <div class="row-between" style="font-size:12px;gap:10px">
        <span style="min-width:92px;color:var(--muted);font-weight:700">行業中值</span>
        <div style="flex:1;height:14px;background:var(--soft);border-radius:7px;overflow:hidden;position:relative">
          <div style="width:${medPct.toFixed(1)}%;height:100%;background:var(--line-strong);border-radius:7px"></div>
        </div>
        <b class="mono" style="min-width:68px;text-align:right;color:var(--muted)">${fmtNum(med, med >= 100 ? 0 : 1)}</b>
      </div>
      ${items.map((it, idx) => {
        const w = Math.max(2, Math.min(100, (Math.max(0, it.val) / maxV) * 100));
        return `
          <div class="row-between" style="font-size:12.5px;gap:10px">
            <span style="min-width:92px;font-weight:${it.isSelf ? 800 : 650};color:${it.isSelf ? 'var(--rose-dark)' : 'var(--ink)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${idx + 1}. ${it.name}</span>
            <div style="flex:1;height:14px;background:var(--soft);border-radius:7px;overflow:hidden;position:relative">
              <div style="width:${w.toFixed(1)}%;height:100%;background:${it.isSelf ? 'var(--rose)' : 'var(--teal)'};border-radius:7px"></div>
              <div style="position:absolute;left:${medPct.toFixed(1)}%;top:0;bottom:0;border-left:1.5px dashed var(--ink-2);opacity:.45" title="行業中值線"></div>
            </div>
            <b class="mono" style="min-width:68px;text-align:right;color:${it.isSelf ? 'var(--rose-dark)' : 'var(--ink)'}">${fmtNum(it.val, it.val >= 100 ? 0 : 1)}</b>
          </div>`;
      }).join('')}
    </div>
  `;
}
