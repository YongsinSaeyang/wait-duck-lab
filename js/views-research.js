/**
 * 等等鴨 V4｜個股研究、基本面雷達、自選股提醒、每日報告與重訊公告模組
 */
import {
  mountInteractiveKline,
  renderBarChart,
  renderConsensusBar,
  renderIncomeSankey,
  renderLohasFiveLines,
  renderPeerMedianBars,
  renderPentagonRadar,
  renderPeRiverChart,
  renderTargetForecastFan,
  sparkSvg,
} from './charts.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => Number.isFinite(n) ? n.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const fmtInt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—';
const fmtYi = yi => !Number.isFinite(yi) ? '—' : (yi >= 10000 ? `${(yi / 10000).toFixed(2)} 兆` : `${fmt(yi, 1)} 億`);
const chgCls = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';

/* ===================== 1. 個股深度研究 (Instrument — 5 Tabs + 專業互動 K 線) ===================== */

export async function renderInstrument(root, ctx, initialCode) {
  const code = (initialCode || ctx.state.activeCode || '2330').trim().toUpperCase();
  ctx.state.activeCode = code;
  ctx.pushRecent(code);

  root.innerHTML = `
    <div class="card" style="padding:14px 18px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
      <form id="inst-form" style="display:flex;gap:8px;align-items:center;flex:1;max-width:440px">
        <input id="inst-in" type="text" value="${esc(code)}" placeholder="輸入台股或 ETF 代號（如 2330、0050、00679B）">
        <button class="btn primary" type="submit">查詢</button>
      </form>
      <div class="chip-group">
        <span class="card-sub">最近查詢：</span>
        ${ctx.getRecent().map(c => `<button class="chip-btn ${c === code ? 'on' : ''}" data-qcode="${c}">${c}</button>`).join('')}
      </div>
    </div>
    <div id="inst-content"><div class="card" style="padding:40px;text-align:center">正在載入 ${esc(code)} 深度資料…</div></div>
  `;

  root.querySelector('#inst-form').onsubmit = e => {
    e.preventDefault();
    const v = root.querySelector('#inst-in').value.trim().toUpperCase();
    if (v) ctx.openInstrument(v);
  };
  root.querySelectorAll('[data-qcode]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.qcode));

  const res = await ctx.getApi(`/api/instrument/${encodeURIComponent(code)}`);
  const box = root.querySelector('#inst-content');
  if (!res.ok) {
    box.innerHTML = `<div class="warn-box">${esc(res.error || '查無此標的')}</div>`;
    return;
  }

  const {
    stock: st, ohlcv, indicators: ind, signal: sig, fundamental: fg,
    chip20, ownership, revenueHistory, peers, aiBrief, priceSource,
    lohas, aiRadar, peRiver, beta, winDaysStats, tdcc, divHistory, etfHoldings, stockNews,
    sankey, targetForecast, analystConsensus, bigOrderFlow, peerCompare,
  } = res;
  let subTab = 'ov';
  let chipKey = 'foreign';
  let peerMetric = 'turnoverYi';
  const kPrefs = ctx.getKlinePrefs();

  box.innerHTML = `
    <!-- Stock Header -->
    <section class="card" style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 style="margin:0;font-size:24px">${esc(st.name)} <span class="mono" style="color:var(--muted);font-size:18px">${st.code}</span></h2>
            <span class="pill teal">${st.market === 'TSE' ? '上市' : '上櫃'} · ${esc(st.industry)}</span>
            <span class="pill">${esc(st.size)}${st.mgmtStyle ? ` · ${esc(st.mgmtStyle)}` : ''}</span>
            ${fg.grade ? `<span class="pill purple">基本面 ${fg.grade}${fg.score != null ? ` (${fg.score})` : ''}</span>` : ''}
            ${sig.eligible ? `<span class="pill rose">量化 ${sig.grade} 級訊號 (${sig.score}分)</span>` : ''}
          </div>
          <div style="display:flex;align-items:baseline;gap:12px;margin-top:10px;flex-wrap:wrap">
            <strong style="font-size:32px" class="${chgCls(st.changePct)}">${fmt(st.close)}</strong>
            <span class="${chgCls(st.changePct)}" style="font-size:15px;font-weight:750">${st.change >= 0 ? '▲ +' : '▼ '}${fmt(st.change)} (${st.changePct >= 0 ? '+' : ''}${st.changePct.toFixed(2)}%)</span>
            <span class="card-sub">成交 ${fmtInt(st.volumeLots)} 張 · 成交額 ${fmt((st.turnover || 0) / 1e8, 2)} 億 · 日期 ${esc(st.day)}</span>
          </div>
          <div class="chip-group" style="margin-top:10px">
            ${beta != null ? `<span class="pill">Beta <b>${beta}</b>（相對大盤）</span>` : ''}
            ${winDaysStats ? `<span class="pill">近 1 年上漲 <b>${winDaysStats.up}/${winDaysStats.total}</b> 天（勝率 ${winDaysStats.upPct}%）</span>` : ''}
            ${etfHoldings ? `<span class="pill gold">基金規模 <b>${fmtYi(etfHoldings.aumYi)}</b> · 淨值 ${fmt(etfHoldings.nav)} · 折溢價 <b class="${chgCls(etfHoldings.premDiscPct)}">${etfHoldings.premDiscPct >= 0 ? '+' : ''}${etfHoldings.premDiscPct}%</b></span>` : ''}
            ${lohas?.valid ? `<span class="pill ${lohas.tone === 'hot' || lohas.tone === 'warm' ? 'rose' : 'teal'}">五線譜：${esc(lohas.zone.split('（')[0])}</span>` : ''}
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn sm" id="in-star">${ctx.isWatched(st.code) ? '★ 已在自選' : '☆ 加入自選'}</button>
          <button class="btn sm primary" id="in-ai-ask">🤖 AI 深度診斷</button>
          <button class="btn sm" id="in-pk">⚔️ 加入 PK</button>
          <button class="btn sm" id="in-alert">⏰ 提醒</button>
          <button class="btn sm teal" id="in-paper">🦆 模擬倉</button>
          <button class="btn sm" id="in-bt">🧪 回測</button>
        </div>
      </div>
    </section>

    <!-- Full Interactive K-Line -->
    <section class="card" style="margin-bottom:14px">
      <div class="card-head">
        <h3>🕯️ 互動式多週期 K 線與技術副圖</h3>
        <span class="card-sub">${esc(priceSource)}</span>
      </div>
      <div id="inst-kline"></div>
    </section>

    <!-- 5 Research Sub-tabs -->
    <div class="subtabs" id="inst-tabs">
      ${[['ov', '總覽・五線譜・目標價與 AI 雷達'], ['tech', '技術指標診斷'], ['chip', '籌碼・大單資金與集保大戶'], ['fin', st.size === 'ETF' ? 'ETF 持股・淨值與股利' : '財報・桑基圖・PE 河流與股利'], ['co', '行業對比・新聞與筆記']].map(([k, l]) =>
        `<button class="${k === subTab ? 'on' : ''}" data-it="${k}">${l}</button>`
      ).join('')}
    </div>
    <div id="inst-tab-body"></div>
  `;

  mountInteractiveKline(box.querySelector('#inst-kline'), ohlcv, kPrefs, () => ctx.saveKlinePrefs(kPrefs));

  box.querySelector('#in-star').onclick = e => {
    ctx.toggleWatch(st.code);
    e.target.textContent = ctx.isWatched(st.code) ? '★ 已在自選' : '☆ 加入自選';
  };
  box.querySelector('#in-ai-ask').onclick = () => {
    ctx.state.pendingChatPrompt = `深度診斷 ${st.code} ${st.name} 的技術面、估值與買賣點`;
    ctx.navigate('aichat');
  };
  box.querySelector('#in-pk').onclick = () => {
    ctx.addToCompare(st.code);
    ctx.openCompare();
  };
  box.querySelector('#in-alert').onclick = () => ctx.openAlertModal(st.code, st.close);
  box.querySelector('#in-paper').onclick = () => {
    ctx.state.paperPreset = { code: st.code, qty: 100, reason: `由個股深度研究（${st.name} ${st.code}）轉入模擬練習` };
    ctx.navigate('paper');
  };
  box.querySelector('#in-bt').onclick = () => {
    ctx.state.btCode = st.code;
    ctx.navigate('backtest');
  };

  const drawSub = () => {
    const tb = box.querySelector('#inst-tab-body');
    if (subTab === 'ov') {
      tb.innerHTML = `
        <div class="grid g-12" style="margin-bottom:14px">
          <!-- 樂活五線譜 -->
          <section class="card c-7">
            <div class="card-head">
              <div>
                <h3>🎼 樂活五線譜（線性迴歸 ±1SD / ±2SD）</h3>
                <div class="card-sub">${lohas?.valid ? `樣本起自 ${esc(lohas.startDate)} · 變異係數 CV ${lohas.cvPct}% · 判定係數 R² ${lohas.r2}` : '暫無資料'}</div>
              </div>
              ${lohas?.valid ? `<span class="pill ${lohas.tone === 'hot' || lohas.tone === 'warm' ? 'rose' : 'teal'}">${esc(lohas.zone)}</span>` : ''}
            </div>
            <div id="inst-lohas" style="min-height:220px"></div>
            ${lohas?.valid ? `
              <div class="grid g-3" style="gap:8px;margin-top:8px;font-size:12px">
                <div class="card soft" style="padding:7px 10px"><span class="card-sub">趨勢中線 TL</span><br><b>${fmt(lohas.latest.tl)} 元</b></div>
                <div class="card soft" style="padding:7px 10px"><span class="card-sub">距 +2SD 上軌</span><br><b class="up">${lohas.distUpperPct >= 0 ? '+' : ''}${lohas.distUpperPct}%</b></div>
                <div class="card soft" style="padding:7px 10px"><span class="card-sub">高於 -2SD 下軌</span><br><b class="down">+${lohas.distLowerPct}%</b></div>
              </div>` : ''}
          </section>

          <!-- AI 五維策略雷達健檢 -->
          <section class="card c-5">
            <div class="card-head">
              <h3>🧭 AI 五維策略健檢雷達</h3>
              <span class="pill purple">1–5 滿分評估</span>
            </div>
            <div id="inst-radar"></div>
            ${aiRadar ? `
              <div class="card soft" style="padding:10px 12px;font-size:12.5px;line-height:1.65;margin-top:8px">
                ${esc(aiRadar.summary)}
              </div>
              <div style="display:grid;gap:4px;margin-top:8px;font-size:11.5px">
                ${aiRadar.axes.map(a => `<div class="row-between"><span><b>${a.key}</b>（${a.score}/5）</span><span class="card-sub">${esc(a.note)}</span></div>`).join('')}
              </div>` : ''}
          </section>
        </div>

        <!-- 預測目標價扇形圖 + 分析師機構共識評級 -->
        <div class="grid g-12" style="margin-bottom:14px">
          <section class="card c-6">
            <div class="card-head">
              <div>
                <h3>🎯 預測目標價區間（12M 機構共識扇形）</h3>
                <div class="card-sub">${targetForecast ? `目標均價 <b>${fmt(targetForecast.mean)} 元</b>（潛在空間 <b class="${chgCls(targetForecast.upsidePct)}">${targetForecast.upsidePct >= 0 ? '+' : ''}${targetForecast.upsidePct}%</b>）· 區間 ${fmt(targetForecast.low)}～${fmt(targetForecast.high)}` : '—'}</div>
              </div>
              <span class="pill teal">機構預測視角</span>
            </div>
            <div id="inst-tfan" style="min-height:200px"></div>
          </section>

          <section class="card c-6">
            <div class="card-head">
              <h3>🏛️ 分析師機構評級共識與研報</h3>
              <span class="pill rose">${analystConsensus ? `${analystConsensus.label} (${analystConsensus.score})` : '—'}</span>
            </div>
            <div id="inst-consensus"></div>
            <div class="tbl-wrap" style="margin-top:8px;max-height:155px;overflow-y:auto">
              <table>
                <thead><tr><th class="tl">評級日期</th><th class="tl">機構名稱（模擬）</th><th>情境評級</th><th>調整方向</th><th>目標價</th></tr></thead>
                <tbody>
                  ${(analystConsensus?.reports || []).map(r => `
                    <tr>
                      <td class="tl mono card-sub">${esc(r.date)}</td>
                      <td class="tl"><b>${esc(r.broker)}</b></td>
                      <td><span class="pill ${r.rating === '買入' ? 'rose' : r.rating === '增持' ? 'teal' : ''}" style="padding:1px 7px;font-size:10.5px">${esc(r.rating)}</span></td>
                      <td class="card-sub">${esc(r.action)}</td>
                      <td class="mono"><b>${fmt(r.target)}</b></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div class="grid g-12">
          <section class="card c-7">
            <div class="card-head"><h3>🦆 等等鴨綜合研究重點整理</h3><span class="pill teal">規則式客觀彙整</span></div>
            <div style="display:grid;gap:10px;font-size:13.5px;line-height:1.85">
              ${aiBrief.map(p => `<div class="card soft" style="padding:12px 14px">${esc(p)}</div>`).join('')}
            </div>
            <div class="sig-levels" style="margin-top:14px">
              <div><span>參考進場區</span><b>${fmt(sig.entry_low)}–${fmt(sig.entry_high)}</b></div>
              <div><span>ATR 參考停損</span><b class="down">${fmt(sig.stop_loss)} (-${sig.stop_pct}%)</b></div>
              <div><span>目標 1 (1.6R)</span><b class="up">${fmt(sig.target1)}</b></div>
              <div><span>目標 2 (2.8R)</span><b class="up">${fmt(sig.target2)}</b></div>
            </div>
          </section>

          <section class="card c-5">
            <div class="card-head"><h3>🎯 12 項量化條件檢核（${sig.score} 分 · ${sig.grade}）</h3></div>
            ${sig.blocked_reason ? `<div class="warn-box" style="margin-bottom:10px;padding:8px 12px">🚫 規則濾網提示：${esc(sig.blocked_reason)}</div>` : ''}
            <div style="display:grid;gap:6px;max-height:330px;overflow-y:auto">
              ${sig.checks.map(c => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-radius:8px;background:var(--soft);font-size:12px">
                  <div><b>${c.passed ? '✅' : '⬜'} ${esc(c.name)}</b><div class="card-sub">${esc(c.detail)}</div></div>
                  <span class="mono" style="font-weight:700;color:${c.passed ? 'var(--teal-dark)' : 'var(--muted)'}">${c.passed ? '+' + c.points : '0'}</span>
                </div>
              `).join('')}
            </div>
          </section>
        </div>
      `;
      renderLohasFiveLines(tb.querySelector('#inst-lohas'), lohas);
      if (aiRadar?.axes) renderPentagonRadar(tb.querySelector('#inst-radar'), aiRadar.axes);
      renderTargetForecastFan(tb.querySelector('#inst-tfan'), targetForecast);
      renderConsensusBar(tb.querySelector('#inst-consensus'), analystConsensus);
    } else if (subTab === 'tech') {
      const rows = [
        ['均線排列', ind.alignment, ind.align_dir?.includes('bull') ? '多' : ind.align_dir === 'bear' ? '空' : '中性'],
        ['MA5 / MA20 / MA60', `${fmt(ind.ma5)} / ${fmt(ind.ma20)} / ${fmt(ind.ma60)}`, ind.close > ind.ma20 ? '多' : '空'],
        ['布林通道 (20,2)', `上軌 ${fmt(ind.bb_up)} / 下軌 ${fmt(ind.bb_lo)}`, ind.close > ind.bb_up ? '偏熱' : ind.close < ind.bb_lo ? '超賣' : '區間'],
        ['MACD 柱狀體', `DIF ${fmt(ind.macd_dif, 3)} / OSC ${fmt(ind.macd_osc, 3)}`, ind.macd_osc > 0 ? '多' : '空'],
        ['RSI (14) / RSI (6)', `${fmt(ind.rsi14, 1)} / ${fmt(ind.rsi6, 1)}`, ind.rsi14 > 72 ? '偏熱' : ind.rsi14 < 30 ? '超賣' : ind.rsi14 >= 50 ? '多' : '中性'],
        ['KD (9,3,3)', `K ${fmt(ind.k, 1)} / D ${fmt(ind.d, 1)}`, ind.k >= ind.d ? '多' : '空'],
        ['趨勢強度 ADX (14)', `${fmt(ind.adx14, 1)}`, ind.adx14 >= 22 ? '趨勢明確' : '盤整'],
        ['波動率 ATR (14)', `${fmt(ind.atr14)} 元（占股價 ${ind.atr_pct}%）`, ind.atr_pct > 4 ? '高波動' : '溫和'],
        ['量比 (vs 20日均量)', `${ind.vol_ratio}x`, ind.vol_ratio >= 1.2 ? '放量' : '量縮'],
        ['20MA 乖離與追高風險', `乖離 ${ind.bias20 >= 0 ? '+' : ''}${ind.bias20}%（${ind.atr_dist_ma20} ATR）`, `追高風險：${ind.chase_risk}`],
      ];
      tb.innerHTML = `<section class="card">
        <div class="card-head"><h3>📐 全技術面指標判讀</h3></div>
        <div class="tbl-wrap"><table>
          <thead><tr><th class="tl">指標項目</th><th class="tl">最新數值</th><th>狀態判讀</th></tr></thead>
          <tbody>
            ${rows.map(([k, v, tag]) => `<tr>
              <td class="tl"><b>${k}</b></td>
              <td class="tl mono">${v}</td>
              <td><span class="pill ${['多', '放量', '趨勢明確'].includes(tag) ? 'rose' : ['空', '高波動'].includes(tag) ? 'teal' : ''}">${tag}</span></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>`;
    } else if (subTab === 'chip') {
      const sumF = chip20.reduce((s, d) => s + d.foreign, 0);
      const sumT = chip20.reduce((s, d) => s + d.trust, 0);
      const sumD = chip20.reduce((s, d) => s + d.dealer, 0);
      const tdccArr = tdcc || [];
      const tdccDiff = tdccArr.length >= 2 ? (tdccArr[tdccArr.length - 1].pct400 - tdccArr[0].pct400) : 0;
      tb.innerHTML = `
        <div class="grid g-12">
          <section class="card c-8">
            <div class="card-head">
              <h3>🏦 近 20 日三大法人買賣超（張）</h3>
              <div class="tabs" id="ch-tabs">
                ${[['foreign', '外資'], ['trust', '投信'], ['dealer', '自營商'], ['total', '合計']].map(([k, l]) => `<button class="${k === chipKey ? 'on' : ''}" data-ck="${k}">${l}</button>`).join('')}
              </div>
            </div>
            <div id="inst-chip-bar"></div>
          </section>
          <section class="card c-4">
            <div class="card-head"><h3>📊 籌碼結構摘要</h3></div>
            <div class="kpi-strip">
              <div class="kpi"><label>外資 20 日累計</label><strong class="${chgCls(sumF)}">${fmtInt(sumF)} 張</strong></div>
              <div class="kpi"><label>投信 20 日累計</label><strong class="${chgCls(sumT)}">${fmtInt(sumT)} 張</strong></div>
              <div class="kpi"><label>自營 20 日累計</label><strong class="${chgCls(sumD)}">${fmtInt(sumD)} 張</strong></div>
              ${ownership.foreignPct != null ? `<div class="kpi"><label>外資持股估計</label><strong>${ownership.foreignPct}%</strong><small>董監約 ${ownership.boardPct}% · 融資使用 ${ownership.marginUsePct}%</small></div>` : ''}
            </div>
          </section>

          <!-- 大單主力資金流向 + 散戶情緒流向 -->
          ${bigOrderFlow ? `
            <section class="card c-6">
              <div class="card-head"><h3>💰 大單主力資金流向（近 40 日・億元）</h3><span class="pill rose">主力資金流</span></div>
              <div class="grid g-3" style="gap:8px;margin-bottom:10px;text-align:center">
                <div class="card soft" style="padding:8px"><span class="card-sub">3 日淨流入</span><br><b class="${chgCls(bigOrderFlow.net3d)}" style="font-size:15px">${bigOrderFlow.net3d >= 0 ? '+' : ''}${bigOrderFlow.net3d} 億</b></div>
                <div class="card soft" style="padding:8px"><span class="card-sub">5 日淨流入</span><br><b class="${chgCls(bigOrderFlow.net5d)}" style="font-size:15px">${bigOrderFlow.net5d >= 0 ? '+' : ''}${bigOrderFlow.net5d} 億</b></div>
                <div class="card soft" style="padding:8px"><span class="card-sub">10 日淨流入</span><br><b class="${chgCls(bigOrderFlow.net10d)}" style="font-size:15px">${bigOrderFlow.net10d >= 0 ? '+' : ''}${bigOrderFlow.net10d} 億</b></div>
              </div>
              <div id="inst-bigflow-bar"></div>
            </section>
            <section class="card c-6">
              <div class="card-head">
                <div>
                  <h3>👥 散戶情緒流向對照（近 40 日）</h3>
                  <div class="card-sub">觀察主力進場與散戶追高／殺低之反向節奏</div>
                </div>
              </div>
              <div id="inst-retail-bar"></div>
            </section>` : ''}

          <section class="card c-12">
            <div class="card-head">
              <div>
                <h3>🐋 集保大戶持股分級（400 張以上／1,000 張以上近 8 週）</h3>
                <div class="card-sub">觀察大戶籌碼是否集中或發散；近 8 週 400 張大戶比率變動 <b class="${chgCls(tdccDiff)}">${tdccDiff >= 0 ? '+' : ''}${tdccDiff.toFixed(1)}%</b></div>
              </div>
              <span class="pill ${tdccDiff >= 0 ? 'rose' : 'teal'}">${tdccDiff >= 0 ? '大戶趨向集中' : '籌碼趨向分散'}</span>
            </div>
            <div class="tbl-wrap">
              <table>
                <thead><tr><th>週次</th><th>400 張以上大戶</th><th>1,000 張超級大戶</th><th>散戶比例估計</th><th class="tl" style="min-width:200px">大戶集中度視覺條</th></tr></thead>
                <tbody>
                  ${tdccArr.map(w => `
                    <tr>
                      <td><b>${esc(w.week)}</b></td>
                      <td style="font-weight:750">${w.pct400}%</td>
                      <td>${w.pct1000}%</td>
                      <td>${w.retailPct}%</td>
                      <td class="tl">
                        <div class="bar-track" style="height:9px">
                          <div class="bar-fill" style="width:${w.pct400}%;background:var(--rose)"></div>
                        </div>
                      </td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      `;
      const drawChipBar = () => renderBarChart(tb.querySelector('#inst-chip-bar'), chip20.map(d => ({ label: d.date.slice(5), value: d[chipKey] })), { height: 210, unit: '張' });
      drawChipBar();
      if (bigOrderFlow) {
        renderBarChart(tb.querySelector('#inst-bigflow-bar'), bigOrderFlow.series.map(d => ({ label: d.date.slice(5), value: d.val })), { height: 175, unit: '億' });
        renderBarChart(tb.querySelector('#inst-retail-bar'), bigOrderFlow.retailSeries.map(d => ({ label: d.date.slice(5), value: d.val })), { height: 215, unit: '億' });
      }
      tb.querySelectorAll('#ch-tabs button').forEach(b => b.onclick = () => {
        chipKey = b.dataset.ck;
        tb.querySelectorAll('#ch-tabs button').forEach(x => x.classList.toggle('on', x === b));
        drawChipBar();
      });
    } else if (subTab === 'fin') {
      const divTableHtml = (divHistory && divHistory.length) ? `
        <section class="card c-12" style="margin-top:14px">
          <div class="card-head">
            <h3>💰 歷年現金股利與填息天數紀錄</h3>
            <span class="card-sub">穩定配息且填息速度較快者，代表現金流與趨勢支撐力較佳</span>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>年度</th><th>現金股利 (元)</th><th>股票股利</th><th>參考殖利率</th><th>填息天數</th></tr></thead>
              <tbody>
                ${divHistory.map(d => `
                  <tr>
                    <td><b>${d.year}</b></td>
                    <td style="font-weight:750">${d.cashDiv > 0 ? fmt(d.cashDiv) : '不配息'}</td>
                    <td>${d.stockDiv > 0 ? fmt(d.stockDiv) : '—'}</td>
                    <td>${d.yieldPct > 0 ? d.yieldPct + '%' : '—'}</td>
                    <td>${d.fillDays != null ? `<span class="pill ${d.fillDays <= 15 ? 'teal' : ''}">${d.fillDays} 天填息</span>` : '—'}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>` : '';

      if (st.size === 'ETF') {
        const eh = etfHoldings || { items: [], aumYi: st.aumYi || 500, nav: st.nav || st.close, premDiscPct: st.premDiscPct || 0, expense: st.expense || 0.35, custodyFee: st.custodyFee || 0.035, mgmtStyle: st.mgmtStyle || '被動式' };
        tb.innerHTML = `
          <div class="grid g-12">
            <section class="card c-6">
              <div class="card-head"><h3>📦 ETF 規模、淨值與折溢價檢視</h3><span class="pill ${eh.mgmtStyle === '主動式' ? 'rose' : 'teal'}">${esc(eh.mgmtStyle)} · ${esc(st.role || 'ETF')}</span></div>
              <div class="grid g-2" style="gap:10px;margin-bottom:14px">
                <div class="kpi hl"><label>基金規模 (AUM)</label><strong>${fmtYi(eh.aumYi)}</strong><small>流動性基礎指標</small></div>
                <div class="kpi"><label>市價 vs 參考淨值</label><strong>${fmt(st.close)} / ${fmt(eh.nav)}</strong><small class="${chgCls(eh.premDiscPct)}">折溢價 ${eh.premDiscPct >= 0 ? '+' : ''}${eh.premDiscPct}%</small></div>
                <div class="kpi"><label>經理費 / 保管費</label><strong>${fmt(eh.expense)}% / ${fmt(eh.custodyFee, 3)}%</strong><small>配息：${esc(st.divFreq || '季配')}</small></div>
                <div class="kpi"><label>參考殖利率 / 波動</label><strong>${fmt(st.yield)}% / ${fmt(st.volAnnual || 14, 1)}%</strong><small>年化基準參考</small></div>
              </div>
              ${Math.abs(eh.premDiscPct) >= 1.0 ? `<div class="warn-box" style="margin-bottom:10px">⚠️ 目前折溢價幅度達 ${eh.premDiscPct}%，建議下單前比對投信官網單日快照預估淨值，避免買貴！</div>` : ''}
              <div class="insight">${esc(st.summary || '指數型／債券型 ETF 應重點檢視追蹤指數、內扣費用率、流動性與資產配置角色。')}</div>
            </section>

            <section class="card c-6">
              <div class="card-head">
                <h3>🧩 前十大持股權重明細</h3>
                <span class="card-sub">點擊台股成分即可直接跳轉個股研究</span>
              </div>
              <div style="display:grid;gap:8px">
                ${eh.items.map(h => {
                  const isLink = /^\d{4}[A-Z]?$/.test(h.code);
                  return `
                    <div>
                      <div class="row-between" style="font-size:12.5px;margin-bottom:3px">
                        <span>${isLink ? `<button class="stock-link" data-open-inst="${esc(h.code)}">${esc(h.name)} <small>${esc(h.code)}</small></button>` : `<b>${esc(h.name)}</b> <small class="card-sub">${esc(h.code)}</small>`}</span>
                        <b class="mono">${h.weight.toFixed(1)}%</b>
                      </div>
                      <div class="bar-track" style="height:8px"><div class="bar-fill" style="width:${Math.min(100, h.weight * 1.5)}%;background:${h.code === 'OTHER' ? 'var(--muted)' : 'var(--teal)'}"></div></div>
                    </div>`;
                }).join('')}
              </div>
            </section>
          </div>
          ${divTableHtml}
        `;
        if (peerCompare?.metrics) {
        const drawPeerBars = () => renderPeerMedianBars(tb.querySelector('#inst-peer-bars'), peerCompare.metrics[peerMetric]);
        drawPeerBars();
        tb.querySelectorAll('#inst-pm-tabs button').forEach(b => b.onclick = () => {
          peerMetric = b.dataset.pm;
          tb.querySelectorAll('#inst-pm-tabs button').forEach(x => x.classList.toggle('on', x === b));
          drawPeerBars();
        });
      }
      tb.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
      } else {
        const ratioBar = (lbl, val) => `
          <div style="margin-bottom:12px">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><b>${lbl}</b><b class="mono">${val != null ? fmt(val) + '%' : '—'}</b></div>
            <div class="bar-track" style="height:10px"><div class="bar-fill" style="width:${Math.max(0, Math.min(100, val || 0))}%;background:var(--teal)"></div></div>
          </div>`;
        tb.innerHTML = `
          <div class="grid g-12">
            <!-- 收支構成桑基圖 + 本益比河流圖 雙圖並排 -->
            <section class="card c-6">
              <div class="card-head">
                <div>
                  <h3>🌊 收支構成桑基圖（營收 → 成本／毛利 → 淨利）</h3>
                  <div class="card-sub">${sankey?.valid ? `證交所 ${esc(sankey.period)} 財報實測 · 毛利率 ${sankey.grossPct}% · 估計淨利率 ${sankey.netPct}%` : '暫無財報收支資料'}</div>
                </div>
                <span class="pill rose">財報桑基圖</span>
              </div>
              <div id="inst-sankey" style="min-height:210px"></div>
            </section>

            <section class="card c-6">
              <div class="card-head">
                <div>
                  <h3>🌊 本益比河流圖（PE River 估值位階）</h3>
                  <div class="card-sub">${peRiver?.valid ? `本益比 ${peRiver.currentPe}x · 估計 EPS ${peRiver.epsTtm} 元 · 軌道 ${peRiver.multiples.join('x/')}` : '目前無正數本益比河流'}</div>
                </div>
                <span class="pill gold">越近下緣越便宜</span>
              </div>
              <div id="inst-periver" style="min-height:210px"></div>
            </section>

            <section class="card c-6">
              <div class="card-head"><h3>📑 證交所季報核心比率（${esc(st.finPeriod)}）</h3><span class="pill purple">基本面 ${fg.grade} (${fg.score}分)</span></div>
              <div class="kpi-strip" style="margin-bottom:14px">
                <div class="kpi"><label>毛利率</label><strong>${st.grossMargin != null ? fmt(st.grossMargin) + '%' : '—'}</strong></div>
                <div class="kpi"><label>營業利益率</label><strong>${st.margin != null ? fmt(st.margin) + '%' : '—'}</strong></div>
                <div class="kpi"><label>負債比率</label><strong>${st.debtRatio != null ? fmt(st.debtRatio) + '%' : '—'}</strong></div>
                <div class="kpi"><label>基本 EPS</label><strong>${st.eps != null ? fmt(st.eps) + ' 元' : '—'}</strong></div>
              </div>
              ${ratioBar('毛利率（毛利淨額 ÷ 營收）', st.grossMargin)}
              ${ratioBar('營業利益率（營業利益 ÷ 營收）', st.margin)}
              ${ratioBar('負債比率（負債總計 ÷ 資產總計）', st.debtRatio)}
              <div class="card-sub">估值參考：本益比 <b>${st.pe ?? '—'}</b> · 股價淨值比 <b>${st.pb ?? '—'}</b> · 估算殖利率 <b>${st.yield != null ? st.yield + '%' : '—'}</b></div>
            </section>
            <section class="card c-6">
              <div class="card-head"><h3>📈 近 12 個月營收年增率 YoY (%)</h3><span class="card-sub">單月 ${st.growth != null ? (st.growth >= 0 ? '+' : '') + st.growth + '%' : '—'} · 累計 ${st.ytd != null ? (st.ytd >= 0 ? '+' : '') + st.ytd + '%' : '—'}</span></div>
              <div id="inst-rev-bar"></div>
              <div style="display:grid;gap:8px;margin-top:12px">
                ${Object.entries(fg.parts || {}).map(([k, p]) => `
                  <div class="card soft" style="padding:8px 11px;display:flex;justify-content:space-between;align-items:center">
                    <div><b>${k}（權重 ${p.weight}%）</b><div class="card-sub">${(p.tags || []).join(' · ') || '—'}</div></div>
                    <strong class="mono">${p.score} 分</strong>
                  </div>
                `).join('')}
              </div>
            </section>
          </div>
          ${divTableHtml}
        `;
        renderIncomeSankey(tb.querySelector('#inst-sankey'), sankey);
        renderPeRiverChart(tb.querySelector('#inst-periver'), peRiver);
        renderBarChart(tb.querySelector('#inst-rev-bar'), revenueHistory.map(r => ({ label: r.period.slice(2), value: r.yoy })), { height: 175, unit: '%' });
      }
    } else {
      const noteKey = `wd5-stock-note-${st.code}`;
      const savedNote = ctx.loadLS(noteKey, '');
      tb.innerHTML = `
        <div class="grid g-12">
          <section class="card c-7">
            <div class="card-head">
              <div>
                <h3>🏢 行業對比與中值線（${esc(st.industry)}）</h3>
                <div class="card-sub">虛線為同產業全體中位數，粉紅條為目前檢視標的</div>
              </div>
              <div class="chip-group">
                ${peerCompare ? `<div class="tabs" id="inst-pm-tabs">
                  ${Object.entries(peerCompare.metrics).map(([k, m]) => `<button class="${k === peerMetric ? 'on' : ''}" data-pm="${k}">${esc(m.label.split(' ')[0])}</button>`).join('')}
                </div>` : ''}
                ${peers.length ? `<button class="btn teal sm" id="inst-pk-peers">⚔️ 同業 PK</button>` : ''}
              </div>
            </div>
            <div id="inst-peer-bars" style="margin-bottom:14px"></div>
            <div class="tbl-wrap"><table>
              <thead><tr><th class="tl">同業公司</th><th>收盤價</th><th>漲跌幅</th><th>月營收年增</th><th>營益率</th><th>本益比</th></tr></thead>
              <tbody>
                ${peers.map(p => `<tr>
                  <td class="tl"><button class="stock-link" data-open-inst="${p.code}">${esc(p.name)} <small>${p.code}</small></button></td>
                  <td class="mono">${fmt(p.close)}</td>
                  <td class="mono ${chgCls(p.changePct)}">${p.changePct >= 0 ? '+' : ''}${p.changePct.toFixed(2)}%</td>
                  <td class="mono">${p.growth != null ? fmt(p.growth, 1) + '%' : '—'}</td>
                  <td class="mono">${p.margin != null ? fmt(p.margin, 1) + '%' : '—'}</td>
                  <td class="mono">${p.pe ?? '—'}</td>
                </tr>`).join('') || '<tr><td colspan="6" style="text-align:center">無同業對照</td></tr>'}
              </tbody>
            </table></div>
          </section>

          <section class="card c-5">
            <div class="card-head">
              <h3>📝 ${esc(st.name)} 個股隨手筆記</h3>
              <span class="card-sub">自動保存在本機</span>
            </div>
            <textarea id="inst-note-ta" rows="5" placeholder="記錄你的買進理由、關鍵支撐價、財報追蹤重點或撤退條件…">${esc(savedNote)}</textarea>
            <div class="chip-group" style="margin-top:8px">
              <button class="btn primary sm" id="inst-note-save">💾 儲存筆記</button>
              <button class="btn sm" id="inst-note-journal">📒 同步寫入研究日誌</button>
            </div>

            <div style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px">
              <b style="font-size:13px">📰 相關焦點與公告追蹤</b>
              <div style="display:grid;gap:7px;margin-top:8px">
                ${(stockNews || []).map(n => `
                  <div class="card soft" style="padding:9px 11px;font-size:12px">
                    <div class="row-between" style="margin-bottom:3px"><span class="pill" style="padding:1px 6px;font-size:10px">${esc(n.source)}</span><span class="card-sub">${esc(n.time)}</span></div>
                    <div style="font-weight:650;line-height:1.5">${esc(n.title)}</div>
                  </div>`).join('')}
              </div>
            </div>
          </section>
        </div>
      `;
      if (peerCompare?.metrics) {
        const drawPeerBars = () => renderPeerMedianBars(tb.querySelector('#inst-peer-bars'), peerCompare.metrics[peerMetric]);
        drawPeerBars();
        tb.querySelectorAll('#inst-pm-tabs button').forEach(b => b.onclick = () => {
          peerMetric = b.dataset.pm;
          tb.querySelectorAll('#inst-pm-tabs button').forEach(x => x.classList.toggle('on', x === b));
          drawPeerBars();
        });
      }
      tb.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
      const pkPeersBtn = tb.querySelector('#inst-pk-peers');
      if (pkPeersBtn) pkPeersBtn.onclick = () => ctx.openCompare([st.code, ...peers.slice(0, 4).map(p => p.code)]);
      tb.querySelector('#inst-note-save').onclick = () => {
        ctx.saveLS(noteKey, tb.querySelector('#inst-note-ta').value);
        ctx.toast(`已儲存 ${st.code} 隨手筆記`);
      };
      tb.querySelector('#inst-note-journal').onclick = () => {
        const txt = tb.querySelector('#inst-note-ta').value.trim();
        if (!txt) { ctx.toast('請先輸入筆記內容'); return; }
        ctx.saveLS(noteKey, txt);
        ctx.addJournalNote({ title: `個股筆記：${st.code} ${st.name}（收 ${fmt(st.close)}）`, text: txt });
        ctx.toast('已同步寫入「我的研究筆記」');
      };
    }
  };

  drawSub();
  box.querySelectorAll('#inst-tabs button').forEach(b => b.onclick = () => {
    subTab = b.dataset.it;
    box.querySelectorAll('#inst-tabs button').forEach(x => x.classList.toggle('on', x === b));
    drawSub();
  });
}

/* ===================== 2. 基本面雷達 (Radar — 1,053+ 檔快照中的資料) ===================== */

export async function renderRadar(root, ctx) {
  let kind = 'all', sector = '', q = '', sortBy = 'score';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">FUNDAMENTAL RADAR · 證交所盤後基本面掃描</div>
        <h2>基本面雷達</h2>
        <p>不看雜訊、專看營收與獲利體質：整合證交所 1,053+ 家上市一般業財報、月營收與估值。標註「雙過關」代表同時通過量化技術訊號！</p>
      </div>
      <div class="tabs" id="rd-kind-tabs">
        ${[['all', '全部'], ['momentum', '營收動能'], ['accel', '營收加速'], ['high_yield', '高息低PE'], ['dual', '技術+基本面雙過關'], ['profitable', '營收成長且獲利']].map(([k, l]) =>
          `<button class="${k === kind ? 'on' : ''}" data-rk="${k}">${l}</button>`
        ).join('')}
      </div>
    </div>

    <section class="card">
      <div class="grid g-4" style="gap:10px;margin-bottom:14px">
        <input id="rd-q" type="search" placeholder="搜尋代號或公司名…">
        <select id="rd-sec"><option value="">全部產業</option></select>
        <select id="rd-sort">
          <option value="score">排序：基本面綜合分</option>
          <option value="turnover">排序：成交金額</option>
          <option value="growth">排序：單月營收年增</option>
          <option value="margin">排序：營業利益率</option>
          <option value="yield">排序：估算殖利率</option>
          <option value="pe">排序：本益比由低到高</option>
        </select>
        <div class="card soft" style="padding:8px 12px;display:flex;align-items:center;justify-content:space-between;font-size:12px" id="rd-summary">載入中…</div>
      </div>
      <div class="bar-track" style="height:8px;margin-bottom:12px" id="rd-bar"></div>
      <div class="tbl-wrap" id="rd-tbl">載入中…</div>
    </section>
  `;

  const load = async () => {
    const qs = new URLSearchParams({ kind, sector, q, sort: sortBy });
    const d = await ctx.getApi('/api/radar?' + qs.toString());
    const sel = root.querySelector('#rd-sec');
    if (sel.options.length <= 1) {
      d.sectors.forEach(s => { const o = document.createElement('option'); o.value = s; o.textContent = s; sel.appendChild(o); });
    }
    const upPct = d.total ? (d.up / d.total * 100) : 0;
    const dnPct = d.total ? (d.down / d.total * 100) : 0;
    root.querySelector('#rd-summary').innerHTML = `<span>符合 <b>${d.total}</b> 檔</span><span><b class="up">漲 ${d.up}</b> · <b class="down">跌 ${d.down}</b></span>`;
    root.querySelector('#rd-bar').innerHTML = `<div class="bar-fill" style="width:${upPct}%;background:var(--up)"></div><div class="bar-fill" style="width:${100 - upPct - dnPct}%;background:var(--line-strong)"></div><div class="bar-fill" style="width:${dnPct}%;background:var(--down)"></div>`;

    root.querySelector('#rd-tbl').innerHTML = `<table>
      <thead><tr><th>自選</th><th class="tl">代號／公司</th><th class="tl">產業</th><th>收盤</th><th>月營收年增</th><th>累計年增</th><th>營益率</th><th>PE</th><th>殖利率</th><th>基本面</th><th>操作</th></tr></thead>
      <tbody>
        ${d.rows.slice(0, 80).map(r => `<tr>
          <td><button class="btn sm ghost" data-star="${r.code}" style="font-size:16px">${ctx.isWatched(r.code) ? '★' : '☆'}</button></td>
          <td class="tl">
            <button class="stock-link" data-open-inst="${r.code}">${esc(r.name)} <small>${r.code}</small></button>
            ${r.hasSignal ? '<span class="pill rose" style="padding:1px 6px;font-size:10px;margin-left:4px">雙過關</span>' : ''}
          </td>
          <td class="tl card-sub">${esc(r.industry)}</td>
          <td class="mono"><b>${fmt(r.close)}</b><div class="${chgCls(r.changePct)}" style="font-size:11px">${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}%</div></td>
          <td class="mono ${chgCls(r.growth || 0)}">${r.growth != null ? (r.growth >= 0 ? '+' : '') + fmt(r.growth, 1) + '%' : '—'}</td>
          <td class="mono">${r.ytd != null ? (r.ytd >= 0 ? '+' : '') + fmt(r.ytd, 1) + '%' : '—'}</td>
          <td class="mono">${r.margin != null ? fmt(r.margin, 1) + '%' : '—'}</td>
          <td class="mono">${r.pe ?? '—'}</td>
          <td class="mono">${r.yield != null ? fmt(r.yield, 1) + '%' : '—'}</td>
          <td><span class="pill ${r.grade === '強' ? 'rose' : r.grade === '偏強' ? 'teal' : ''}">${r.grade} ${r.score}</span></td>
          <td><button class="btn sm ghost" data-paper="${r.code}">模擬倉 →</button></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
    root.querySelectorAll('#rd-tbl [data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
    root.querySelectorAll('#rd-tbl [data-star]').forEach(b => b.onclick = () => { ctx.toggleWatch(b.dataset.star); b.textContent = ctx.isWatched(b.dataset.star) ? '★' : '☆'; });
    root.querySelectorAll('#rd-tbl [data-paper]').forEach(b => b.onclick = () => { ctx.state.paperPreset = { code: b.dataset.paper, qty: 100, reason: '基本面雷達篩選研究' }; ctx.navigate('paper'); });
  };
  load();

  root.querySelectorAll('#rd-kind-tabs button').forEach(b => b.onclick = () => {
    kind = b.dataset.rk;
    root.querySelectorAll('#rd-kind-tabs button').forEach(x => x.classList.toggle('on', x === b));
    load();
  });
  root.querySelector('#rd-q').oninput = e => { q = e.target.value; load(); };
  root.querySelector('#rd-sec').onchange = e => { sector = e.target.value; load(); };
  root.querySelector('#rd-sort').onchange = e => { sortBy = e.target.value; load(); };
}

/* ===================== 3. 自選股與到價提醒 (Watchlist) ===================== */

export async function renderWatchlist(root, ctx) {
  let mainTab = 'list', viewMode = 'cards';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">WATCHLIST & PRICE ALERTS</div>
        <h2>自選股與到價提醒</h2>
        <p>追蹤你感興趣的股票與新手配置標的，設定上漲突破或下跌拉回提醒價，自動監控重訊與訊號動態。</p>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <div class="tabs" id="wl-tabs">
          <button class="on" data-wt="list">自選清單</button>
          <button data-wt="alerts">到價提醒 (${ctx.getAlerts().length})</button>
          <button data-wt="news">自選股公告</button>
        </div>
        <button class="btn primary sm" id="wl-new-alert">＋ 新增到價提醒</button>
      </div>
    </div>
    <div id="wl-body"></div>
  `;

  root.querySelector('#wl-new-alert').onclick = () => ctx.openAlertModal('', null, () => draw());

  const draw = async () => {
    const body = root.querySelector('#wl-body');
    const codes = ctx.getWatchlist();
    if (mainTab === 'list') {
      if (!codes.length) {
        body.innerHTML = `<div class="card" style="text-align:center;padding:40px">
          <h3>還沒有自選股</h3>
          <p class="card-sub">你可以透過「新手配置問卷」一鍵加入，或點下方加入常用示範清單。</p>
          <div style="display:flex;justify-content:center;gap:10px;margin-top:14px">
            <button class="btn primary" id="wl-go-wiz">前往新手配置問卷</button>
            <button class="btn" id="wl-add-starter">加入示範自選（0050 / 00679B / 2330 / 2454）</button>
          </div>
        </div>`;
        body.querySelector('#wl-go-wiz').onclick = () => ctx.navigate('wizard');
        body.querySelector('#wl-add-starter').onclick = () => { ['0050', '00679B', '2330', '2454'].forEach(c => ctx.toggleWatch(c, true)); draw(); };
        return;
      }
      const { items } = await ctx.getApi(`/api/watchlist/quotes?codes=${encodeURIComponent(codes.join(','))}`);
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
          <form id="wl-quick-add" style="display:flex;gap:8px;max-width:300px">
            <input id="wl-add-in" type="text" placeholder="輸入代號快速加入（如 2317）">
            <button class="btn sm" type="submit">加入</button>
          </form>
          <div class="tabs">
            <button class="${viewMode === 'cards' ? 'on' : ''}" id="wl-vc">卡片檢視</button>
            <button class="${viewMode === 'table' ? 'on' : ''}" id="wl-vt">列表檢視</button>
          </div>
        </div>
        ${viewMode === 'cards' ? `
          <div class="grid g-3">
            ${items.map(s => `
              <div class="card" style="display:flex;flex-direction:column;gap:10px">
                <div style="display:flex;justify-content:space-between;align-items:flex-start">
                  <div>
                    <button class="stock-link" data-open-inst="${s.code}" style="font-size:16px">${esc(s.name)} <small>${s.code}</small></button>
                    <div class="card-sub">${esc(s.industry)} · ${esc(s.size)}</div>
                  </div>
                  <button class="btn sm ghost" data-rm-wl="${s.code}" title="移除自選">✕</button>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:flex-end">
                  <div>
                    <strong style="font-size:24px" class="${chgCls(s.changePct)}">${fmt(s.close)}</strong>
                    <div class="${chgCls(s.changePct)}" style="font-size:12px;font-weight:700">${s.change >= 0 ? '+' : ''}${fmt(s.change)} (${s.changePct >= 0 ? '+' : ''}${s.changePct.toFixed(2)}%)</div>
                  </div>
                  ${sparkSvg(s.spark, s.changePct >= 0 ? 'var(--up)' : 'var(--down)', 92, 30)}
                </div>
                <div style="display:flex;gap:6px;border-top:1px solid var(--line);padding-top:10px">
                  <button class="btn sm" style="flex:1" data-al="${s.code}" data-px="${s.close}">⏰ 到價提醒</button>
                  <button class="btn sm teal" style="flex:1" data-open-inst="${s.code}">深度研究 →</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `
          <section class="card"><div class="tbl-wrap"><table>
            <thead><tr><th class="tl">標的</th><th class="tl">產業</th><th>收盤</th><th>漲跌幅</th><th>營收年增</th><th>PE</th><th>操作</th></tr></thead>
            <tbody>${items.map(s => `<tr>
              <td class="tl"><button class="stock-link" data-open-inst="${s.code}">${esc(s.name)} <small>${s.code}</small></button></td>
              <td class="tl card-sub">${esc(s.industry)}</td>
              <td class="mono"><b>${fmt(s.close)}</b></td>
              <td class="mono ${chgCls(s.changePct)}">${s.changePct >= 0 ? '+' : ''}${s.changePct.toFixed(2)}%</td>
              <td class="mono">${s.growth != null ? fmt(s.growth, 1) + '%' : '—'}</td>
              <td class="mono">${s.pe ?? '—'}</td>
              <td><button class="btn sm" data-al="${s.code}" data-px="${s.close}">⏰</button> <button class="btn sm ghost" data-rm-wl="${s.code}">移除</button></td>
            </tr>`).join('')}</tbody>
          </table></div></section>
        `}
      `;
      body.querySelector('#wl-quick-add').onsubmit = e => {
        e.preventDefault();
        const c = body.querySelector('#wl-add-in').value.trim().toUpperCase();
        if (c) { ctx.toggleWatch(c, true); draw(); }
      };
      body.querySelector('#wl-vc').onclick = () => { viewMode = 'cards'; draw(); };
      body.querySelector('#wl-vt').onclick = () => { viewMode = 'table'; draw(); };
      body.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
      body.querySelectorAll('[data-rm-wl]').forEach(b => b.onclick = () => { ctx.toggleWatch(b.dataset.rmWl, false); draw(); });
      body.querySelectorAll('[data-al]').forEach(b => b.onclick = () => ctx.openAlertModal(b.dataset.al, Number(b.dataset.px), () => draw()));
    } else if (mainTab === 'alerts') {
      const als = ctx.getAlerts();
      body.innerHTML = `<section class="card">
        <div class="card-head"><h3>⏰ 已設定的到價提醒（${als.length} 筆）</h3><span class="card-sub">新手配置問卷產生的回檔加碼點也會集中顯示於此</span></div>
        ${als.length ? `<div class="tbl-wrap"><table>
          <thead><tr><th class="tl">標的</th><th>上漲突破價</th><th>下跌回檔價</th><th class="tl">備註</th><th>刪除</th></tr></thead>
          <tbody>${als.map(a => `<tr>
            <td class="tl"><button class="stock-link" data-open-inst="${a.code}">${esc(a.code)}</button></td>
            <td class="mono up">${a.above ? fmt(a.above) : '—'}</td>
            <td class="mono down">${a.below ? fmt(a.below) : '—'}</td>
            <td class="tl card-sub">${esc(a.note || '—')}</td>
            <td><button class="btn sm ghost" data-del-al="${a.id}">刪除</button></td>
          </tr>`).join('')}</tbody>
        </table></div>` : '<div class="card-sub" style="padding:24px;text-align:center">尚無到價提醒，點擊右上角「＋ 新增到價提醒」或由新手問卷一鍵建立。</div>'}
      </section>`;
      body.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
      body.querySelectorAll('[data-del-al]').forEach(b => b.onclick = () => { ctx.removePriceAlert(b.dataset.delAl); draw(); });
    } else {
      const news = await ctx.getApi('/api/news');
      const set = new Set(codes);
      const mine = news.items.filter(n => set.has(n.code));
      body.innerHTML = `<section class="card">
        <div class="card-head"><h3>📢 自選股相關重大訊息（${mine.length} 則）</h3><span class="card-sub">${esc(news.source)}</span></div>
        ${mine.length ? mine.map(n => `<div class="card soft" style="padding:11px 14px;margin-bottom:8px">
          <div style="display:flex;justify-content:space-between"><b>${esc(n.name)} (${n.code})</b><span class="card-sub">${n.date} ${n.time}</span></div>
          <div style="margin-top:4px;font-size:13px">${esc(n.subject)}</div>
        </div>`).join('') : '<div class="card-sub" style="padding:24px;text-align:center">你的自選股近期沒有新增重大訊息公告。</div>'}
      </section>`;
    }
  };

  draw();
  root.querySelectorAll('#wl-tabs button').forEach(b => b.onclick = () => {
    mainTab = b.dataset.wt;
    root.querySelectorAll('#wl-tabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
}

/* ===================== 4. 每日盤前／盤後報告 (Report) ===================== */

export async function renderReport(root, ctx) {
  let kind = 'premarket', selDate = '';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">DAILY RESEARCH BRIEFING</div>
        <h2>每日盤前／盤後報告</h2>
        <p>盤前看前一日，盤後才納入當日。切換日期可比較合成樣本，最後一天的盤後報告另附教材快照。</p>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <div class="tabs" id="rp-tabs">
          <button class="on" data-rk="premarket">盤前報告</button>
          <button data-rk="postmarket">盤後報告</button>
        </div>
        <select id="rp-date" style="width:auto;min-width:130px"></select>
        <button class="btn primary sm" id="rp-regen">↻ 立即重新產生</button>
      </div>
    </div>
    <div id="rp-body">載入中…</div>
  `;

  const load = async (force = false) => {
    const d = force
      ? await ctx.postApi('/api/report/generate', { kind, date:selDate })
      : await ctx.getApi(`/api/report?kind=${kind}&date=${encodeURIComponent(selDate)}`);
    const sel = root.querySelector('#rp-date');
    if (sel.options.length === 0) {
      d.dates.forEach(x => { const o = document.createElement('option'); o.value = x.date; o.textContent = x.date; sel.appendChild(o); });
    }
    sel.value = d.date;

    root.querySelector('#rp-body').innerHTML = `
      <section class="card rose-tint" style="margin-bottom:16px">
        <div class="eyebrow">${kind === 'premarket' ? 'PRE-MARKET BRIEF' : 'POST-MARKET BRIEF'} · ${esc(d.date)} · 產生時間 ${esc(d.generatedAt)}</div>
        <h3 style="margin:6px 0 0;font-size:19px">${esc(d.headline)}</h3>
      </section>
      <div class="grid g-2" style="margin-bottom:16px">
        ${d.sections.map(s => `
          <section class="card">
            <div class="card-head"><h3>${esc(s.title)}</h3></div>
            <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.9;color:var(--ink-2)">
              ${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}
            </ul>
          </section>
        `).join('')}
      </div>
      <div class="grid g-2">
        <section class="card">
          <div class="card-head"><h3>🚀 領漲產業 Top 5</h3></div>
          ${d.topSectors.map(s => `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line);font-size:13px"><b>${esc(s.sector)} <small class="card-sub">${s.leader?'領漲 '+esc(s.leader):'樣本 '+s.count+' 檔'}</small></b><b class="${chgCls(s.avgChg)}">${s.avgChg>=0?'+':''}${s.avgChg.toFixed(2)}%</b></div>`).join('')}
        </section>
        <section class="card">
          <div class="card-head"><h3>🧊 落後產業 Bottom 5</h3></div>
          ${d.bottomSectors.map(s => `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line);font-size:13px"><b>${esc(s.sector)}</b><b class="${chgCls(s.avgChg)}">${s.avgChg >= 0 ? '+' : ''}${s.avgChg.toFixed(2)}%</b></div>`).join('')}
        </section>
      </div>
    `;
  };
  load();

  root.querySelectorAll('#rp-tabs button').forEach(b => b.onclick = () => {
    kind = b.dataset.rk;
    root.querySelectorAll('#rp-tabs button').forEach(x => x.classList.toggle('on', x === b));
    load();
  });
  root.querySelector('#rp-date').onchange = e => { selDate = e.target.value; load(); };
  root.querySelector('#rp-regen').onclick = () => { load(true); ctx.toast('已依本站快照重新彙整報告！'); };
}

/* ===================== 5. 重大訊息公告 (Material News) & 通知中心 (Events) ===================== */

export async function renderNews(root, ctx) {
  const d = await ctx.getApi('/api/news');
  let filter = 'all';
  const wl = new Set(ctx.getWatchlist());

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">TWSE MATERIAL ANNOUNCEMENTS</div>
        <h2>重大訊息公告</h2>
        <p>${esc(d.source)}。自動掃描虧損、減資、處置、違約、更正財報等風險關鍵字。</p>
      </div>
      <div class="tabs" id="nw-tabs">
        <button class="on" data-nf="all">全部 (${d.count})</button>
        <button data-nf="risk">⚠️ 風險關鍵字命中 (${d.riskCount})</button>
        <button data-nf="mine">⭐ 我的自選標的</button>
      </div>
    </div>
    <section class="card"><div class="tbl-wrap" id="nw-tbl"></div></section>
  `;

  const draw = () => {
    const rows = d.items.filter(x => filter === 'all' || (filter === 'risk' && x.isRisk) || (filter === 'mine' && wl.has(x.code)));
    root.querySelector('#nw-tbl').innerHTML = `<table>
      <thead><tr><th class="tl">日期時間</th><th class="tl">股票</th><th class="tl">公告主旨</th><th>風險標記</th></tr></thead>
      <tbody>
        ${rows.map(r => `<tr>
          <td class="tl mono card-sub">${r.date} ${r.time}</td>
          <td class="tl"><button class="stock-link" data-open-inst="${r.code}">${esc(r.name)} <small>${r.code}</small></button></td>
          <td class="tl" style="white-space:normal;max-width:560px">${esc(r.subject)}</td>
          <td>${r.isRisk ? `<span class="pill rose">⚠️ ${esc(r.riskHits.join('、'))}</span>` : '<span class="card-sub">一般</span>'}</td>
        </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;padding:24px">此分類暫無重訊公告</td></tr>'}
      </tbody>
    </table>`;
    root.querySelectorAll('#nw-tbl [data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
  };
  draw();
  root.querySelectorAll('#nw-tabs button').forEach(b => b.onclick = () => {
    filter = b.dataset.nf;
    root.querySelectorAll('#nw-tabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
}

export function renderEvents(root, ctx) {
  const draw = () => {
    const list = ctx.getNotifications();
    root.innerHTML = `
      <div class="page-hero">
        <div>
          <div class="eyebrow">NOTIFICATIONS CENTER</div>
          <h2>站內通知中心</h2>
          <p>匯整全球波動警示、到價提醒觸發、盤前掃描結果與系統事件。</p>
        </div>
        <button class="btn sm" id="ev-mark-all">✓ 全部標為已讀</button>
      </div>
      <div class="grid" style="gap:10px">
        ${list.map(n => `
          <div class="card ${n.read ? '' : 'rose-tint'}" style="padding:14px 18px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
            <div>
              <div style="font-weight:750;font-size:14px">${n.level === 'alert' ? '🚨 ' : n.level === 'warn' ? '⚠️ ' : '🔔 '}${esc(n.title)}</div>
              <div class="card-sub" style="margin-top:4px;font-size:12.5px">${esc(n.body)}</div>
            </div>
            <div class="card-sub" style="white-space:nowrap">${esc(n.time)} ${n.read ? '· 已讀' : '· 未讀'}</div>
          </div>
        `).join('')}
      </div>
    `;
    root.querySelector('#ev-mark-all').onclick = () => { ctx.markAllNotificationsRead(); draw(); };
  };
  draw();
}
