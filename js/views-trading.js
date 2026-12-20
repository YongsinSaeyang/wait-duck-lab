/**
 * 等等鴨 V4｜交易訊號、持倉風控、績效與停損解剖、單檔/組合回測、影子學習模組
 */
import { renderLineChart, renderBarChart } from './charts.js';
import { makeSyntheticData, shadowPairedCompare } from './quant.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => Number.isFinite(n) ? n.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const fmtInt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—';
const chgCls = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';

/* ===================== 1. 今日量化訊號 (Signals) ===================== */

export async function renderSignals(root, ctx) {
  const sp = await ctx.getApi('/api/signals');
  let gradeFilter = 'ALL', showShadow = false;
  let userCapital = ctx.loadLS('wd4-sig-cap', 500000);
  let userRiskPct = ctx.loadLS('wd4-sig-risk', 2.0);

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">DAILY QUANT SIGNALS · 12 因子技術＋籌碼＋追高防護</div>
        <h2>今日量化訊號</h2>
        <p>資料基準：${esc(sp.date)}（最後掃描 ${esc(sp.scanTime)}）。訊號以收盤計算、最早次日開盤進場；所有數值為規則機械輸出，非投資建議。</p>
      </div>
      <div class="kpi-strip" style="min-width:300px">
        <div class="kpi"><label>掃描流動池</label><strong>${sp.funnel.scanned} 檔</strong></div>
        <div class="kpi hl"><label>正式通過</label><strong>${sp.funnel.passed} 檔</strong></div>
        <div class="kpi"><label>規則擋下(影子)</label><strong>${sp.funnel.blocked} 檔</strong></div>
      </div>
    </div>

    <!-- Filter & Position Sizing Calculator Strip -->
    <section class="card" style="margin-bottom:16px">
      <div class="grid g-4" style="align-items:end;gap:12px">
        <div>
          <label class="card-sub">評級篩選</label>
          <select id="sg-grade">
            <option value="ALL">全部正式訊號（${sp.signals.length}）</option>
            <option value="A">甲級 A（85+ 分）</option>
            <option value="B">乙級 B（75–84 分）</option>
            <option value="SHADOW">顯示被擋下／觀察（${sp.shadow.length}）</option>
          </select>
        </div>
        <div>
          <label class="card-sub">我的操作本金（TWD，即時換算建議股數）</label>
          <input id="sg-cap" type="number" min="10000" step="50000" value="${userCapital}">
        </div>
        <div>
          <label class="card-sub">單筆最大停損風險 %（建議 ≤ 2%）</label>
          <input id="sg-rpct" type="number" min="0.5" max="5" step="0.5" value="${userRiskPct}">
        </div>
        <div class="insight" style="margin:0;padding:8px 11px">
          單筆風險預算 <b>NT$ <span id="sg-rbudget">${fmtInt(userCapital * userRiskPct / 100)}</span></b><br>
          <span class="card-sub">建議股數 ＝ 風險預算 ÷ (現價 − 停損價)</span>
        </div>
      </div>
    </section>

    <div id="sg-cards" class="sig-grid"></div>
  `;

  const draw = () => {
    const budget = userCapital * (userRiskPct / 100);
    root.querySelector('#sg-rbudget').textContent = fmtInt(budget);
    const list = gradeFilter === 'SHADOW'
      ? sp.shadow
      : sp.signals.filter(s => gradeFilter === 'ALL' || s.grade_en === gradeFilter);

    const host = root.querySelector('#sg-cards');
    if (!list.length) {
      host.innerHTML = '<div class="card" style="grid-column:1/-1;text-align:center;padding:36px;color:var(--muted)">目前篩選條件下無訊號，市場環境未滿足條件時空手也是一種紀律。</div>';
      return;
    }

    host.innerHTML = list.map(s => {
      const riskPerShare = Math.max(s.close - s.stop_loss, 0.1);
      const calcShares = Math.max(1, Math.min(Math.floor(budget / riskPerShare), Math.floor((userCapital * 0.25) / s.close)));
      const estCost = calcShares * s.close;
      return `
        <article class="sig-card">
          <div class="sig-head">
            <div style="display:flex;align-items:center;gap:10px">
              <span class="grade-badge grade-${s.grade_en}">${s.grade}</span>
              <div>
                <button class="stock-link" data-open-inst="${s.code}" style="font-size:16px">${esc(s.name)} <small>${s.code}</small></button>
                <div class="card-sub">${esc(s.industry)} · ${esc(s.size)} · 基本面 <b>${s.fundGrade}</b></div>
              </div>
            </div>
            <div style="text-align:right">
              <strong style="font-size:24px;color:var(--rose-dark)">${s.score}</strong><span class="card-sub"> 分</span>
              <div class="${chgCls(s.changePct)}" style="font-size:12px;font-weight:700">${fmt(s.close)} (${s.changePct >= 0 ? '+' : ''}${s.changePct.toFixed(2)}%)</div>
            </div>
          </div>

          ${s.blocked_reason ? `<div class="warn-box" style="padding:7px 10px;font-size:11.5px">🚫 規則擋下原因：${esc(s.blocked_reason)}</div>` : ''}

          <div class="sig-levels">
            <div><span>進場區</span><b>${fmt(s.entry_low, 1)}–${fmt(s.entry_high, 1)}</b></div>
            <div><span>ATR 停損</span><b class="down">${fmt(s.stop_loss, 1)}</b></div>
            <div><span>目標 1</span><b class="up">${fmt(s.target1, 1)}</b></div>
            <div><span>目標 2</span><b class="up">${fmt(s.target2, 1)}</b></div>
          </div>

          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:12px;color:var(--ink-2)">
            <span>風報比 <b>${s.rr_ratio}R</b></span>
            <span>ADX <b>${s.adx}</b></span>
            <span>RSI <b>${s.rsi}</b></span>
            <span>量比 <b>${s.volRatio}x</b></span>
            <span>追高風險 <b class="${s.chase_risk === '高' ? 'up' : ''}">${s.chase_risk}</b></span>
          </div>

          <div class="card soft" style="padding:9px 11px;font-size:12px;display:flex;justify-content:space-between;align-items:center">
            <span>依 <b>${userRiskPct}%</b> 風控試算建議：</span>
            <b class="mono">${fmtInt(calcShares)} 股（約 NT$ ${fmtInt(estCost)}）</b>
          </div>

          <details style="font-size:12px">
            <summary style="cursor:pointer;color:var(--teal-dark);font-weight:650">展開 12 項規則評分明細（Explain）</summary>
            <div style="display:grid;gap:4px;margin-top:8px">
              ${s.checks.map(c => `<div style="display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px dashed var(--line)"><span>${c.passed ? '✅' : '⬜'} ${esc(c.name)}</span><span class="card-sub">${esc(c.detail)}</span></div>`).join('')}
            </div>
          </details>

          <div style="display:flex;gap:6px;margin-top:auto">
            <button class="btn sm" data-star="${s.code}">${ctx.isWatched(s.code) ? '★ 已自選' : '☆ 自選'}</button>
            <button class="btn sm" data-open-inst="${s.code}">看 K 線</button>
            <button class="btn sm teal" style="margin-left:auto" data-to-paper="${s.code}" data-qty="${calcShares}">🦆 模擬試單 →</button>
          </div>
        </article>
      `;
    }).join('');

    host.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
    host.querySelectorAll('[data-star]').forEach(b => b.onclick = () => { ctx.toggleWatch(b.dataset.star); b.textContent = ctx.isWatched(b.dataset.star) ? '★ 已自選' : '☆ 自選'; });
    host.querySelectorAll('[data-to-paper]').forEach(b => b.onclick = () => {
      ctx.state.paperPreset = { code: b.dataset.toPaper, qty: Number(b.dataset.qty) || 100, reason: `今日量化訊號試單（${b.dataset.toPaper}）` };
      ctx.navigate('paper');
    });
  };

  draw();
  root.querySelector('#sg-grade').onchange = e => { gradeFilter = e.target.value; draw(); };
  root.querySelector('#sg-cap').oninput = e => { userCapital = Math.max(10000, Number(e.target.value) || 500000); ctx.saveLS('wd4-sig-cap', userCapital); draw(); };
  root.querySelector('#sg-rpct').oninput = e => { userRiskPct = Math.max(0.5, Math.min(5, Number(e.target.value) || 2)); ctx.saveLS('wd4-sig-risk', userRiskPct); draw(); };
}

/* ===================== 2. 持倉追蹤與組合風控 (Positions & Risk) ===================== */

export async function renderPositions(root, ctx) {
  const sp = await ctx.getApi('/api/signals');
  const { open, closed, risk, accountBalance } = sp.positions;
  let tab = 'open';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">POSITION TRACKING & PORTFOLIO RISK</div>
        <h2>持倉追蹤與組合風險控管</h2>
        <p>以風險單位 R（進場價到停損價的距離）全程追蹤：+1R 代表賺 1 倍風險金額、−1R 為觸及停損。未平倉總風險嚴格對照 6% 硬性上限與 15% 同時停損警示。</p>
      </div>
      <div class="tabs" id="ps-tabs">
        <button class="on" data-pt="open">進行中持倉 (${open.length})</button>
        <button data-pt="risk">組合風險與產業集中度</button>
        <button data-pt="closed">已結案紀錄 (${closed.length})</button>
      </div>
    </div>

    <div class="kpi-strip" style="margin-bottom:16px">
      <div class="kpi"><label>模擬追蹤基準本金</label><strong>NT$ ${fmtInt(accountBalance)}</strong><small>最多同時 5 檔持倉</small></div>
      <div class="kpi"><label>進行中未平倉部位</label><strong>${open.length} / ${risk.maxPositions} 檔</strong><small>達目標 1 自動上移停損</small></div>
      <div class="kpi ${risk.totalRiskPct > risk.hardCapPct ? '' : 'hl'}"><label>最壞同時停損總風險</label><strong class="${risk.totalRiskPct > risk.hardCapPct ? 'up' : ''}">NT$ ${fmtInt(risk.totalRiskAmt)}</strong><small>佔本金 ${risk.totalRiskPct}%（硬性閘門 ${risk.hardCapPct}%）</small></div>
      <div class="kpi"><label>未實現損益合計</label><strong class="${chgCls(open.reduce((s, x) => s + x.unrealizedPnl, 0))}">NT$ ${fmtInt(open.reduce((s, x) => s + x.unrealizedPnl, 0))}</strong><small>未計未來賣出成本</small></div>
    </div>

    <div id="ps-body"></div>
  `;

  const draw = () => {
    const body = root.querySelector('#ps-body');
    if (tab === 'open') {
      body.innerHTML = `<div class="grid g-2">
        ${open.map(p => `
          <section class="card">
            <div class="card-head">
              <div>
                <button class="stock-link" data-open-inst="${p.code}" style="font-size:17px">${esc(p.name)} <small>${p.code}</small></button>
                <div class="card-sub">${esc(p.industry)} · 進場日 ${p.entryDate} · 評級 ${p.grade} (${p.score}分)</div>
              </div>
              <span class="pill ${p.r >= 0 ? 'rose' : 'teal'}" style="font-size:13px">${p.r >= 0 ? '+' : ''}${p.r} R</span>
            </div>
            <div class="sig-levels" style="margin-bottom:10px">
              <div><span>進場參考</span><b>${fmt(p.entry)}</b></div>
              <div><span>最新收盤</span><b class="${chgCls(p.current - p.entry)}">${fmt(p.current)}</b></div>
              <div><span>保護停損</span><b class="down">${fmt(p.stop)}</b></div>
              <div><span>目標 1 / 2</span><b class="up">${fmt(p.target1, 1)} / ${fmt(p.target2, 1)}</b></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--ink-2)">
              <span>建議持股 <b>${fmtInt(p.shares)} 股</b> · 距停損 <b>${p.distStopPct}%</b></span>
              <span>風險金額 <b>NT$ ${fmtInt(p.riskAmt)}</b> · 浮動損益 <b class="${chgCls(p.unrealizedPnl)}">NT$ ${fmtInt(p.unrealizedPnl)}</b></span>
            </div>
            ${p.t1Hit ? '<div class="insight" style="margin-top:8px;padding:6px 10px">✅ 已觸及目標 1：建議將停損上移至成本價保護獲利。</div>' : ''}
          </section>
        `).join('')}
      </div>`;
    } else if (tab === 'risk') {
      body.innerHTML = `
        <div class="grid g-2">
          <section class="card">
            <div class="card-head"><h3>🏭 產業風險集中度</h3><span class="card-sub">避免同產業過度重疊</span></div>
            <div class="tbl-wrap"><table>
              <thead><tr><th class="tl">產業</th><th>持倉數</th><th>風險金額 (TWD)</th><th>占總風險</th><th class="tl">比例</th></tr></thead>
              <tbody>
                ${risk.sectors.map(s => `<tr>
                  <td class="tl"><b>${esc(s.sector)}</b></td>
                  <td class="mono">${s.count}</td>
                  <td class="mono">NT$ ${fmtInt(s.riskAmt)}</td>
                  <td class="mono">${s.riskPctOfTotal}%</td>
                  <td class="tl" style="min-width:110px"><div class="bar-track"><div class="bar-fill" style="width:${s.riskPctOfTotal}%;background:var(--rose)"></div></div></td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </section>
          <section class="card">
            <div class="card-head"><h3>🛡️ 各持倉停損壓力明細</h3><span class="card-sub">最壞假設：全部同時觸發停損（未計跳空）</span></div>
            <div class="tbl-wrap"><table>
              <thead><tr><th class="tl">股票</th><th>現價</th><th>停損</th><th>距停損</th><th>目前 R</th><th>風險金額</th></tr></thead>
              <tbody>
                ${open.map(p => `<tr>
                  <td class="tl"><button class="stock-link" data-open-inst="${p.code}">${esc(p.name)} <small>${p.code}</small></button></td>
                  <td class="mono">${fmt(p.current)}</td>
                  <td class="mono down">${fmt(p.stop)}</td>
                  <td class="mono">${p.distStopPct}%</td>
                  <td class="mono ${chgCls(p.r)}"><b>${p.r >= 0 ? '+' : ''}${p.r}R</b></td>
                  <td class="mono">NT$ ${fmtInt(p.riskAmt)}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </section>
        </div>
      `;
    } else {
      body.innerHTML = `<section class="card"><div class="tbl-wrap"><table>
        <thead><tr><th class="tl">日期</th><th class="tl">股票</th><th class="tl">產業</th><th>進場</th><th>停損</th><th>目標1</th><th>評分</th><th>結果</th><th>R 倍數</th><th>損益 (TWD)</th></tr></thead>
        <tbody>
          ${closed.map(t => `<tr>
            <td class="tl mono">${t.date}</td>
            <td class="tl"><button class="stock-link" data-open-inst="${t.code}">${esc(t.name)} <small>${t.code}</small></button></td>
            <td class="tl card-sub">${esc(t.industry)}</td>
            <td class="mono">${fmt(t.entry)}</td>
            <td class="mono">${fmt(t.stop)}</td>
            <td class="mono">${fmt(t.target1)}</td>
            <td class="mono">${t.score}</td>
            <td><span class="pill ${t.pnl > 0 ? 'rose' : t.outcome === '觸及停損' ? 'teal' : ''}">${esc(t.outcome)}</span></td>
            <td class="mono ${chgCls(t.r)}"><b>${t.r >= 0 ? '+' : ''}${t.r}R</b></td>
            <td class="mono ${chgCls(t.pnl)}"><b>${t.pnl >= 0 ? '+' : ''}${fmtInt(t.pnl)}</b></td>
          </tr>`).join('')}
        </tbody>
      </table></div></section>`;
    }
    body.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
  };

  draw();
  root.querySelectorAll('#ps-tabs button').forEach(b => b.onclick = () => {
    tab = b.dataset.pt;
    root.querySelectorAll('#ps-tabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
}

/* ===================== 3. 績效分析、交易歷史與停損解剖 (Perf & Autopsy) ===================== */

export async function renderPerf(root, ctx) {
  const sp = await ctx.getApi('/api/signals');
  const pf = sp.performance, au = sp.autopsy, hist = sp.positions.closed;
  let sub = 'perf';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">PERFORMANCE, HISTORY & STOP-LOSS AUTOPSY</div>
        <h2>績效分析與停損解剖</h2>
        <p>完整統計已結案假想交易之勝率、逐筆夏普值、最大回撤與盈虧比，並針對每一筆停損單進行歸因解剖，避免重複犯錯。</p>
      </div>
      <div class="tabs" id="pf-tabs">
        <button class="on" data-pft="perf">績效與資金曲線</button>
        <button data-pft="autopsy">🔬 停損解剖 (${au.totalStops})</button>
        <button data-pft="history">完整交易歷史 (${hist.length})</button>
      </div>
    </div>
    <div id="pf-body"></div>
  `;

  const draw = () => {
    const body = root.querySelector('#pf-body');
    if (sub === 'perf') {
      body.innerHTML = `
        <div class="kpi-strip" style="margin-bottom:16px">
          <div class="kpi"><label>總結案交易</label><strong>${pf.totalTrades} 筆</strong><small>決勝 ${pf.decided} · 到期 ${pf.expired}</small></div>
          <div class="kpi hl"><label>勝率（不含到期）</label><strong>${pf.winRate}%</strong><small>目標 ${pf.wins} / 停損 ${pf.losses}</small></div>
          <div class="kpi"><label>累計損益</label><strong class="${chgCls(pf.totalPnl)}">NT$ ${pf.totalPnl >= 0 ? '+' : ''}${fmtInt(pf.totalPnl)}</strong><small>${pf.totalReturnPct >= 0 ? '+' : ''}${pf.totalReturnPct}%</small></div>
          <div class="kpi"><label>最大回撤 (MaxDD)</label><strong class="down">-${pf.maxDrawdown}%</strong><small>歷史高點起算</small></div>
          <div class="kpi"><label>逐筆夏普／盈虧比</label><strong>${pf.sharpe ?? '—'} / ${pf.plRatio ?? '—'}</strong><small>未年化 · 單筆期望 NT$ ${fmtInt(pf.expectancy)}</small></div>
        </div>
        <div class="grid g-12">
          <section class="card c-7">
            <div class="card-head"><h3>📈 策略資金曲線（已估列手續費、證交稅與滑價）</h3></div>
            <div id="pf-eq-chart"></div>
          </section>
          <section class="card c-5">
            <div class="card-head"><h3>📅 月度績效明細</h3></div>
            <div class="tbl-wrap"><table>
              <thead><tr><th class="tl">月份</th><th>筆數</th><th>勝率</th><th>平均 R</th><th>累積 R</th><th>損益</th></tr></thead>
              <tbody>
                ${pf.monthly.map(m => `<tr>
                  <td class="tl mono">${m.month}</td>
                  <td class="mono">${m.count}</td>
                  <td class="mono">${m.winRate}%</td>
                  <td class="mono ${chgCls(m.avgR)}">${m.avgR >= 0 ? '+' : ''}${m.avgR}</td>
                  <td class="mono ${chgCls(m.sumR)}"><b>${m.sumR >= 0 ? '+' : ''}${m.sumR}</b></td>
                  <td class="mono ${chgCls(m.pnl)}">${fmtInt(m.pnl)}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </section>
        </div>
      `;
      renderLineChart(body.querySelector('#pf-eq-chart'), [{ color: '#488579', fill: true, values: pf.curve.map(x => ({ date: x.date.slice(5), value: x.balance })) }], { height: 245 });
    } else if (sub === 'autopsy') {
      const mx = Math.max(1, ...au.tagCounts.map(x => x.count));
      body.innerHTML = `
        <div class="grid g-12">
          <section class="card c-5">
            <div class="card-head"><h3>🔍 停損主因歸類統計</h3><span class="card-sub">平均單筆虧損 ${au.avgLossPct}%</span></div>
            <div style="display:grid;gap:10px">
              ${au.tagCounts.map(t => `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><b>${esc(t.tag)}</b><span>${t.count} 筆</span></div>
                  <div class="bar-track" style="height:10px"><div class="bar-fill" style="width:${t.count / mx * 100}%;background:var(--rose)"></div></div>
                </div>
              `).join('')}
            </div>
            <div class="insight" style="margin-top:14px">🦆 停損不是失敗，沒找出原因才可惜。將高頻失敗標籤加入事前檢查清單（例如追高濾網與量能確認），是量化策略演進的關鍵。</div>
          </section>
          <section class="card c-7">
            <div class="card-head"><h3>📋 停損逐筆解剖案例</h3></div>
            <div style="display:grid;gap:9px;max-height:460px;overflow-y:auto">
              ${au.cases.map(c => `
                <div class="card soft" style="padding:11px 14px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                    <div><button class="stock-link" data-open-inst="${c.code}">${esc(c.name)} <small>${c.code}</small></button> <span class="card-sub">${c.date}</span></div>
                    <div><span class="pill rose">${esc(c.tag)}</span> <b class="down mono">${c.r}R (${fmtInt(c.pnl)})</b></div>
                  </div>
                  <div class="card-sub" style="margin-top:5px">${esc(c.lesson)}</div>
                </div>
              `).join('')}
            </div>
          </section>
        </div>
      `;
      body.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
    } else {
      body.innerHTML = `<section class="card">
        <div class="card-head">
          <h3>🧾 完整交易歷史紀錄</h3>
          <button class="btn sm" id="pf-export-csv">⬇ 匯出 CSV</button>
        </div>
        <div class="tbl-wrap"><table>
          <thead><tr><th class="tl">日期</th><th class="tl">股票</th><th class="tl">產業</th><th>方向</th><th>進場</th><th>停損</th><th>目標1</th><th>評分</th><th>ADX</th><th>RSI</th><th>量比</th><th>結果</th><th>損益(TWD)</th></tr></thead>
          <tbody>
            ${hist.map(t => `<tr>
              <td class="tl mono">${t.date}</td>
              <td class="tl"><button class="stock-link" data-open-inst="${t.code}">${esc(t.name)} <small>${t.code}</small></button></td>
              <td class="tl card-sub">${esc(t.industry)}</td>
              <td>${t.direction}</td>
              <td class="mono">${fmt(t.entry)}</td>
              <td class="mono">${fmt(t.stop)}</td>
              <td class="mono">${fmt(t.target1)}</td>
              <td class="mono">${t.score}</td>
              <td class="mono">${t.adx}</td>
              <td class="mono">${t.rsi}</td>
              <td class="mono">${t.volRatio}x</td>
              <td>${esc(t.outcome)}</td>
              <td class="mono ${chgCls(t.pnl)}"><b>${t.pnl >= 0 ? '+' : ''}${fmtInt(t.pnl)}</b></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>`;
      body.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
      body.querySelector('#pf-export-csv').onclick = () => {
        const hdr = ['日期', '代號', '名稱', '產業', '進場', '停損', '目標1', '評分', '結果', 'R', '損益TWD'];
        const csv = '\ufeff' + [hdr.join(','), ...hist.map(t => [t.date, t.code, t.name, t.industry, t.entry, t.stop, t.target1, t.score, t.outcome, t.r, t.pnl].join(','))].join('\r\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'wait-duck-trades-history.csv'; a.click();
      };
    }
  };
  draw();
  root.querySelectorAll('#pf-tabs button').forEach(b => b.onclick = () => {
    sub = b.dataset.pft;
    root.querySelectorAll('#pf-tabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
}

/* ===================== 4. 單檔與組合回測 (Backtest) ===================== */

export async function renderBacktest(root, ctx) {
  let code = ctx.state.btCode || '2330';
  ctx.state.btCode = '';
  let mode = 'single';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">SINGLE-STOCK & PORTFOLIO BACKTEST</div>
        <h2>單檔與組合級歷史回測</h2>
        <p>使用 1 年合成日線 ＋ 成本假設（6 折手續費、證交稅 0.3%／ETF 0.1%、單邊滑價 0.05%），檢驗量化波段規則在單檔個股與核心權值組合的歷史表現。</p>
      </div>
      <div class="tabs" id="bt-mode">
        <button class="on" data-bm="single">單檔個股回測</button>
        <button data-bm="portfolio">TW50 核心組合級回測</button>
      </div>
    </div>
    <div id="bt-body"></div>
  `;

  const runSingle = async (sym, cash = 500000, risk = 2.0, minSc = 70) => {
    const out = root.querySelector('#bt-out');
    out.innerHTML = '<div class="card" style="padding:32px;text-align:center">正在計算合成日線回測…</div>';
    const r = await ctx.postApi('/api/backtest/run', { code: sym, initialCash: cash, riskPct: risk, minScore: minSc });
    if(!out.isConnected)return;
    if (!r.ok) { out.innerHTML = `<div class="warn-box">${esc(r.error)}</div>`; return; }
    out.innerHTML = `
      <div class="kpi-strip" style="margin-bottom:14px">
        <div class="kpi hl"><label>策略區間報酬</label><strong class="${chgCls(r.total_return_pct)}">${r.total_return_pct >= 0 ? '+' : ''}${r.total_return_pct}%</strong><small>年化 ${r.annualized_return_pct >= 0 ? '+' : ''}${r.annualized_return_pct}% · 買進持有 ${r.buy_hold_return_pct >= 0 ? '+' : ''}${r.buy_hold_return_pct}%</small></div>
        <div class="kpi"><label>最大回撤 (MaxDD)</label><strong class="down">-${r.max_drawdown_pct}%</strong><small>期末資產 NT$ ${fmtInt(r.ending_equity)}</small></div>
        <div class="kpi"><label>年化夏普值</label><strong>${r.sharpe ?? '—'}</strong><small>${esc(r.rf_note)}</small></div>
        <div class="kpi"><label>勝率／平均 R／筆數</label><strong>${r.win_rate}% · ${r.avg_r >= 0 ? '+' : ''}${r.avg_r}R</strong><small>共 ${r.trade_count} 筆 · 獲利因子 ${r.profit_factor ?? '—'}</small></div>
      </div>
      <section class="card" style="margin-bottom:14px">
        <div class="card-head">
          <h3>📈 ${esc(r.name)} (${esc(r.symbol)}) 資產曲線 vs 買進持有</h3>
          <span class="card-sub">${esc(r.period)} · ${esc(r.priceSource)}</span>
        </div>
        <div id="bt-curve"></div>
      </section>
      <section class="card">
        <div class="card-head"><h3>🧾 逐筆模擬成交明細（${r.trades.length} 筆）</h3></div>
        <div class="tbl-wrap"><table>
          <thead><tr><th class="tl">進場日</th><th class="tl">出場日</th><th>進場價</th><th>出場價</th><th>停損價</th><th>股數</th><th>天數</th><th>結果</th><th>R 倍數</th><th>淨損益</th></tr></thead>
          <tbody>
            ${r.trades.map(t => `<tr>
              <td class="tl mono">${t.entryDate}</td><td class="tl mono">${t.exitDate}</td>
              <td class="mono">${fmt(t.entry)}</td><td class="mono">${fmt(t.exit)}</td><td class="mono">${fmt(t.stop)}</td>
              <td class="mono">${fmtInt(t.shares)}</td><td class="mono">${t.days}</td>
              <td>${esc(t.outcome)}</td>
              <td class="mono ${chgCls(t.r)}"><b>${t.r >= 0 ? '+' : ''}${t.r}R</b></td>
              <td class="mono ${chgCls(t.pnl)}"><b>${t.pnl >= 0 ? '+' : ''}${fmtInt(t.pnl)}</b></td>
            </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;padding:20px">期間內無觸發進場條件</td></tr>'}
          </tbody>
        </table></div>
      </section>
    `;
    renderLineChart(out.querySelector('#bt-curve'), [
      { color: '#488579', fill: true, values: r.curve.map(x => ({ date: x.date.slice(5), value: x.equity })) },
      { color: '#9b8bc0', dashed: true, values: r.curve.map(x => ({ date: x.date.slice(5), value: x.bh })) },
    ], { height: 240 });
  };

  const drawMode = async () => {
    const body = root.querySelector('#bt-body');
    if (mode === 'single') {
      body.innerHTML = `
        <section class="card" style="margin-bottom:14px">
          <form id="bt-form" class="grid g-5" style="align-items:end;gap:10px">
            <div><label class="card-sub">股票／ETF 代號</label><input id="bt-sym" type="text" value="${esc(code)}" required></div>
            <div><label class="card-sub">初始資金 (TWD)</label><input id="bt-cash" type="number" value="500000" min="50000" step="50000"></div>
            <div><label class="card-sub">單筆停損風險 (%)</label><input id="bt-risk" type="number" value="2" min="0.5" max="5" step="0.5"></div>
            <div><label class="card-sub">最低進場門檻分數</label><input id="bt-sc" type="number" value="70" min="40" max="95" step="5"></div>
            <button class="btn primary" type="submit">執行回測 →</button>
          </form>
          <div class="chip-group" style="margin-top:10px">
            <span class="card-sub">快速選擇：</span>
            ${[['2330', '台積電'], ['2317', '鴻海'], ['2454', '聯發科'], ['2881', '富邦金'], ['0050', '元大台灣50'], ['2308', '台達電']].map(([c, n]) =>
              `<button type="button" class="chip-btn" data-qbt="${c}">${c} ${n}</button>`
            ).join('')}
          </div>
        </section>
        <div id="bt-out"></div>
      `;
      body.querySelector('#bt-form').onsubmit = e => {
        e.preventDefault();
        code = body.querySelector('#bt-sym').value.trim().toUpperCase();
        runSingle(code, Number(body.querySelector('#bt-cash').value), Number(body.querySelector('#bt-risk').value), Number(body.querySelector('#bt-sc').value));
      };
      body.querySelectorAll('[data-qbt]').forEach(b => b.onclick = () => {
        code = b.dataset.qbt;
        body.querySelector('#bt-sym').value = code;
        runSingle(code, Number(body.querySelector('#bt-cash').value), Number(body.querySelector('#bt-risk').value), Number(body.querySelector('#bt-sc').value));
      });
      runSingle(code);
    } else {
      body.innerHTML = '<div class="card" style="padding:36px;text-align:center">正在計算核心權值組合級回測…</div>';
      const p = await ctx.getApi('/api/backtest/portfolio');
      if(mode==='single'||!body.isConnected)return;
      body.innerHTML = `
        <div class="kpi-strip" style="margin-bottom:14px">
          <div class="kpi hl"><label>組合策略報酬</label><strong class="${chgCls(p.total_return_pct)}">${p.total_return_pct >= 0 ? '+' : ''}${p.total_return_pct}%</strong><small>同期等權買進持有 ${p.buy_hold_return_pct >= 0 ? '+' : ''}${p.buy_hold_return_pct}%</small></div>
          <div class="kpi"><label>組合最大回撤</label><strong class="down">-${p.max_drawdown_pct}%</strong><small>期末 NT$ ${fmtInt(p.ending_equity)}</small></div>
          <div class="kpi"><label>總成交筆數</label><strong>${p.trade_count} 筆</strong><small>平均勝率 ${p.win_rate}%</small></div>
          <div class="kpi"><label>平均 R 倍數</label><strong class="${chgCls(p.avg_r)}">${p.avg_r >= 0 ? '+' : ''}${p.avg_r}R</strong><small>${esc(p.universe)}</small></div>
        </div>
        <section class="card" style="margin-bottom:14px">
          <div class="card-head"><h3>📈 組合級資金曲線 vs 等權買進持有</h3><span class="card-sub">${esc(p.period)}</span></div>
          <div id="pbt-curve"></div>
        </section>
        <section class="card">
          <div class="card-head"><h3>📋 成分股各別貢獻表</h3></div>
          <div class="tbl-wrap"><table>
            <thead><tr><th class="tl">股票</th><th>策略報酬</th><th>最大回撤</th><th>成交筆數</th><th>勝率</th><th>平均 R</th></tr></thead>
            <tbody>
              ${p.components.map(c => `<tr>
                <td class="tl"><button class="stock-link" data-open-inst="${c.code}">${esc(c.name)} <small>${c.code}</small></button></td>
                <td class="mono ${chgCls(c.returnPct)}"><b>${c.returnPct >= 0 ? '+' : ''}${c.returnPct}%</b></td>
                <td class="mono down">-${c.maxDD}%</td>
                <td class="mono">${c.trades}</td>
                <td class="mono">${c.winRate}%</td>
                <td class="mono ${chgCls(c.avgR)}">${c.avgR >= 0 ? '+' : ''}${c.avgR}R</td>
              </tr>`).join('')}
            </tbody>
          </table></div>
        </section>
      `;
      renderLineChart(body.querySelector('#pbt-curve'), [
        { color: '#488579', fill: true, values: p.curve.map(x => ({ date: x.date.slice(5), value: x.equity })) },
        { color: '#9b8bc0', dashed: true, values: p.curve.map(x => ({ date: x.date.slice(5), value: x.bh })) },
      ], { height: 240 });
      body.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
    }
  };
  drawMode();
  root.querySelectorAll('#bt-mode button').forEach(b => b.onclick = () => {
    mode = b.dataset.bm;
    root.querySelectorAll('#bt-mode button').forEach(x => x.classList.toggle('on', x === b));
    drawMode();
  });
}

/* ===================== 5. 影子追蹤與策略學習 (Shadow Learning & Factor IC) ===================== */

export async function renderLearning(root, ctx) {
  const d = await ctx.getApi('/api/learning');
  let gate = 60, hold = 10;

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">SHADOW TRACKING, FACTOR IC & STRATEGY LEARNING</div>
        <h2>影子追蹤與策略學習</h2>
        <p>不只檢討「買了的股票」，更把「被規則擋下的候選」與「隨機對照組」一起用同一套停損停利追蹤，客觀驗證每條濾網與因子到底有沒有幫助。</p>
      </div>
    </div>

    <!-- 三組比較表 -->
    <section class="card" style="margin-bottom:16px">
      <div class="card-head">
        <h3>⚖️ 影子追蹤三組對照（正式通過 vs 被規則擋下 vs 隨機對照）</h3>
        <span class="card-sub">資料基準 ${esc(d.date)} · 相同成本與 R 停損停利框架</span>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th class="tl">組別</th><th>已結算</th><th>觸及停利率</th><th>淨 R 為正</th><th>平均 R</th><th>獲利因子</th><th>盈虧比</th><th>最長連敗</th><th>平均浮盈 R</th><th>平均回撤 R</th><th>平均天數</th><th>累積 R</th></tr></thead>
        <tbody>
          ${d.groups.map(g => `<tr style="${g.key === 'pass' ? 'background:var(--teal-soft)' : ''}">
            <td class="tl"><b>${esc(g.group)}</b></td>
            <td class="mono">${g.settled}</td>
            <td class="mono">${g.tpRate}%</td>
            <td class="mono">${g.netPosRate}%</td>
            <td class="mono ${chgCls(g.avgR)}"><b>${g.avgR >= 0 ? '+' : ''}${g.avgR}R</b></td>
            <td class="mono">${g.profitFactor}</td>
            <td class="mono">${g.plRatio}</td>
            <td class="mono">${g.maxLoseStreak}</td>
            <td class="mono">+${g.avgMfeR}R</td>
            <td class="mono">${g.avgMaeR}R</td>
            <td class="mono">${g.avgDays} 天</td>
            <td class="mono ${chgCls(g.cumR)}"><b>${g.cumR >= 0 ? '+' : ''}${g.cumR}R</b></td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>

    <div class="grid g-2" style="margin-bottom:16px">
      <!-- 被擋下原因有效性 -->
      <section class="card">
        <div class="card-head"><h3>🚫 被規則擋下原因有效性檢驗</h3></div>
        <div class="tbl-wrap"><table>
          <thead><tr><th class="tl">被擋下原因</th><th>已結算</th><th>勝率</th><th>平均 R</th><th class="tl">統計結論</th></tr></thead>
          <tbody>
            ${d.blockedReasons.map(r => `<tr>
              <td class="tl"><b>${esc(r.reason)}</b></td>
              <td class="mono">${r.settled}</td>
              <td class="mono">${r.winRate}%</td>
              <td class="mono ${chgCls(r.avgR)}">${r.avgR >= 0 ? '+' : ''}${r.avgR}R</td>
              <td class="tl card-sub" style="white-space:normal">${esc(r.verdict)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>

      <!-- 因子 IC -->
      <section class="card">
        <div class="card-head"><h3>🧬 因子資訊係數（Factor IC）檢定</h3><span class="card-sub">正向越高代表預測力越強</span></div>
        <div style="display:grid;gap:9px">
          ${d.factorIC.map(f => `
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:3px">
                <span><b>${esc(f.factor)}</b> <small class="card-sub">(${esc(f.status)})</small></span>
                <span class="mono ${chgCls(f.ic)}"><b>IC ${f.ic >= 0 ? '+' : ''}${f.ic.toFixed(3)}</b> (t=${f.tStat})</span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.abs(f.ic) * 550)}%;background:${f.ic >= 0 ? 'var(--teal)' : 'var(--rose)'}"></div></div>
            </div>
          `).join('')}
        </div>
      </section>
    </div>

    <!-- 多版本競賽 + 等等鴨互動式影子對照實驗 -->
    <div class="grid g-2">
      <section class="card">
        <div class="card-head"><h3>🏁 多版本候選規則留出競賽</h3></div>
        <div style="display:grid;gap:9px">
          ${d.challengers.map(c => `
            <div class="card soft" style="padding:11px 14px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <b>${esc(c.version)}</b>
                <span class="pill ${c.status === '使用中' ? 'teal' : 'purple'}">${esc(c.status)}</span>
              </div>
              <div class="card-sub" style="margin:4px 0">${esc(c.desc)}</div>
              <div class="mono" style="font-size:12px">留出平均 <b>${c.holdoutR}</b> · 回撤 ${c.maxDD} · 樣本 ${c.trades} 筆</div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <h3>🦆 等等鴨互動影子對照實驗</h3>
          <div style="display:flex;gap:6px">
            <select id="sh-gate" style="width:auto;min-height:32px;padding:4px 8px;font-size:12px"><option value="30">趨勢線 30日</option><option value="60" selected>趨勢線 60日</option><option value="90">趨勢線 90日</option></select>
            <select id="sh-hold" style="width:auto;min-height:32px;padding:4px 8px;font-size:12px"><option value="5">持有 5日</option><option value="10" selected>持有 10日</option><option value="20">持有 20日</option></select>
          </div>
        </div>
        <p class="card-sub" style="margin-top:0">同一組 300 根日線：當 5MA > 20MA 記為候選，收盤高於趨勢線為「通過組」，其餘為「觀察組」，核對放棄的機會！</p>
        <div id="sh-interactive"></div>
      </section>
    </div>
  `;

  const syn = makeSyntheticData(2401, 300).rows;
  const drawShadow = () => {
    const r = shadowPairedCompare(syn, hold, gate);
    const el = root.querySelector('#sh-interactive');
    el.innerHTML = `
      <div class="kpi-strip" style="margin-bottom:10px">
        <div class="kpi hl"><label>通過組（${r.pass.n} 筆）</label><strong>${r.pass.mean != null ? (r.pass.mean >= 0 ? '+' : '') + r.pass.mean.toFixed(2) + '%' : '—'}</strong></div>
        <div class="kpi"><label>觀察組（${r.skip.n} 筆）</label><strong>${r.skip.mean != null ? (r.skip.mean >= 0 ? '+' : '') + r.skip.mean.toFixed(2) + '%' : '—'}</strong></div>
      </div>
      <div id="sh-bars-box"></div>
    `;
    renderBarChart(el.querySelector('#sh-bars-box'), r.cases.filter(x => x.ret != null).map(x => ({
      label: x.date.slice(5), value: x.ret, color: x.pass ? '#488579' : '#9b8bc0',
    })), { height: 150, unit: '%' });
  };
  drawShadow();
  root.querySelector('#sh-gate').onchange = e => { gate = Number(e.target.value); drawShadow(); };
  root.querySelector('#sh-hold').onchange = e => { hold = Number(e.target.value); drawShadow(); };
}
