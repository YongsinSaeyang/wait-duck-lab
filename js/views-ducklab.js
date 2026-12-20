/**
 * 等等鴨 V4｜保留並全面升級等等鴨 V3.1 原生核心模組：
 *  1) 等等鴨模擬交易室 (Paper Desk)：三秒冷靜核對、5% 下跌情境上限鎖定、合成回放／參考價切換、觀察紀錄、CSV/JSON 匯出
 *  2) 研究工作台與前推驗證 (Duck Lab)：均線回測、8 情境 Shapley 差異分攤、逐日決策回放、單次留出熱圖、多折走勢前推連續帳本
 *  3) 我的研究筆記 (Journal)：統一保存新手配置方案、研究快照與個人心得
 */
import {limitShares} from './practice.js';
import { renderLineChart } from './charts.js';
import {
  PAPER_CAPITAL, PAPER_RULES, PAPER_WAIT_MS, PAPER_TTL_MS,
  makeSyntheticData, validateParams, runMaBacktest, runEightScenariosShapley,
  replayStart, replayProposal, replayConfirm, replayAdvance,
  prepareHoldout, revealHoldout, runWalkForwardAll,
  paperPortfolio, paperEstimate, meanRows, regimeRows,
} from './quant.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => Number.isFinite(n) ? n.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const fmtInt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—';
const pctStr = n => Number.isFinite(n) ? `${n >= 0 ? '+' : ''}${n.toFixed(2)}%` : '—';

/* ===================== 1. 等等鴨模擬交易室 (Paper Trading Desk) ===================== */

export async function renderPaperDesk(root, ctx) {
  const demoBars = makeSyntheticData(2401, 500).rows;
  let mode = ctx.state.paperPreset?.code ? 'stock' : 'demo';
  let symbol = ctx.state.paperPreset?.code || 'DEMO';
  let presetQty = ctx.state.paperPreset?.qty || 100;
  let presetReason = ctx.state.paperPreset?.reason || '';
  ctx.state.paperPreset = null;

  let side = 'buy';
  let demoIdx = Number(localStorage.getItem('wd4-paper-idx') || 299);
  let stockQuote = null;
  let stockBars = [];
  let playTimer = null;

  const bookKey = sym => `wd4-paper-log:${sym}`;
  const getLog = sym => ctx.loadLS(bookKey(sym), []);
  const saveLog = (sym, log) => ctx.saveLS(bookKey(sym), log);

  const loadStockQuote = async sym => {
    const res = await ctx.getApi(`/api/instrument/${encodeURIComponent(sym)}`);
    if (res.ok) {
      stockQuote = { symbol: sym, name: res.stock.name, price: res.stock.close, marketTime: res.stock.day, source: '證交所參考收盤（練習試算）' };
      stockBars = res.ohlcv.map(b => ({ date: b.d, close: b.c, open: b.o, high: b.h, low: b.l }));
    } else {
      stockQuote = null;
      stockBars = [];
      ctx.toast(res.error || '查無此台股代碼');
    }
  };

  if (mode === 'stock' && symbol !== 'DEMO') await loadStockQuote(symbol);

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">WAIT-DUCK PAPER DESK · 三秒冷靜覆核機制</div>
        <h2>等等鴨模擬交易室</h2>
        <p>先找依據、設定下跌 5% 可接受損失上限、寫下理由並冷靜等待 3 秒才寫入模擬帳本。可自由切換合成日線回放或任一台股／ETF 練習。</p>
      </div>
      <div class="tabs" id="pk-mode">
        <button class="${mode === 'demo' ? 'on' : ''}" data-pm="demo">合成練習 (DEMO)</button>
        <button class="${mode === 'stock' ? 'on' : ''}" data-pm="stock">台股標的模擬</button>
      </div>
    </div>

    <div id="pk-stock-bar" class="card soft" style="margin-bottom:14px;padding:12px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap" ${mode === 'demo' ? 'hidden' : ''}>
      <label class="card-sub">台股／ETF 代號</label>
      <input id="pk-sym-in" type="text" value="${mode === 'stock' ? esc(symbol) : '2330'}" style="width:120px">
      <button class="btn sm primary" id="pk-load-sym">切換標的</button>
      <button class="btn sm" id="pk-open-bridge">展示說明</button>
      <span class="card-sub" id="pk-sj-note">本頁依標的參考收盤價練習。所有買賣僅在此瀏覽器模擬。</span>
    </div>

    <div class="kpi-strip" id="pk-stats" style="margin-bottom:14px"></div>

    <div class="grid g-12" style="margin-bottom:16px">
      <section class="card c-7">
        <div class="card-head">
          <div>
            <div class="eyebrow" id="pk-sym-lbl"></div>
            <div style="display:flex;align-items:baseline;gap:10px;margin-top:4px">
              <strong id="pk-px" style="font-size:30px"></strong>
              <span id="pk-chg" class="card-sub"></span>
            </div>
          </div>
          <div id="pk-demo-ctl" style="display:flex;gap:8px">
            <button class="btn sm" id="pk-play">▶ 自動回放</button>
            <button class="btn sm teal" id="pk-next">前進一日 →</button>
          </div>
        </div>
        <div class="card-sub" id="pk-time" style="margin-bottom:8px"></div>
        <div id="pk-chart"></div>
        <div class="duck-coach" style="margin-top:12px">
          <img src="assets/duck-portrait.svg" alt="等等鴨">
          <div>
            <b id="pk-sig-lbl"></b>
            <div class="card-sub" id="pk-hint" style="margin-top:3px"></div>
          </div>
        </div>
      </section>

      <section class="card c-5" style="display:flex;flex-direction:column;gap:12px">
        <div class="card-head" style="margin-bottom:0"><h3>📝 模擬委託單</h3><span class="pill rose">僅限練習</span></div>
        <div class="tabs" style="width:100%">
          <button style="flex:1" class="on" id="pk-buy">買入</button>
          <button style="flex:1" id="pk-sell">賣出</button>
        </div>
        <div>
          <label class="card-sub">股數（支援零股 1 股起）</label>
          <input id="pk-qty" type="number" min="1" max="1000000" value="${presetQty}">
        </div>
        <div>
          <label class="card-sub">下跌 5% 可接受部位損失上限（元，超過自動鎖定）</label>
          <input id="pk-cap" type="number" min="1" value="3500">
        </div>
        <div>
          <label class="card-sub">決策理由（必填，留給未來復盤用）</label>
          <input id="pk-reason" type="text" maxlength="140" value="${esc(presetReason)}" placeholder="例如：站上 20MA 且基本面營收加速，先建立第一批">
        </div>
        <div class="card soft" id="pk-est" style="padding:10px 12px;font-size:12.5px;line-height:1.8"></div>
        <button class="btn teal full" id="pk-preview" style="min-height:44px">等等鴨，先冷靜核對這筆 →</button>
        <button class="btn ghost full" id="pk-skip">暫不交易，先記下一筆觀察</button>
      </section>
    </div>

    <!-- 交易紀錄 -->
    <section class="card">
      <div class="card-head">
        <h3 id="pk-book-title">決策與成交紀錄</h3>
        <div style="display:flex;gap:8px">
          <button class="btn sm" id="pk-exp-csv">匯出 CSV</button>
          <button class="btn sm" id="pk-exp-json">匯出 JSON</button>
          <button class="btn sm ghost" id="pk-reset-book">重置本標的帳本</button>
        </div>
      </div>
      <div id="pk-entries"></div>
    </section>
  `;

  const currentPrice = () => mode === 'demo' ? Number(demoBars[demoIdx].close.toFixed(2)) : (stockQuote?.price || null);
  const currentTime = () => mode === 'demo' ? demoBars[demoIdx].date : (stockQuote?.marketTime || '—');
  const currentRows = () => mode === 'demo' ? demoBars.slice(0, demoIdx + 1) : stockBars;

  const stopPlay = () => { if (playTimer) { clearInterval(playTimer); playTimer = null; root.querySelector('#pk-play').textContent = '▶ 自動回放'; } };

  ctx.onLeave=()=>{stopPlay();const d=document.getElementById('dlg-reconfirm');if(d.open)d.close()};
  const updateTicket = () => {
    const px = currentPrice(), log = getLog(symbol), p = paperPortfolio(log);
    const estEl = root.querySelector('#pk-est'), btn = root.querySelector('#pk-preview');
    btn.disabled = true;
    if (!px) { estEl.textContent = '目前無有效報價，無法試算。'; return; }
    try {
      const qty = root.querySelector('#pk-qty').valueAsNumber;
      const cap = root.querySelector('#pk-cap').valueAsNumber;
      if(side==='buy'&&Number.isSafeInteger(qty)&&qty>0&&Number.isSafeInteger(cap)&&cap>=1&&cap<=1e9){
        const max=limitShares(p,px,cap);
        if(qty>max){
          estEl.innerHTML='超出可用現金或下跌 5% 情境上限，已計入原持股。'+(max?'<button class="btn sm" type="button">改用 '+fmtInt(max)+' 股試算</button>':'目前無法加碼。');
          const b=estEl.querySelector('button');if(b)b.onclick=()=>{root.querySelector('#pk-qty').value=max;updateTicket()};
          return
        }
      }
      const a = paperEstimate(p, side, qty, px);
      if (side === 'buy' && (!Number.isSafeInteger(cap) || cap < 1 || cap > 1e9 || a.shock > cap)) {
        estEl.innerHTML = `<span class="up">⚠️ 風控鎖定：若買後再跌 5%，總持股將減少 <b>NT$ ${fmt(a.shock)}</b>，超過你的上限 NT$ ${fmtInt(cap)}！請縮小股數或調整上限。</span>`;
        return;
      }
      estEl.innerHTML = `預估成交金額 <b style="float:right">NT$ ${fmt(a.gross)}</b><br>教學模擬費用 <b style="float:right">NT$ ${fmt(a.fee)}</b><br>若再跌 5% 部位影響 <b style="float:right">NT$ ${fmt(a.shock)}</b><br>交易後可用現金 <b style="float:right">NT$ ${fmt(a.balance)}</b>`;
      btn.disabled = false;
    } catch (err) {
      estEl.textContent = err.message;
    }
  };

  const draw = () => {
    const log = getLog(symbol), p = paperPortfolio(log), px = currentPrice(), rows = currentRows();
    const openPnl = px && p.shares ? p.shares * px - p.basis : 0;
    root.querySelector('#pk-stats').innerHTML = `
      <div class="kpi hl"><label>可用練習現金</label><strong>NT$ ${fmt(p.balance)}</strong><small>每標的獨立 10 萬本金</small></div>
      <div class="kpi"><label>目前持有股數</label><strong>${fmtInt(p.shares)} 股</strong><small>${p.shares ? `均價 ${fmt(p.basis / p.shares)}` : '目前空手'}</small></div>
      <div class="kpi"><label>未實現損益</label><strong class="${openPnl >= 0 ? 'up' : 'down'}">NT$ ${fmt(openPnl)}</strong></div>
      <div class="kpi"><label>已實現損益</label><strong class="${p.realized >= 0 ? 'up' : 'down'}">NT$ ${fmt(p.realized)}</strong><small>累計費用 NT$ ${fmt(p.fees)}</small></div>
    `;
    root.querySelector('#pk-sym-lbl').textContent = mode === 'demo' ? 'DEMO · 合成日線練習' : `${symbol} ${stockQuote?.name || ''} · 台股模擬練習`;
    root.querySelector('#pk-px').textContent = px ? fmt(px) : '—';
    const prevPx = rows.length >= 2 ? rows.at(-2).close : null;
    const chgPct = px && prevPx ? (px / prevPx - 1) * 100 : null;
    root.querySelector('#pk-chg').textContent = chgPct != null ? `${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}% 較前日` : '';
    root.querySelector('#pk-time').textContent = `${currentTime()} · ${mode === 'demo' ? '合成練習資料（非真實市場）' : (stockQuote?.source || '')}`;
    root.querySelector('#pk-demo-ctl').hidden = mode !== 'demo';

    const [f, s] = PAPER_RULES[p.rule];
    const sigText = rows.length >= s ? (meanRows(rows, rows.length - 1, f) > meanRows(rows, rows.length - 1, s) ? '短均線在高檔（偏多）' : '短均線未超過長均線（觀望）') : '日線資料不足';
    root.querySelector('#pk-sig-lbl').textContent = `策略 v${p.version}（${f}/${s} 日均線）· ${sigText}`;
    root.querySelector('#pk-hint').textContent = p.losses >= 2 ? '最近連續 2 筆賣出虧損，先回頭檢討交易理由與進場節奏。' : p.shares ? `目前持有 ${fmtInt(p.shares)} 股，記得確認跌 5% 的心理承受範圍。` : '尚未持股，可以先觀察或從小股數分批試單開始。';

    const slice = rows.slice(-64);
    renderLineChart(root.querySelector('#pk-chart'), [{ color: '#488579', fill: true, values: slice.map(r => ({ date: r.date.slice(5), value: r.close })) }], { height: 210 });
    updateTicket();

    root.querySelector('#pk-book-title').textContent = `${symbol} · 決策與成交紀錄（${log.length} 筆）`;
    root.querySelector('#pk-entries').innerHTML = log.length ? log.slice().reverse().map(e => `
      <div style="border-top:1px solid var(--line);padding:12px 0">
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted)">
          <span>${new Date(e.at).toLocaleString('zh-TW', { hour12: false })} · v${e.version || 1}</span>
          <span>${esc(e.marketTime || '')}</span>
        </div>
        <div style="font-weight:750;font-size:14px;margin:4px 0">
          ${e.type === 'fill' ? `${e.side === 'buy' ? '買入' : '賣出'} ${fmtInt(e.qty)} 股 × ${fmt(e.price)} 元` : '👀 記錄觀察（未成交）'}
        </div>
        <div style="font-size:12.5px;color:var(--ink-2)">理由：${esc(e.reason)}</div>
        ${e.type === 'fill' ? `<div class="card-sub" style="margin-top:3px">費用 ${fmt(e.fee)} · 交易後持股 ${fmtInt(e.shares)} 股 · 剩餘現金 NT$ ${fmt(e.balance)}${e.side === 'sell' ? ` · 本筆損益 NT$ ${fmt(e.realized)}` : ''}</div>` : ''}
      </div>
    `).join('') : '<div class="card-sub" style="padding:20px;text-align:center">尚無模擬紀錄。每次下單或觀察都會保存在這台瀏覽器中。</div>';
  };

  draw();

  // Mode switching & playback
  root.querySelectorAll('#pk-mode button').forEach(b => b.onclick = async () => {
    stopPlay();
    mode = b.dataset.pm;
    root.querySelectorAll('#pk-mode button').forEach(x => x.classList.toggle('on', x === b));
    root.querySelector('#pk-stock-bar').hidden = mode === 'demo';
    if (mode === 'demo') { symbol = 'DEMO'; }
    else { symbol = root.querySelector('#pk-sym-in').value.trim().toUpperCase() || '2330'; await loadStockQuote(symbol); }
    draw();
  });
  root.querySelector('#pk-load-sym').onclick = async () => {
    const s = root.querySelector('#pk-sym-in').value.trim().toUpperCase();
    if (!s) return;
    symbol = s; await loadStockQuote(symbol); draw();
  };
  root.querySelector('#pk-open-bridge').onclick = () => document.getElementById('dlg-bridge').showModal();
  root.querySelector('#pk-next').onclick = () => {
    if (demoIdx < demoBars.length - 1) { demoIdx++; localStorage.setItem('wd4-paper-idx', String(demoIdx)); draw(); }
  };
  root.querySelector('#pk-play').onclick = e => {
    if (playTimer) return stopPlay();
    e.target.textContent = 'Ⅱ 暫停回放';
    playTimer = setInterval(() => {
      if (demoIdx >= demoBars.length - 1) return stopPlay();
      demoIdx++; localStorage.setItem('wd4-paper-idx', String(demoIdx)); draw();
    }, 1800);
  };

  root.querySelector('#pk-buy').onclick = () => { side = 'buy'; root.querySelector('#pk-buy').classList.add('on'); root.querySelector('#pk-sell').classList.remove('on'); updateTicket(); };
  root.querySelector('#pk-sell').onclick = () => { side = 'sell'; root.querySelector('#pk-sell').classList.add('on'); root.querySelector('#pk-buy').classList.remove('on'); updateTicket(); };
  root.querySelector('#pk-qty').oninput = updateTicket;
  root.querySelector('#pk-cap').oninput = updateTicket;

  // 3-Second Reconfirm Guard!
  root.querySelector('#pk-preview').onclick = () => {
    stopPlay();
    const reason = root.querySelector('#pk-reason').value.trim();
    if (reason.length < 2) { ctx.toast('先寫一句決策理由，再進覆核頁喔！'); root.querySelector('#pk-reason').focus(); return; }
    const px = currentPrice(), log = getLog(symbol), p = paperPortfolio(log);
    const qty = root.querySelector('#pk-qty').valueAsNumber;
    const cap = root.querySelector('#pk-cap').valueAsNumber;
    let impact;
    try { impact = paperEstimate(p, side, qty, px); } catch (err) { return ctx.toast(err.message); }

    if(side==='buy' && qty>limitShares(p,px,cap)){updateTicket();return}
    const dlg = document.getElementById('dlg-reconfirm');
    const body = document.getElementById('rc-body');
    const chk = document.getElementById('rc-check');
    const tmr = document.getElementById('rc-timer');
    const okBtn = document.getElementById('rc-confirm');
    const cancelBtn = document.getElementById('rc-cancel');

    body.innerHTML = `
      <div style="font-size:18px;font-weight:800;margin-bottom:8px">${esc(symbol)} · ${side === 'buy' ? '買入' : '賣出'} ${fmtInt(qty)} 股 × ${fmt(px)} 元</div>
      <div class="card soft" style="padding:10px 12px;font-size:13px;margin-bottom:10px">理由：${esc(reason)}</div>
      <div class="kpi-strip">
        <div class="kpi"><label>成交金額</label><strong>NT$ ${fmt(impact.gross)}</strong></div>
        <div class="kpi"><label>模擬費用</label><strong>NT$ ${fmt(impact.fee)}</strong></div>
        <div class="kpi"><label>交易後持股</label><strong>${fmtInt(impact.shares)} 股</strong></div>
        <div class="kpi"><label>剩餘現金</label><strong>NT$ ${fmt(impact.balance)}</strong></div>
      </div>
      <div class="warn-box" style="margin-top:10px">若成交後再跌 5%，持股市值將減少 <b>NT$ ${fmt(impact.shock)}</b>${side === 'buy' ? `（你的上限 NT$ ${fmtInt(cap)}）` : `（本筆已實現損益 NT$ ${fmt(impact.realized)}）`}。</div>
    `;
    chk.checked = false; okBtn.disabled = true;
    const startMs = Date.now();
    let tickId = null;

    const refreshGuard = () => {
      const elapsed = Date.now() - startMs;
      if (elapsed >= PAPER_TTL_MS) {
        tmr.textContent = '⚠️ 本次覆核已逾時（30 秒），請取消並重新核對。';
        okBtn.disabled = true;
        clearInterval(tickId);
        return;
      }
      if (elapsed < PAPER_WAIT_MS) {
        tmr.textContent = `🦆 先等一下、想清楚再決定，還需 ${Math.ceil((PAPER_WAIT_MS - elapsed) / 1000)} 秒…`;
        okBtn.disabled = true;
      } else {
        tmr.textContent = `✓ 冷靜期已完成，請勾選上方確認框（還有 ${Math.ceil((PAPER_TTL_MS - elapsed) / 1000)} 秒有效）`;
        okBtn.disabled = !chk.checked;
      }
    };
    chk.onchange = refreshGuard;
    cancelBtn.onclick = () => { clearInterval(tickId); dlg.close(); };
    dlg.onclose = () => clearInterval(tickId);
    okBtn.onclick = () => {
      refreshGuard();if(okBtn.disabled||!dlg.open)return;
      if(currentPrice()!==px || JSON.stringify(getLog(symbol))!==JSON.stringify(log)){
        dlg.close();ctx.toast('價格或持股已變更，請重新確認。');draw();return
      }
      okBtn.disabled=true;
      clearInterval(tickId);
      const next = [...log, {
        id: crypto.randomUUID(), at: new Date().toISOString(), symbol, type: 'fill', side, qty, price: px,
        marketTime: currentTime(), reason, version: p.version, ...impact,
      }];
      saveLog(symbol, next);
      root.querySelector('#pk-reason').value = '';
      dlg.close();
      ctx.toast(`模擬${side === 'buy' ? '買入' : '賣出'} ${qty} 股已寫入本機帳本！`);
      draw();
    };
    refreshGuard();
    tickId = setInterval(refreshGuard, 200);
    dlg.showModal();
  };

  root.querySelector('#pk-skip').onclick = () => {
    const reason = root.querySelector('#pk-reason').value.trim();
    if (!reason) return ctx.toast('請先寫下觀察理由！');
    const log = getLog(symbol), p = paperPortfolio(log);
    saveLog(symbol, [...log, { id: crypto.randomUUID(), at: new Date().toISOString(), symbol, type: 'observe', reason, marketTime: currentTime(), version: p.version }]);
    root.querySelector('#pk-reason').value = '';
    ctx.toast('已記下觀察紀錄，未變動持股。');
    draw();
  };

  root.querySelector('#pk-reset-book').onclick = () => {
    if (!confirm(`重置 ${symbol} 的模擬帳本回到 10 萬元？`)) return;
    saveLog(symbol, []); draw(); ctx.toast('模擬帳本已重置。');
  };
  root.querySelector('#pk-exp-csv').onclick = () => {
    const log = getLog(symbol);
    const csv = '\ufeff時間,類型,標的,方向,股數,價格,費用,現金,理由\r\n' + log.map(e => `${e.at},${e.type},${e.symbol},${e.side || ''},${e.qty || ''},${e.price || ''},${e.fee || ''},${e.balance || ''},"${String(e.reason || '').replaceAll('"', '""')}"`).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `wait-duck-paper-${symbol}.csv`; a.click();
  };
  root.querySelector('#pk-exp-json').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ symbol, log: getLog(symbol) }, null, 2)], { type: 'application/json' })); a.download = `wait-duck-paper-${symbol}.json`; a.click();
  };
}

/* ===================== 2. 研究工作台、Shapley、逐日回放、驗證實驗室 (Duck Lab) ===================== */

export function renderDuckLab(root, ctx) {
  const data = makeSyntheticData(2401, 300);
  let params = ctx.loadLS('wd4-lab-params', { initialCash: 100000, fast: 20, slow: 60, feeBps: 10, slipBps: 5, lot: 1 });
  let tab = 'research';
  let replay = replayStart(params);
  let holdPlan = null, holdRes = null;

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">WAIT DUCK　 /　合成資料實驗室</div>
        <h2>研究工作台・情境 Shapley・逐日回放・前推驗證</h2>
        <p>用固定的合成價格練習，把成本、滑價、1 股 vs 1000 股門檻拆開檢驗，並以單次歷史留出與多折走勢前推防止過度擬合。</p>
      </div>
    </div>
    <div class="subtabs" id="dl-tabs">
      <button class="on" data-dt="research">01 研究工作台</button>
      <button data-dt="compare">02 八情境 Shapley 比較室</button>
      <button data-dt="replay">03 逐日決策回放</button>
      <button data-dt="validation">04 單次留出與多折前推驗證</button>
    </div>
    <div id="dl-body"></div>
  `;

  const draw = () => {
    const body = root.querySelector('#dl-body');
    const res = runMaBacktest(data, params);
    const bh = runMaBacktest(data, params, true);

    if (tab === 'research') {
      body.innerHTML = `
        <div class="grid g-12">
          <section class="card c-4">
            <div class="card-head"><h3>1. 研究規格設定</h3><span class="pill purple">均線交叉</span></div>
            <form id="dl-form" class="grid" style="gap:10px">
              <div><label class="card-sub">起始虛擬資金 (TWD)</label><input id="dl-cash" type="number" value="${params.initialCash}" min="1000" max="10000000" step="10000"></div>
              <div class="grid g-2">
                <div><label class="card-sub">短均線 (日)</label><input id="dl-fast" type="number" value="${params.fast}" min="2" max="80"></div>
                <div><label class="card-sub">長均線 (日)</label><input id="dl-slow" type="number" value="${params.slow}" min="5" max="150"></div>
              </div>
              <div class="grid g-2">
                <div><label class="card-sub">單邊手續費 (bps)</label><input id="dl-fee" type="number" value="${params.feeBps}" min="0" max="100"></div>
                <div><label class="card-sub">單邊滑價 (bps)</label><input id="dl-slip" type="number" value="${params.slipBps}" min="0" max="100"></div>
              </div>
              <div>
                <label class="card-sub">本地模擬股數單位</label>
                <select id="dl-lot"><option value="1" ${params.lot === 1 ? 'selected' : ''}>1 股（零股觀察小資金參與）</option><option value="1000" ${params.lot === 1000 ? 'selected' : ''}>1000 股（重現買不起一張門檻）</option></select>
              </div>
              <button class="btn primary full" type="submit">套用規格並重算 →</button>
              <button type="button" class="btn sm full" id="dl-preset-lot">快速重現「買不起一張」情境</button>
            </form>
          </section>

          <section class="card c-8">
            <div class="card-head"><h3>2. 實驗結果（${data.id}）</h3><span class="pill teal">${params.fast}/${params.slow} 日 · ${params.lot} 股</span></div>
            <div class="kpi-strip" style="margin-bottom:12px">
              <div class="kpi hl"><label>策略區間報酬</label><strong>${res.trades.length ? pctStr(res.returnPct) : '未進場'}</strong><small>期末 NT$ ${fmtInt(res.end)}</small></div>
              <div class="kpi"><label>最大回撤</label><strong class="down">${res.trades.length ? '-' + res.maxDD.toFixed(2) + '%' : '—'}</strong><small>同期買進持有 ${bh.trades.length ? pctStr(bh.returnPct) : '未進場'}</small></div>
              <div class="kpi"><label>實際模擬成交</label><strong>${res.trades.length} 筆</strong><small>期末持有 ${fmtInt(res.shares)} 股</small></div>
            </div>
            <div id="dl-eq-chart"></div>
            <div id="dl-dd-chart" style="margin-top:8px"></div>
            <div class="insight" style="margin-top:10px">${res.trades.length ? `共有 ${res.trades.length} 筆成交，累計費用 NT$ ${fmt(res.cost)}。` : `有 ${res.blocked} 個訊號日因現金不足買進 ${params.lot} 股而無法進場！切到 1 股或到「情境比較室」看 Shapley 拆解。`}</div>
          </section>
        </div>
      `;
      renderLineChart(body.querySelector('#dl-eq-chart'), [
        { color: '#488579', fill: true, values: res.curve.map(x => ({ date: x.date.slice(5), value: x.equity })) },
        { color: '#9b8bc0', dashed: true, values: bh.curve.map(x => ({ date: x.date.slice(5), value: x.equity })) },
      ], { height: 210 });
      renderLineChart(body.querySelector('#dl-dd-chart'), [
        { color: '#c9788d', fill: true, fillBase: 0, values: res.curve.map(x => ({ date: x.date.slice(5), value: x.drawdown })) },
      ], { height: 120, percent: true, upper: 0 });

      body.querySelector('#dl-form').onsubmit = e => {
        e.preventDefault();
        try {
          params = validateParams({
            initialCash: Number(body.querySelector('#dl-cash').value),
            fast: parseInt(body.querySelector('#dl-fast').value, 10),
            slow: parseInt(body.querySelector('#dl-slow').value, 10),
            feeBps: Number(body.querySelector('#dl-fee').value),
            slipBps: Number(body.querySelector('#dl-slip').value),
            lot: parseInt(body.querySelector('#dl-lot').value, 10),
          });
          ctx.saveLS('wd4-lab-params', params);
          replay = replayStart(params);
          holdPlan = null; holdRes = null;
          ctx.toast('研究規格已更新，已同步重算圖表與情境！');
          draw();
        } catch (err) { ctx.toast(err.message); }
      };
      body.querySelector('#dl-preset-lot').onclick = () => {
        params = { ...params, initialCash: 100000, lot: 1000, fast: 20, slow: 60 };
        ctx.saveLS('wd4-lab-params', params);
        replay=replayStart(params);holdPlan=null;holdRes=null;draw();
      };
    } else if (tab === 'compare') {
      const cmp = runEightScenariosShapley(data, params);
      const maxPhi = Math.max(1, ...cmp.phi.map(Math.abs));
      body.innerHTML = `
        <div class="grid g-12">
          <section class="card c-7">
            <div class="card-head"><h3>🧪 八種情境一起看（固定資料與均線，逐一開關成本／滑價／單位）</h3></div>
            <div class="tbl-wrap"><table>
              <thead><tr><th class="tl">情境</th><th>交易成本</th><th>滑價</th><th>股數單位</th><th>期末資產</th><th>報酬</th><th>成交筆數</th></tr></thead>
              <tbody>
                ${cmp.runs.map(r => `<tr>
                  <td class="tl"><b>${r.mask === 0 ? '基準（理想無摩擦）' : r.mask === 7 ? '完整現實條件' : '情境 ' + r.mask}</b></td>
                  <td>${r.mask & 1 ? '開' : '關'}</td>
                  <td>${r.mask & 2 ? '開' : '關'}</td>
                  <td class="mono">${r.params.lot} 股</td>
                  <td class="mono">NT$ ${fmtInt(r.end)}</td>
                  <td class="mono ${r.returnPct >= 0 ? 'up' : 'down'}">${r.trades.length ? pctStr(r.returnPct) : '未進場'}</td>
                  <td class="mono">${r.trades.length}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </section>
          <section class="card c-5">
            <div class="card-head"><h3>📊 Shapley 差異分攤（六種加入順序平均）</h3></div>
            <div style="font-size:30px;font-weight:800;margin:8px 0" class="${cmp.total >= 0 ? 'up' : 'down'}">${cmp.total >= 0 ? '+' : '−'}NT$ ${fmtInt(Math.abs(cmp.total))}</div>
            <p class="card-sub">從「無成本・無滑價・1 股」到「有成本・有滑價・1000 股」的期末資產總差額</p>
            <div style="display:grid;gap:14px;margin:16px 0">
              ${['交易成本（手續費＋稅）', '滑價衝擊', '股數單位門檻（1 → 1000 股）'].map((lbl, i) => `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><span>${lbl}</span><b class="mono">${cmp.phi[i] >= 0 ? '+' : '−'}NT$ ${fmtInt(Math.abs(cmp.phi[i]))}</b></div>
                  <div class="bar-track" style="height:10px"><div class="bar-fill" style="width:${Math.max(3, Math.abs(cmp.phi[i]) / maxPhi * 100)}%;background:${['#9b8bc0', '#c69137', '#c9788d'][i]}"></div></div>
                </div>
              `).join('')}
            </div>
            <div class="insight">Shapley 分攤將三個摩擦因子的 6 種排列順序逐一平均，讓新手直觀看出「到底是手續費吃掉獲利，還是買不起一張讓你被迫空手」。</div>
          </section>
        </div>
      `;
    } else if (tab === 'replay') {
      const bar = data.rows[replay.index], vis = data.rows.slice(0, replay.index + 1);
      const sideProp = replayProposal(data, params, replay);
      const eq = replay.cash + replay.shares * bar.close;
      const done = replay.confirmed.has(replay.index), atEnd = replay.index >= data.rows.length - 1;

      body.innerHTML = `
        <div class="grid g-12">
          <section class="card c-8">
            <div class="card-head"><h3>⏩ 逐日行情回放（僅揭露截至當日資料）</h3><span class="pill teal">AS OF ${bar.date}</span></div>
            <div style="font-size:26px;font-weight:800;margin-bottom:8px">${fmt(bar.close)} <span class="card-sub" style="font-size:12px">第 ${replay.index - params.slow + 1} / ${data.rows.length - params.slow} 交易日</span></div>
            <div id="rp-chart"></div>
            <div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;margin-top:12px">
              <button class="btn sm" id="rp-reset">↺ 重新開始</button>
              <div style="display:flex;gap:8px">
                <button class="btn sm" id="rp-fast" ${atEnd || replay.pending || sideProp !== 'observe' ? 'disabled' : ''}>快轉至下一個買賣點</button>
                <button class="btn sm primary" id="rp-next" ${atEnd ? 'disabled' : ''}>前進下一日 →</button>
              </div>
            </div>
          </section>
          <section class="card c-4">
            <div class="eyebrow">TODAY'S DECISION</div>
            <h3 style="margin:6px 0 10px;font-size:20px">${{ buy: '規則提議：模擬買進', sell: '規則提議：模擬賣出', observe: '規則提議：保持觀察' }[sideProp]}</h3>
            <div class="kpi-strip" style="margin-bottom:12px">
              <div class="kpi"><label>虛擬資產</label><strong>NT$ ${fmtInt(eq)}</strong></div>
              <div class="kpi"><label>持有股數</label><strong>${fmtInt(replay.shares)} 股</strong></div>
            </div>
            <button class="btn primary full" id="rp-ok" style="margin-bottom:8px" ${done || atEnd ? 'disabled' : ''}>確認本日規則決策</button>
            <button class="btn full" id="rp-obs" ${done || atEnd ? 'disabled' : ''}>今天先觀察不交易</button>
            <div class="card-sub" style="margin-top:10px">回放事件紀錄：${replay.events.length} 筆</div>
          </section>
        </div>
      `;
      renderLineChart(body.querySelector('#rp-chart'), [
        { color: '#488579', values: vis.map(x => ({ date: x.date.slice(5), value: x.close })) },
        { color: '#c9788d', width: 1.5, values: vis.map((x, i) => ({ date: x.date.slice(5), value: meanRows(vis, i, params.fast) })) },
        { color: '#9b8bc0', width: 1.5, values: vis.map((x, i) => ({ date: x.date.slice(5), value: meanRows(vis, i, params.slow) })) },
      ], { height: 240 });

      body.querySelector('#rp-ok').onclick = () => { replayConfirm(data, params, replay, sideProp); draw(); };
      body.querySelector('#rp-obs').onclick = () => { replayConfirm(data, params, replay, 'observe'); draw(); };
      body.querySelector('#rp-next').onclick = () => { replayAdvance(data, params, replay); draw(); };
      body.querySelector('#rp-fast').onclick = () => {
        while (replay.index < data.rows.length - 1) { replayAdvance(data, params, replay); if (replayProposal(data, params, replay) !== 'observe') break; }
        draw();
      };
      body.querySelector('#rp-reset').onclick = () => { replay = replayStart(params); draw(); };
    } else {
      const wf = runWalkForwardAll(data, params, { initialTrainPercent: 60, folds: 3, window: 'expanding', mode: 'grid', gap: 0 });
      body.innerHTML = `
        <div class="grid g-12">
          <!-- 單次留出 -->
          <section class="card c-6">
            <div class="card-head"><h3>🔒 單次歷史留出驗證（70% 訓練／30% 留出）</h3><button class="btn sm primary" id="vl-run">鎖定並揭露留出 →</button></div>
            <p class="card-sub">僅在訓練期測試 9 組均線參數，鎖定表現最佳者後才於未參與選參的後 30% 留出期檢驗，並附成本×2 與延遲 1 日壓力測試。</p>
            <div id="vl-out"></div>
          </section>

          <!-- 多折走勢前推 -->
          <section class="card c-6">
            <div class="card-head"><h3>⏩ 多折走勢前推（3 折擴張視窗連續帳本）</h3><span class="pill teal">不重設本金</span></div>
            <div class="kpi-strip" style="margin-bottom:10px">
              <div class="kpi hl"><label>跨折連續報酬</label><strong>${wf.totalTrades?pctStr(wf.returnPct):'未進場'}</strong><small>買進持有 ${pctStr(wf.bhReturnPct)}</small></div>
              <div class="kpi"><label>跨折最大回撤</label><strong class="down">-${wf.maxDD.toFixed(2)}%</strong><small>共 ${wf.totalTrades} 筆成交</small></div>
            </div>
            <div id="wf-chart"></div>
            <div class="tbl-wrap" style="margin-top:10px"><table>
              <thead><tr><th>折</th><th class="tl">測試區間</th><th>選定均線</th><th>該折報酬</th><th>期末資產</th></tr></thead>
              <tbody>
                ${wf.folds.map(f => `<tr>
                  <td><b>#${f.fold}</b></td>
                  <td class="tl mono card-sub">${f.testFrom} ～ ${f.testTo}</td>
                  <td class="mono">${f.selected ? `${f.selected.fast}/${f.selected.slow}` : '現金'}</td>
                  <td class="mono ${f.returnPct >= 0 ? 'up' : 'down'}">${pctStr(f.returnPct)}</td>
                  <td class="mono">NT$ ${fmtInt(f.endEquity)}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </section>
        </div>
      `;
      renderLineChart(body.querySelector('#wf-chart'), [
        { color: '#488579', fill: true, values: wf.curve.map(x => ({ date: x.date.slice(5), value: x.equity })) },
        { color: '#9b8bc0', dashed: true, values: wf.bhCurve.map(x => ({ date: x.date.slice(5), value: x.equity })) },
      ], { height: 185 });

      const drawHold = () => {
        const vo = body.querySelector('#vl-out');
        if (!holdPlan) holdPlan = prepareHoldout(data, params, { trainPercent: 70, mode: 'grid' });
        if(!holdPlan.selected){
          vo.innerHTML=`<div class="warn-box"><b>訓練期沒有任何組合進場</b><p>本金 ${fmtInt(params.initialCash)} 元、每次至少 ${params.lot} 股。無法從零筆交易選出參數，先保留現金，暫停留出測試。</p><button class="btn teal sm" id="vl-fix">${params.lot>1?'改用 1 股重新驗證':'回研究工作台調整本金'}</button></div>`;
          vo.querySelector('#vl-fix').onclick=()=>{
            if(params.lot===1){root.querySelector('[data-dt="research"]').click();return}
            params={...params,lot:1};ctx.saveLS('wd4-lab-params',params);
            replay=replayStart(params);holdPlan=null;holdRes=null;draw();
          };
          return;
        }
        if (!holdRes) holdRes = revealHoldout(data, holdPlan);
        const fasts = [...new Set(holdPlan.training.map(r => r.params.fast))];
        const slows = [...new Set(holdPlan.training.map(r => r.params.slow))];
        vo.innerHTML = `
          <div class="tbl-wrap"><table class="val-heatmap">
            <thead><tr><th>長＼短</th>${fasts.map(f => `<th>${f}日</th>`).join('')}</tr></thead>
            <tbody>${slows.map(s => `<tr><th>${s}日</th>${fasts.map(f => {
              const r = holdPlan.training.find(x => x.params.fast === f && x.params.slow === s);
              if (!r) return '<td>—</td>';
              const isSel = holdPlan.selected?.fast === f && holdPlan.selected?.slow === s;
              return `<td class="${isSel ? 'sel' : ''}" style="background:${r.returnPct > 0 ? 'var(--teal-soft)' : 'var(--rose-soft)'}"><b>${r.tradeCount ? pctStr(r.returnPct) : '未進場'}</b><div class="card-sub">${r.tradeCount}筆${isSel ? '★' : ''}</div></td>`;
            }).join('')}</tr>`).join('')}</tbody>
          </table></div>
          <div class="insight" style="margin-top:10px">
            鎖定參數 <b>${holdRes.selected.fast}/${holdRes.selected.slow} 日</b> → 留出期報酬 <b>${pctStr(holdRes.strategy.returnPct)}</b>（回撤 -${holdRes.strategy.maxDD.toFixed(2)}%）；成本×2 情境 <b>${pctStr(holdRes.stress[0].returnPct)}</b>；延遲 1 日 <b>${pctStr(holdRes.stress[1].returnPct)}</b>。
          </div>
        `;
      };
      drawHold();
      body.querySelector('#vl-run').onclick = () => { holdPlan = null; holdRes = null; drawHold(); ctx.toast(holdPlan.selected?'留出期已重新計算':'沒有進場紀錄，請調整交易單位或本金'); };
    }
  };

  draw();
  root.querySelectorAll('#dl-tabs button').forEach(b => b.onclick = () => {
    tab = b.dataset.dt;
    root.querySelectorAll('#dl-tabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
}

/* ===================== 3. 我的研究筆記 (Journal) ===================== */

export function renderJournal(root, ctx) {
  const draw = () => {
    const notes = ctx.getJournal();
    root.innerHTML = `
      <div class="page-hero">
        <div>
          <div class="eyebrow">LEAVE A TRAIL FOR YOUR FUTURE SELF</div>
          <h2>我的研究筆記</h2>
          <p>保存你透過新手配置問卷生成的股債分批計畫，以及日常盤後觀察心得，讓每次投資決策都有跡可循。</p>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn sm" id="jr-exp">⬇ 匯出全部 JSON</button>
          <button class="btn sm ghost" id="jr-clr">清除全部</button>
        </div>
      </div>

      <section class="card" style="margin-bottom:16px">
        <div class="card-head"><h3>✍️ 留一句研究心得給未來的自己</h3></div>
        <div class="grid" style="gap:10px">
          <input id="jr-title" type="text" placeholder="標題（例如：2026-12-19 盤後檢討）">
          <textarea id="jr-text" rows="3" placeholder="記錄今天學到的事、風險觀察或下週追蹤標的…"></textarea>
          <div><button class="btn primary sm" id="jr-save">保存觀察筆記</button></div>
        </div>
      </section>

      <div class="grid" style="gap:12px">
        ${notes.length ? notes.slice().reverse().map(n => `
          <article class="card">
            <div class="card-head">
              <h3>${esc(n.title || '研究心得')}</h3>
              <span class="card-sub">${new Date(n.at).toLocaleString('zh-TW', { hour12: false })}</span>
            </div>
            <p style="margin:0;font-size:13.5px;line-height:1.8;white-space:pre-wrap">${esc(n.text)}</p>
            ${n.payload ? `<details style="margin-top:10px;font-size:12px"><summary style="cursor:pointer;color:var(--teal-dark)">展開完整配置／研究快照 JSON</summary><pre style="background:var(--soft);padding:12px;border-radius:10px;overflow:auto;font-size:11px">${esc(JSON.stringify(n.payload, null, 2))}</pre></details>` : ''}
          </article>
        `).join('') : '<div class="card" style="text-align:center;padding:34px;color:var(--muted)">目前還沒有研究筆記。完成新手配置問卷後可一鍵保存方案於此！</div>'}
      </div>
    `;
    root.querySelector('#jr-save').onclick = () => {
      const text = root.querySelector('#jr-text').value.trim();
      if (!text) return ctx.toast('請先寫下一句觀察喔！');
      ctx.addJournalNote({ title: root.querySelector('#jr-title').value.trim() || '研究觀察筆記', text });
      draw();
      ctx.toast('已保存研究筆記！');
    };
    root.querySelector('#jr-exp').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), notes }, null, 2)], { type: 'application/json' }));
      a.download = 'wait-duck-v4-journal.json'; a.click();
    };
    root.querySelector('#jr-clr').onclick = () => {
      if (!confirm('確定清除全部本機研究筆記？')) return;
      ctx.clearJournal(); draw();
    };
  };
  draw();
}
