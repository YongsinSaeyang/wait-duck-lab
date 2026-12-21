/**
 * 等等鴨旗艦市場探索與長期現金流規劃器
 * 包含：
 * 1. 產業熱力圖 (Squarified Treemap)
 * 2. 主題產業動態輪動泡泡圖 (Motion Bubble Chart)
 * 3. 12 大策略選股牆 (技術三多風向球 / 基本面 / 籌碼面)
 * 4. 旗艦 ETF 多維篩選專區 (含主動式 00981A 與折溢價警示)
 * 5. VS 多檔個股／ETF 並排 PK 比較器
 * 6. 複利定期定額 × 12 個月配息現金流月曆（旗艦增值功能）
 */
import {
  renderSquarifiedTreemap,
  renderMotionBubbleChart,
  renderNormalizedCompareChart,
  renderLineChart,
  renderBarChart,
  PK_COLORS,
} from './charts.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => Number.isFinite(n) ? n.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const fmtInt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—';
const fmtYi = yi => !Number.isFinite(yi) ? '—' : (yi >= 10000 ? `${(yi / 10000).toFixed(2)} 兆` : `${fmt(yi, 1)} 億`);
const chgCls = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
const chgTag = (v, suffix = '%') => {
  if (!Number.isFinite(v)) return '<span class="tag-flat">—</span>';
  const cls = v > 0 ? 'tag-up' : v < 0 ? 'tag-down' : 'tag-flat';
  const arrow = v > 0 ? '▲ ' : v < 0 ? '▼ ' : '';
  return `<span class="${cls}">${arrow}${v >= 0 ? '+' : ''}${v.toFixed(2)}${suffix}</span>`;
};

/* ===================== 1. 產業熱力圖 (Squarified Treemap) ===================== */

export async function renderTreemapView(root, ctx) {
  let market = 'ALL';
  let mode = 'sector';
  let sizeBy = 'mcap';
  let tf = '1w';
  const tfLabels = [
    ['1d', '單日快照'], ['1w', '一週'], ['1m', '一月'], ['3m', '三月'], ['6m', '六月'], ['1y', '一年'], ['ytd', '年初至今'],
  ];
  const tfScale = { '1d': 10, '1w': 15, '1m': 22, '3m': 26, '6m': 30, '1y': 30, 'ytd': 30 };

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">MARKET HEATMAP · SQUARIFIED TREEMAP</div>
        <h2>🗺️ 產業熱力圖</h2>
        <p>依市值或成交額等比例切分全市場板塊與個股面積，一眼掌握資金強弱集中處；支援 7 種時間週期與上市／上櫃即時切換。</p>
      </div>
      <div class="chip-group">
        <button class="btn sm" data-nav="industries">🫧 產業輪動泡泡 →</button>
        <button class="btn sm" data-nav="rank">📊 快照市況排行 →</button>
      </div>
    </div>

    <section class="card" style="margin-bottom:16px">
      <div class="card-head" style="gap:12px">
        <div class="chip-group">
          <div class="tabs" id="tm-mkt">
            <button class="on" data-v="ALL">全部市場</button>
            <button data-v="TSE">上市</button>
            <button data-v="OTC">上櫃</button>
          </div>
          <div class="tabs" id="tm-mode">
            <button class="on" data-v="sector">依產業分組</button>
            <button data-v="stock">個股平鋪</button>
          </div>
          <div class="tabs" id="tm-size">
            <button class="on" data-v="mcap">市值</button>
            <button data-v="turnover">成交額</button>
          </div>
        </div>
        <div class="tabs" id="tm-tf">
          ${tfLabels.map(([k, l]) => `<button class="${k === tf ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}
        </div>
      </div>

      <div id="tm-canvas" style="min-height:420px"></div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <h3>📌 主要產業漲跌與領漲龍頭</h3>
          <div class="card-sub" id="tm-sec-sub">依目前週期與面積權重排序</div>
        </div>
      </div>
      <div class="grid g-4" id="tm-sec-cards" style="gap:12px"></div>
    </section>
  `;

  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));

  const draw = async () => {
    const data = await ctx.getApi(`/api/fugle/treemap?market=${market}&size_by=${sizeBy}&tf=${tf}`);
    renderSquarifiedTreemap(root.querySelector('#tm-canvas'), data.sectors, {
      mode,
      maxScale: tfScale[tf] || 18,
      onPickStock: code => ctx.navigate('instrument', code),
    });
    const tfName = (tfLabels.find(x => x[0] === tf) || ['', tf])[1];
    root.querySelector('#tm-sec-sub').textContent = `資料基準 ${data.date} · 時間週期「${tfName}」· 面積依據「${sizeBy === 'mcap' ? '估計市值' : '日成交額'}」`;
    root.querySelector('#tm-sec-cards').innerHTML = data.sectors.slice(0, 12).map(s => `
      <div class="card soft" style="padding:12px 14px">
        <div class="row-between" style="margin-bottom:6px">
          <b style="font-size:13.5px">${esc(s.sector)}</b>
          ${chgTag(s.avgChg)}
        </div>
        <div class="chip-group" style="gap:5px">
          ${s.children.slice(0, 4).map(c => `
            <button class="chip-btn" data-open="${esc(c.code)}" style="font-size:11px;padding:3px 7px">
              ${esc(c.name)} <span class="${chgCls(c.chg)}">${c.chg >= 0 ? '+' : ''}${c.chg}%</span>
            </button>`).join('')}
        </div>
      </div>
    `).join('');
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.navigate('instrument', b.dataset.open));
  };

  const bindTabs = (sel, setter) => {
    root.querySelectorAll(`${sel} button`).forEach(b => b.onclick = () => {
      root.querySelectorAll(`${sel} button`).forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      setter(b.dataset.v);
      draw();
    });
  };
  bindTabs('#tm-mkt', v => { market = v; });
  bindTabs('#tm-mode', v => { mode = v; });
  bindTabs('#tm-size', v => { sizeBy = v; });
  bindTabs('#tm-tf', v => { tf = v; });

  await draw();
}

/* ===================== 2. 產業輪動泡泡圖 (Motion Bubble Chart) ===================== */

export async function renderIndustryBubbleView(root, ctx) {
  const data = await ctx.getApi('/api/fugle/industries');
  const dates = data.dates || [];
  let frameIdx = Math.max(0, dates.length - 1);
  let logX = true;
  let playing = false;
  let timer = null;
  let expandedTheme = data.themes[0]?.name || '';
  const visibleSet = new Set(data.themes.slice(0, 10).map(t => t.name));

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">INDUSTRY ROTATION · MOTION BUBBLE</div>
        <h2>🫧 主題產業輪動泡泡圖</h2>
        <p>同時檢視 12 大熱門主題的 <b>近 60 日報酬率（Y 軸）</b>、<b>累積交易金額（X 軸）</b> 與 <b>產業市值（泡泡大小）</b>，按下播放即可觀察近一季資金輪動軌跡。</p>
      </div>
      <div class="chip-group">
        <button class="btn sm" data-nav="treemap">🗺️ 產業熱力圖 →</button>
        <button class="btn sm" data-nav="strategies">🎯 策略選股牆 →</button>
      </div>
    </div>

    <div class="grid g-12" style="margin-bottom:16px">
      <section class="card c-8">
        <div class="card-head">
          <div>
            <h3>📡 資金動能象限</h3>
            <div class="card-sub">右上角＝量能充沛且強勢領漲主流；右下角＝資金高檔換手或修正</div>
          </div>
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:650;cursor:pointer">
            <input type="checkbox" id="ind-logx" checked> X 軸對數座標
          </label>
        </div>
        <div id="ind-bubble-box" style="min-height:320px"></div>
        <div class="card soft" style="padding:10px 14px;margin-top:10px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <button class="btn primary sm" id="ind-play">▶ 播放輪動</button>
          <input type="range" id="ind-slider" min="0" max="${Math.max(0, dates.length - 1)}" value="${frameIdx}" style="flex:1;min-width:160px">
          <span class="pill gold mono" id="ind-date-pill">${esc(dates[frameIdx] || '')}</span>
        </div>
      </section>

      <section class="card c-4">
        <div class="card-head">
          <h3>🎛️ 顯示主題篩選</h3>
          <div class="chip-group">
            <button class="btn ghost sm" id="ind-sel-all">全選</button>
            <button class="btn ghost sm" id="ind-sel-top">前 8 強</button>
          </div>
        </div>
        <div class="card-sub" style="margin-bottom:8px">依近 60 日報酬排序；點選可切換泡泡顯示</div>
        <div id="ind-legend-list" style="display:grid;gap:5px;max-height:390px;overflow-y:auto"></div>
      </section>
    </div>

    <section class="card">
      <div class="card-head">
        <div>
          <h3>📋 主題產業分類與成分龍頭</h3>
          <div class="card-sub">點擊任一主題展開代表成分股，並可一鍵將該主題前 5 強送入「VS PK 比較」</div>
        </div>
      </div>
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>主題產業（個股數）</th>
              <th>近 60 日報酬率</th>
              <th>近 60 日累積成交額</th>
              <th>產業估計市值</th>
              <th class="tl">操作</th>
            </tr>
          </thead>
          <tbody id="ind-tbody"></tbody>
        </table>
      </div>
    </section>
  `;

  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));

  const stopPlay = () => {
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
    const btn = root.querySelector('#ind-play');
    if (btn) btn.textContent = '▶ 播放輪動';
  };

  const renderAll = () => {
    renderMotionBubbleChart(root.querySelector('#ind-bubble-box'), data.themes, frameIdx, {
      logX,
      visibleSet,
      onPickTheme: nm => { expandedTheme = nm; renderTable(); },
    });
    const dp = root.querySelector('#ind-date-pill');
    if (dp) dp.textContent = dates[frameIdx] || '';
    const sl = root.querySelector('#ind-slider');
    if (sl) sl.value = String(frameIdx);
  };

  const renderLegend = () => {
    root.querySelector('#ind-legend-list').innerHTML = data.themes.map(t => {
      const on = visibleSet.has(t.name);
      return `
        <button class="chip-btn ${on ? 'on' : ''}" data-tgl="${esc(t.name)}" style="justify-content:space-between;width:100%;padding:6px 10px">
          <span>${on ? '●' : '○'} ${esc(t.name)}</span>
          <span class="${on ? '' : chgCls(t.ret60)}">${t.ret60 >= 0 ? '+' : ''}${t.ret60}%</span>
        </button>`;
    }).join('');
    root.querySelectorAll('[data-tgl]').forEach(b => b.onclick = () => {
      const nm = b.dataset.tgl;
      if (visibleSet.has(nm) && visibleSet.size > 1) visibleSet.delete(nm);
      else visibleSet.add(nm);
      renderLegend();
      renderAll();
    });
  };

  const renderTable = () => {
    root.querySelector('#ind-tbody').innerHTML = data.themes.map(t => {
      const open = expandedTheme === t.name;
      const memberRow = open ? `
        <tr>
          <td colspan="5" class="tl" style="background:var(--soft);white-space:normal;padding:12px 14px">
            <div class="row-between" style="margin-bottom:8px;flex-wrap:wrap;gap:8px">
              <b>${esc(t.name)} 代表成分股（點擊檢視 K 線與五線譜）</b>
              <button class="btn teal sm" data-pk-theme="${esc(t.name)}">⚔️ 前 5 檔並排 PK</button>
            </div>
            <div class="chip-group">
              ${t.members.map(m => `
                <button class="chip-btn" data-open="${esc(m.code)}">
                  <b>${esc(m.code)} ${esc(m.name)}</b> ${fmt(m.close)} <span class="${chgCls(m.changePct)}">${m.changePct >= 0 ? '+' : ''}${m.changePct}%</span>
                </button>`).join('')}
            </div>
          </td>
        </tr>` : '';
      return `
        <tr>
          <td>
            <button class="stock-link" data-exp="${esc(t.name)}">${open ? '▾' : '▸'} ${esc(t.name)} <small>(${t.count})</small></button>
          </td>
          <td class="${chgCls(t.ret60)}" style="font-weight:750">${t.ret60 >= 0 ? '+' : ''}${t.ret60}%</td>
          <td>${fmtYi(t.tv60Yi)}</td>
          <td>${fmtYi(t.mcapYi)}</td>
          <td class="tl">
            <button class="btn ghost sm" data-exp="${esc(t.name)}">${open ? '收合成分' : '展開成分'}</button>
          </td>
        </tr>${memberRow}`;
    }).join('');
    root.querySelectorAll('[data-exp]').forEach(b => b.onclick = () => {
      expandedTheme = expandedTheme === b.dataset.exp ? '' : b.dataset.exp;
      renderTable();
    });
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.navigate('instrument', b.dataset.open));
    root.querySelectorAll('[data-pk-theme]').forEach(b => b.onclick = () => {
      const th = data.themes.find(x => x.name === b.dataset.pkTheme);
      if (th) ctx.openCompare(th.members.slice(0, 5).map(m => m.code));
    });
  };

  root.querySelector('#ind-logx').onchange = e => { logX = e.target.checked; renderAll(); };
  root.querySelector('#ind-slider').oninput = e => { stopPlay(); frameIdx = Number(e.target.value); renderAll(); };
  root.querySelector('#ind-sel-all').onclick = () => { data.themes.forEach(t => visibleSet.add(t.name)); renderLegend(); renderAll(); };
  root.querySelector('#ind-sel-top').onclick = () => { visibleSet.clear(); data.themes.slice(0, 8).forEach(t => visibleSet.add(t.name)); renderLegend(); renderAll(); };
  if(root.isConnected)ctx.onLeave=stopPlay;
  root.querySelector('#ind-play').onclick = () => {
    if (playing) { stopPlay(); return; }
    playing = true;
    if (frameIdx >= dates.length - 1) frameIdx = 0;
    root.querySelector('#ind-play').textContent = '⏸ 暫停播放';
    timer = setInterval(() => {
      if (!document.body.contains(root)) { clearInterval(timer); return; }
      frameIdx = (frameIdx + 1) % dates.length;
      renderAll();
      if (frameIdx === dates.length - 1) stopPlay();
    }, 680);
  };

  renderLegend();
  renderAll();
  renderTable();
}

/* ===================== 3. 12 大策略選股牆 (Multi-Factor Strategies) ===================== */

export async function renderStrategiesView(root, ctx) {
  const data = await ctx.getApi('/api/fugle/strategies');
  const allCards = data.categories.flatMap(c => c.cards);
  let activeId = allCards[0]?.id || 'long_radar';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">STRATEGY WALL · MULTI-FACTOR PICKS</div>
        <h2>🎯 策略選股卡片牆</h2>
        <p>涵蓋「技術面三多風向球（長線／波段／短線／日週月 K）」、「基本面高息與營收成長」、「籌碼面法人買賣超與 OD 型態」，完整串接證交所財報與量化篩選引擎。</p>
      </div>
      <div class="chip-group">
        <button class="btn sm" data-nav="radar">🔍 基本面雷達 →</button>
        <button class="btn sm" data-nav="signals">⚡ 今日量化訊號 →</button>
      </div>
    </div>

    <div id="st-wall"></div>

    <section class="card" id="st-detail-card" style="margin-top:18px">
      <div class="card-head">
        <div>
          <h3 id="st-det-title">策略符合清單</h3>
          <div class="card-sub" id="st-det-desc"></div>
        </div>
        <button class="btn teal sm" id="st-pk-top">⚔️ 前 4 檔送入 PK 比較</button>
      </div>
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>股名／代號</th>
              <th class="tl">產業</th>
              <th>收盤價</th>
              <th>漲跌幅</th>
              <th>月營收 YoY</th>
              <th>估算殖利率</th>
              <th>本益比</th>
              <th>外資買賣超(張)</th>
              <th class="tl">操作</th>
            </tr>
          </thead>
          <tbody id="st-det-body"></tbody>
        </table>
      </div>
    </section>
  `;

  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));

  const renderWall = () => {
    root.querySelector('#st-wall').innerHTML = data.categories.map(cat => `
      <div style="margin-bottom:20px">
        <div style="font-size:15px;font-weight:800;margin-bottom:10px;display:flex;align-items:center;gap:8px">
          <span>${esc(cat.name)}</span>
          <span class="pill teal">${cat.cards.length} 策略</span>
        </div>
        <div class="grid g-3" style="gap:14px">
          ${cat.cards.map(c => {
            const on = c.id === activeId;
            return `
              <div class="card strat-card ${on ? 'rose-tint' : ''}" data-cid="${esc(c.id)}" style="cursor:pointer;padding:16px 18px;border-width:${on ? '2px' : '1px'}">
                <div class="row-between" style="margin-bottom:4px">
                  <b style="font-size:14px">💎 ${esc(c.title)}</b>
                  <span class="pill ${on ? 'rose' : 'teal'}">${c.count} 檔</span>
                </div>
                <div class="card-sub" style="margin-bottom:10px;line-height:1.45">${esc(c.desc)}</div>
                <div style="display:grid;gap:5px;border-top:1px solid var(--line);padding-top:8px">
                  ${c.items.slice(0, 4).map(it => `
                    <div class="row-between" style="font-size:12.5px">
                      <span><b>${esc(it.name)}</b> <span class="card-sub">${esc(it.code)}</span></span>
                      <span class="${chgCls(it.changePct)}" style="font-weight:700">${fmt(it.close)} (${it.changePct >= 0 ? '+' : ''}${it.changePct}%)</span>
                    </div>`).join('') || '<div class="card-sub">目前無符合標的</div>'}
                </div>
                <div class="row-between" style="margin-top:10px;font-size:11px;color:var(--muted)">
                  <span>共 ${c.count} 檔符合條件</span>
                  <span style="color:var(--rose-dark);font-weight:700">${on ? '檢視中 ↓' : '展開全部 →'}</span>
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>
    `).join('');

    root.querySelectorAll('[data-cid]').forEach(card => card.onclick = () => {
      activeId = card.dataset.cid;
      renderWall();
      renderDetail(true);
    });
  };

  const renderDetail = (scroll = false) => {
    const card = allCards.find(c => c.id === activeId) || allCards[0];
    if (!card) return;
    root.querySelector('#st-det-title').textContent = `💎 ${card.title}（共 ${card.count} 檔，顯示前 ${card.items.length} 檔）`;
    root.querySelector('#st-det-desc').textContent = `${card.desc} · 資料日期 ${data.date}`;
    root.querySelector('#st-pk-top').onclick = () => {
      if (card.items.length >= 2) ctx.openCompare(card.items.slice(0, 4).map(x => x.code));
    };
    root.querySelector('#st-det-body').innerHTML = card.items.map(it => {
      const w = ctx.isWatched(it.code);
      return `
        <tr>
          <td><button class="stock-link" data-open="${esc(it.code)}">${esc(it.name)} <small>${esc(it.code)}</small></button></td>
          <td class="tl">${esc(it.industry)}</td>
          <td style="font-weight:700">${fmt(it.close)}</td>
          <td>${chgTag(it.changePct)}</td>
          <td class="${chgCls(it.growth)}">${it.growth != null ? `${it.growth >= 0 ? '+' : ''}${it.growth}%` : '—'}</td>
          <td>${it.yield != null ? `${it.yield}%` : '—'}</td>
          <td>${it.pe != null ? `${it.pe}x` : '—'}</td>
          <td class="${chgCls(it.foreignLots)}">${it.foreignLots >= 0 ? '+' : ''}${fmtInt(it.foreignLots)}</td>
          <td class="tl">
            <button class="btn ghost sm" data-w="${esc(it.code)}">${w ? '★ 已追蹤' : '☆ 追蹤'}</button>
            <button class="btn ghost sm" data-pk1="${esc(it.code)}">⚔️ PK</button>
          </td>
        </tr>`;
    }).join('') || '<tr><td colspan="9" style="text-align:center;padding:24px" class="card-sub">目前條件下無標的</td></tr>';

    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.navigate('instrument', b.dataset.open));
    root.querySelectorAll('[data-w]').forEach(b => b.onclick = () => {
      ctx.toggleWatch(b.dataset.w);
      renderDetail(false);
    });
    root.querySelectorAll('[data-pk1]').forEach(b => b.onclick = () => {
      ctx.addToCompare(b.dataset.pk1);
      ctx.toast(`已將 ${b.dataset.pk1} 加入 PK 比較清單`);
    });
    if (scroll) root.querySelector('#st-detail-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  renderWall();
  renderDetail(false);
}

/* ===================== 4. 旗艦 ETF 多維度專區 (ETF Hub) ===================== */

export async function renderEtfHubView(root, ctx) {
  let cat = 'ALL';
  const filters = { region: new Set(), structure: new Set(), issuer: new Set(), mgmt: new Set() };
  let q = '';
  let sortKey = 'aumYi';
  let sortDir = -1;

  const cats = ['ALL', '股票', '公債', '公司債', '商品期貨', '貨幣', '不動產'];
  const pillDefs = [
    ['region', '地區', ['台灣', '美國', '全球']],
    ['structure', '屬性', ['原型', '槓桿型', '反向型']],
    ['issuer', '發行公司', ['元大', '國泰', '富邦', '群益', '統一', '中信', '其他']],
    ['mgmt', '管理方式', ['被動式', '主動式']],
  ];

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">ETF HUB · PASSIVE & ACTIVE ETFs</div>
        <h2>🧺 ETF 專區與折溢價監控</h2>
        <p>涵蓋 30 檔台股旗艦 ETF（含最新主動式 <b>00981A 主動統一台股增長</b>、<b>00406A 主動中信台灣收益</b>、<b>009816</b>、股債與商品），支援多維度篩選、管理費與折溢價即時檢視。</p>
      </div>
      <div class="chip-group">
        <button class="btn primary sm" id="etf-quick-pk">⚔️ PK 0050 vs 006208 vs 00981A</button>
        <button class="btn sm" data-nav="wizard">🧭 新手股債配置問卷</button>
      </div>
    </div>

    <section class="card" style="margin-bottom:16px">
      <div class="subtabs" id="etf-cats">
        ${cats.map(c => `<button class="${c === cat ? 'on' : ''}" data-cat="${c}">${c === 'ALL' ? '全部類別' : c}</button>`).join('')}
      </div>

      <div style="display:grid;gap:10px;margin-bottom:14px" id="etf-pills-wrap">
        ${pillDefs.map(([key, label, opts]) => `
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span style="min-width:64px;font-size:12px;font-weight:750;color:var(--muted)">${label}</span>
            <button class="chip-btn on" data-fgrp="${key}" data-fval="">不限</button>
            ${opts.map(o => `<button class="chip-btn" data-fgrp="${key}" data-fval="${o}">${o}</button>`).join('')}
          </div>`).join('')}
      </div>

      <div class="row-between" style="gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--line)">
        <input type="search" id="etf-q" placeholder="搜尋 ETF 代號或名稱（例如 00981A、0050、美債、高股息）" style="max-width:340px">
        <div class="chip-group">
          <span class="card-sub" id="etf-count-lbl">載入中…</span>
          <button class="btn ghost sm" id="etf-reset">重設全部篩選</button>
        </div>
      </div>
    </section>

    <div class="kpi-strip" style="margin-bottom:16px" id="etf-kpis"></div>

    <section class="card">
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>ETF 名稱／管理費</th>
              <th class="tl">分類／方式</th>
              <th data-sort="close" style="cursor:pointer">股價 ⇅</th>
              <th data-sort="changePct" style="cursor:pointer">漲跌(幅) ⇅</th>
              <th data-sort="volumeLots" style="cursor:pointer">成交量 ⇅</th>
              <th data-sort="ret60" style="cursor:pointer">近60日報酬 ⇅</th>
              <th data-sort="premDiscPct" style="cursor:pointer">折溢價 ⇅</th>
              <th data-sort="yield" style="cursor:pointer">殖利率 ⇅</th>
              <th data-sort="aumYi" style="cursor:pointer">基金規模 ⇅</th>
              <th class="tl">操作</th>
            </tr>
          </thead>
          <tbody id="etf-tbody"></tbody>
        </table>
      </div>
    </section>
  `;

  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));
  root.querySelector('#etf-quick-pk').onclick = () => ctx.openCompare(['0050', '006208', '00981A']);

  const syncPillStyles = () => {
    root.querySelectorAll('[data-fgrp]').forEach(b => {
      const grp = b.dataset.fgrp, val = b.dataset.fval;
      const set = filters[grp];
      const on = val === '' ? set.size === 0 : set.has(val);
      b.classList.toggle('on', on);
      if (val !== '') b.textContent = on ? `✓ ${val}` : val;
    });
  };

  const load = async () => {
    const params = new URLSearchParams({
      cat,
      region: [...filters.region].join(','),
      structure: [...filters.structure].join(','),
      issuer: [...filters.issuer].join(','),
      mgmt: [...filters.mgmt].join(','),
      q,
    });
    const data = await ctx.getApi(`/api/fugle/etfs?${params.toString()}`);
    const rows = [...data.rows].sort((a, b) => ((a[sortKey] ?? -1e9) - (b[sortKey] ?? -1e9)) * sortDir);

    const totAum = rows.reduce((acc, r) => acc + (r.aumYi || 0), 0);
    const avgFee = rows.length ? rows.reduce((acc, r) => acc + (r.expense || 0), 0) / rows.length : 0;
    const activeCnt = rows.filter(r => r.mgmtStyle === '主動式').length;
    const premWarn = rows.filter(r => Math.abs(r.premDiscPct || 0) >= 1.0).length;

    root.querySelector('#etf-count-lbl').textContent = `符合 ${rows.length} 檔 ETF（依${sortKey === 'aumYi' ? '基金規模' : '指定欄位'}排序）`;
    root.querySelector('#etf-kpis').innerHTML = `
      <div class="kpi"><label>篩選結果檔數</label><strong>${rows.length} 檔</strong><small>含主動式 ETF ${activeCnt} 檔</small></div>
      <div class="kpi hl"><label>合計基金規模</label><strong>${fmtYi(totAum)}</strong><small>流動性與規模一覽</small></div>
      <div class="kpi"><label>平均內扣管理費</label><strong>${avgFee.toFixed(2)}%</strong><small>長期複利關鍵成本</small></div>
      <div class="kpi"><label>折溢價顯著關注</label><strong>${premWarn} 檔</strong><small>|折溢價| ≥ 1.0% 提醒</small></div>
    `;

    root.querySelector('#etf-tbody').innerHTML = rows.map(r => {
      const w = ctx.isWatched(r.code);
      const premAbs = Math.abs(r.premDiscPct || 0);
      const premBadge = premAbs >= 1.0
        ? `<span class="tag-up" title="溢價或折價幅度偏大，進場請比對即時淨值">⚠️ ${r.premDiscPct >= 0 ? '+' : ''}${r.premDiscPct}%</span>`
        : `<span class="${chgCls(r.premDiscPct)}">${r.premDiscPct >= 0 ? '+' : ''}${r.premDiscPct}%</span>`;
      return `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:6px">
              <button class="btn ghost sm" data-w="${esc(r.code)}" style="padding:2px 5px">${w ? '★' : '☆'}</button>
              <div>
                <button class="stock-link" data-open="${esc(r.code)}">${esc(r.name)}</button>
                <div class="card-sub">${esc(r.code)} · 管理費 ${r.expense}% · ${esc(r.divFreq)}</div>
              </div>
            </div>
          </td>
          <td class="tl">
            <span class="pill ${r.mgmtStyle === '主動式' ? 'rose' : 'teal'}" style="padding:2px 8px;font-size:10.5px">${esc(r.mgmtStyle)}</span>
            <span class="card-sub" style="margin-left:4px">${esc(r.etfCat)}</span>
          </td>
          <td class="${chgCls(r.changePct)}" style="font-weight:750">${fmt(r.close)}</td>
          <td>${chgTag(r.changePct)}</td>
          <td>${fmtInt(r.volumeLots)} 張</td>
          <td class="${chgCls(r.ret60)}" style="font-weight:700">${r.ret60 >= 0 ? '+' : ''}${r.ret60}%</td>
          <td>${premBadge}</td>
          <td>${r.yield ? `${r.yield}%` : '—'}</td>
          <td style="font-weight:700">${fmtYi(r.aumYi)}</td>
          <td class="tl">
            <button class="btn ghost sm" data-open="${esc(r.code)}">研究</button>
            <button class="btn ghost sm" data-pk1="${esc(r.code)}">⚔️ PK</button>
          </td>
        </tr>`;
    }).join('') || '<tr><td colspan="10" style="text-align:center;padding:28px" class="card-sub">查無符合條件的 ETF，請放寬篩選條件。</td></tr>';

    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.navigate('instrument', b.dataset.open));
    root.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { ctx.toggleWatch(b.dataset.w); load(); });
    root.querySelectorAll('[data-pk1]').forEach(b => b.onclick = () => {
      ctx.addToCompare(b.dataset.pk1);
      ctx.openCompare();
    });
  };

  root.querySelectorAll('#etf-cats button').forEach(b => b.onclick = () => {
    root.querySelectorAll('#etf-cats button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    cat = b.dataset.cat;
    load();
  });
  root.querySelectorAll('[data-fgrp]').forEach(b => b.onclick = () => {
    const grp = b.dataset.fgrp, val = b.dataset.fval;
    if (val === '') filters[grp].clear();
    else if (filters[grp].has(val)) filters[grp].delete(val);
    else filters[grp].add(val);
    syncPillStyles();
    load();
  });
  root.querySelector('#etf-q').oninput = e => { q = e.target.value; load(); };
  root.querySelector('#etf-reset').onclick = () => {
    cat = 'ALL'; q = '';
    Object.values(filters).forEach(s => s.clear());
    root.querySelector('#etf-q').value = '';
    root.querySelectorAll('#etf-cats button').forEach(x => x.classList.toggle('on', x.dataset.cat === 'ALL'));
    syncPillStyles();
    load();
  };
  root.querySelectorAll('th[data-sort]').forEach(th => th.onclick = () => {
    const k = th.dataset.sort;
    if (sortKey === k) sortDir *= -1;
    else { sortKey = k; sortDir = -1; }
    load();
  });

  await load();
}

/* ===================== 5. VS 多檔並排 PK 比較器 ===================== */

export async function renderComparePKView(root, ctx) {
  let codes = ctx.getCompareList();
  if (!codes.length) codes = ['0050', '006208', '00981A'];
  let rangeDays = 242;

  const presets = [
    ['市值 vs 主動成長', ['0050', '006208', '00981A']],
    ['台股 AI 權值三雄', ['2330', '2454', '2317']],
    ['高股息三強 PK', ['00878', '00713', '00919']],
    ['債券防禦配置', ['00679B', '00720B', '00864B']],
    ['股債雙拼對照', ['0050', '00713', '00679B']],
  ];

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">VS COMPARE · SIDE-BY-SIDE ARENA</div>
        <h2>⚔️ VS 多檔個股／ETF 並排 PK</h2>
        <p>一次將 2 至 5 檔股票或 ETF 放上擂台，同步比對「歸一化報酬疊圖」、「波動與最大回撤」、「Beta 係數」、「殖利率／內扣費率」與「樂活五線譜位階」，自動標出每項冠軍！</p>
      </div>
      <div class="chip-group">
        ${presets.map(([lbl, arr]) => `<button class="chip-btn" data-preset="${arr.join(',')}">${lbl}</button>`).join('')}
      </div>
    </div>

    <section class="card" style="margin-bottom:16px">
      <div class="row-between" style="gap:12px;flex-wrap:wrap">
        <div class="chip-group" id="pk-pills"></div>
        <div style="display:flex;gap:8px;align-items:center;position:relative">
          <input type="text" id="pk-add-input" placeholder="輸入代號或名稱新增（最多 5 檔）" style="width:230px">
          <button class="btn primary sm" id="pk-add-btn">＋ 加入比較</button>
        </div>
      </div>
      <div id="pk-ac-box" class="chip-group" style="margin-top:8px"></div>
    </section>

    <section class="card" style="margin-bottom:16px">
      <div class="card-head">
        <div>
          <h3>📈 歸一化累積報酬走勢疊圖（起點皆為 0%）</h3>
          <div class="card-sub">跨價位直接比較相對漲跌幅，一眼辨識誰最抗跌、誰最會漲</div>
        </div>
        <div class="tabs" id="pk-rng">
          <button data-d="22">1M</button>
          <button data-d="66">3M</button>
          <button data-d="130">6M</button>
          <button class="on" data-d="242">1Y</button>
        </div>
      </div>
      <div id="pk-chart" style="min-height:260px"></div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <h3>🏆 全方位核心指標並排 PK（綠色皇冠標示該列勝出）</h3>
          <div class="card-sub" id="pk-verdict">載入比較結果中…</div>
        </div>
      </div>
      <div class="tbl-wrap" id="pk-table-wrap"></div>
    </section>
  `;

  const renderAll = async () => {
    ctx.setCompareList(codes);
    root.querySelector('#pk-pills').innerHTML = codes.map((c, idx) => `
      <span class="pill" style="border-color:${PK_COLORS[idx % PK_COLORS.length]};background:var(--surface)">
        <span style="width:9px;height:9px;border-radius:50%;background:${PK_COLORS[idx % PK_COLORS.length]}"></span>
        <b>${esc(c)}</b>
        ${codes.length > 1 ? `<button data-rm="${esc(c)}" style="border:0;background:none;padding:0 2px;font-weight:800;color:var(--muted)">✕</button>` : ''}
      </span>`).join('');
    root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
      codes = codes.filter(x => x !== b.dataset.rm);
      renderAll();
    });

    const data = await ctx.getApi(`/api/fugle/compare?codes=${encodeURIComponent(codes.join(','))}`);
    const items = data.items || [];
    renderNormalizedCompareChart(root.querySelector('#pk-chart'), items, rangeDays);

    if (!items.length) {
      root.querySelector('#pk-table-wrap').innerHTML = '<div class="card-sub" style="padding:24px">請至少選擇 1 檔有效標的</div>';
      return;
    }

    const bestRet = items.reduce((a, b) => (b.ret1y > a.ret1y ? b : a), items[0]);
    const lowDD = items.reduce((a, b) => (b.maxDD < a.maxDD ? b : a), items[0]);
    root.querySelector('#pk-verdict').textContent = `近一年報酬王：${bestRet.code} ${bestRet.name}（${bestRet.ret1y >= 0 ? '+' : ''}${bestRet.ret1y}%）｜最抗跌冠軍：${lowDD.code} ${lowDD.name}（最大回撤 -${lowDD.maxDD}%）`;

    const rowsDef = [
      { lbl: '最新參考價', fn: x => `${fmt(x.close)} 元`, dir: null },
      { lbl: '當日漲跌幅', fn: x => chgTag(x.changePct), num: x => x.changePct, dir: 'max' },
      { lbl: '近一年累積報酬', fn: x => `<b class="${chgCls(x.ret1y)}">${x.ret1y >= 0 ? '+' : ''}${x.ret1y}%</b>`, num: x => x.ret1y, dir: 'max' },
      { lbl: '近一年最大回撤', fn: x => `-${x.maxDD}%`, num: x => x.maxDD, dir: 'min' },
      { lbl: '年化波動率', fn: x => `${x.annVol}%`, num: x => x.annVol, dir: 'min' },
      { lbl: 'Beta（相對大盤）', fn: x => `${x.beta}`, num: x => Math.abs(x.beta), dir: null },
      { lbl: '參考現金殖利率', fn: x => x.yield != null ? `${x.yield}%` : '—', num: x => x.yield, dir: 'max' },
      { lbl: '內扣管理費（ETF）', fn: x => x.expense != null ? `${x.expense}%` : '無（個股）', num: x => x.expense, dir: 'min' },
      { lbl: '本益比 PE', fn: x => x.pe != null ? `${x.pe}x` : '—', num: x => (x.pe && x.pe > 0 ? x.pe : null), dir: 'min' },
      { lbl: '營收年增 / 營益率', fn: x => x.growth != null ? `${x.growth >= 0 ? '+' : ''}${x.growth}% / ${x.margin ?? '—'}%` : 'ETF 指數投資', dir: null },
      { lbl: 'AI 五維雷達均分', fn: x => `<b>${x.radarAvg} / 5.0</b>`, num: x => x.radarAvg, dir: 'max' },
      { lbl: '樂活五線譜位階', fn: x => `<span style="white-space:normal;font-size:11.5px">${esc(x.lohasZone)}</span>`, dir: null },
    ];

    root.querySelector('#pk-table-wrap').innerHTML = `
      <table>
        <thead>
          <tr>
            <th style="min-width:130px">比較項目</th>
            ${items.map((x, idx) => `
              <th style="text-align:center;min-width:145px">
                <button class="stock-link" data-open="${esc(x.code)}" style="justify-content:center">
                  <span style="width:8px;height:8px;border-radius:50%;background:${PK_COLORS[idx % PK_COLORS.length]}"></span>
                  ${esc(x.code)} ${esc(x.name)}
                </button>
              </th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${rowsDef.map(r => {
            let bestVal = null;
            if (r.dir && r.num) {
              const vals = items.map(r.num).filter(Number.isFinite);
              if (vals.length >= 2) bestVal = r.dir === 'max' ? Math.max(...vals) : Math.min(...vals);
            }
            return `
              <tr>
                <td style="font-weight:700;color:var(--ink-2)">${r.lbl}</td>
                ${items.map(x => {
                  const v = r.num ? r.num(x) : null;
                  const win = bestVal !== null && Number.isFinite(v) && v === bestVal;
                  return `<td style="text-align:center;${win ? 'background:var(--teal-soft);font-weight:750' : ''}">${win ? '👑 ' : ''}${r.fn(x)}</td>`;
                }).join('')}
              </tr>`;
          }).join('')}
        </tbody>
      </table>`;

    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.navigate('instrument', b.dataset.open));
  };

  root.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => {
    codes = b.dataset.preset.split(',');
    renderAll();
  });
  root.querySelectorAll('#pk-rng button').forEach(b => b.onclick = () => {
    root.querySelectorAll('#pk-rng button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    rangeDays = Number(b.dataset.d);
    renderAll();
  });

  const inp = root.querySelector('#pk-add-input');
  const acBox = root.querySelector('#pk-ac-box');
  const tryAdd = code => {
    const c = String(code || '').trim().toUpperCase();
    if (!c) return;
    if (codes.length >= 5) { ctx.toast('最多同時比較 5 檔標的'); return; }
    if (!codes.includes(c)) codes.push(c);
    inp.value = '';
    acBox.innerHTML = '';
    renderAll();
  };
  root.querySelector('#pk-add-btn').onclick = () => tryAdd(inp.value);
  inp.oninput = async () => {
    const q = inp.value.trim();
    if (!q) { acBox.innerHTML = ''; return; }
    const res = await ctx.getApi(`/api/search?q=${encodeURIComponent(q)}&limit=6`);
    acBox.innerHTML = (res.items || []).map(x => `<button class="chip-btn" data-add="${esc(x.code)}">＋ ${esc(x.code)} ${esc(x.name)}</button>`).join('');
    acBox.querySelectorAll('[data-add]').forEach(b => b.onclick = () => tryAdd(b.dataset.add));
  };

  await renderAll();
}

/* ===================== 6. 旗艦增值：複利定期定額 × 12 個月配息現金流月曆 ===================== */

const PAYOUT_MONTHS = {
  '0050': [1, 7], '006208': [7, 11], '009816': [1, 7], '00692': [7, 11],
  '0056': [1, 4, 7, 10], '00878': [2, 5, 8, 11], '00713': [3, 6, 9, 12],
  '00919': [3, 6, 9, 12], '00981A': [3, 6, 9, 12], '00406A': [2, 5, 8, 11],
  '00929': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  '00937B': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  '00679B': [2, 5, 8, 11], '00687B': [3, 6, 9, 12], '00720B': [1, 4, 7, 10],
  '00719B': [2, 5, 8, 11], '00751B': [3, 6, 9, 12], '00712': [3, 6, 9, 12],
  '2330': [3, 6, 9, 12],
};

function defaultPayoutMonths(divFreq = '') {
  if (divFreq.includes('月配')) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  if (divFreq.includes('季配')) return [3, 6, 9, 12];
  if (divFreq.includes('半年')) return [1, 7];
  if (divFreq.includes('不配')) return [];
  return [7]; // 一般台股年配旺季 7-8 月
}

export function plannerImport(picks) {
  if (!Array.isArray(picks) || !picks.some(p => p?.amount > 0) ||
      !picks.every(p => p?.code && Number.isFinite(p.amount) && p.amount >= 0)) return null;
  return picks.filter(p => p.amount > 0).map(p => ({
    code: p.code, name: p.name, amountWan: p.amount / 10000,
    yieldPct: Number.isFinite(p.yield) ? p.yield : 0,
    months: p.divFreq?.includes('不配') ? [] : PAYOUT_MONTHS[p.code] || defaultPayoutMonths(p.divFreq)
  }));
}

export async function renderPlannerView(root, ctx, startTab) {
  let tab = 'dca';
  const dca = ctx.loadLS('wd5-dca', { initWan: 30, monthlyWan: 1.5, years: 20, rate: 7.5, inflation: 2.0, swr: 4.0 });
  let divHoldings = ctx.loadLS('wd5-div-plan', [
    { code: '0050', name: '元大台灣50', amountWan: 40, yieldPct: 2.85, months: [1, 7] },
    { code: '00878', name: '國泰永續高股息', amountWan: 30, yieldPct: 7.90, months: [2, 5, 8, 11] },
    { code: '00713', name: '元大台灣高息低波', amountWan: 30, yieldPct: 7.65, months: [3, 6, 9, 12] },
    { code: '00937B', name: '群益ESG投等債20+', amountWan: 20, yieldPct: 5.95, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  ]);

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">WAIT-DUCK V5 FLAGSHIP · WEALTH & DIVIDEND PLANNER</div>
        <h2>🌱 複利退休 × 12 個月配息現金流月曆</h2>
        <p>等等鴨 V5 獨家旗艦工具：不只看短期漲跌，更幫你把「定期定額長期複利」、「通膨實質購買力」與「每月領息現金流拼圖」一次算清楚。</p>
      </div>
      <div class="tabs" id="pl-tabs">
        <button class="on" data-t="dca">📈 複利定期定額 × 退休試算</button>
        <button data-t="div">🗓️ 12 個月配息現金流月曆</button>
      </div>
    </div>
    <div id="pl-body"></div>
  `;

  const renderDca = (retain=false) => {
    ctx.saveLS('wd5-dca', dca);
    const body = root.querySelector('#pl-body');
    if(!retain)body.innerHTML = `
      <div class="grid g-12">
        <section class="card c-4">
          <div class="card-head"><h3>🎛️ 投資與退休參數</h3></div>
          <div style="display:grid;gap:12px">
            <div>
              <div class="row-between"><label style="font-size:12px;font-weight:700">起始投入本金</label><b>${dca.initWan} 萬元</b></div>
              <input type="range" id="d-init" min="0" max="500" step="5" value="${dca.initWan}">
            </div>
            <div>
              <div class="row-between"><label style="font-size:12px;font-weight:700">每月定期定額</label><b>${dca.monthlyWan} 萬元</b></div>
              <input type="range" id="d-mo" min="0.3" max="15" step="0.1" value="${dca.monthlyWan}">
            </div>
            <div>
              <div class="row-between"><label style="font-size:12px;font-weight:700">持續投資年數</label><b>${dca.years} 年</b></div>
              <input type="range" id="d-yr" min="3" max="40" step="1" value="${dca.years}">
            </div>
            <div>
              <div class="row-between"><label style="font-size:12px;font-weight:700">基準年化報酬率</label><b class="up">${dca.rate.toFixed(1)}%</b></div>
              <input type="range" id="d-rate" min="2" max="14" step="0.5" value="${dca.rate}">
            </div>
            <div class="grid g-2" style="gap:10px">
              <div>
                <label class="card-sub">年通膨假設 (%)</label>
                <input type="number" id="d-inf" step="0.2" min="0" max="6" value="${dca.inflation}">
              </div>
              <div>
                <label class="card-sub">退休提領率 (%)</label>
                <input type="number" id="d-swr" step="0.2" min="2" max="7" value="${dca.swr}">
              </div>
            </div>
            <button class="btn primary full" id="d-save-note">💾 將複利藍圖存入研究筆記</button>
          </div>
        </section>

        <section class="card c-8">
          <div class="kpi-strip" id="d-kpis" style="margin-bottom:14px"></div>
          <div class="card-head" style="margin-bottom:6px">
            <h3>📊 三情境資產成長曲線（樂觀 +2%／基準／保守 -2% vs 累積投入本金）</h3>
            <div class="chip-group" style="font-size:11px">
              <span style="color:#488579;font-weight:700">● 樂觀</span>
              <span style="color:#c9788d;font-weight:700">● 基準</span>
              <span style="color:#c69137;font-weight:700">● 保守</span>
              <span style="color:#827e74">--- 累積本金</span>
            </div>
          </div>
          <div id="d-chart" style="min-height:230px"></div>
          <div class="tbl-wrap" style="margin-top:12px" id="d-milestones"></div>
        </section>
      </div>
    `;

    const calcCurve = annualRate => {
      const mr = annualRate / 100 / 12;
      let bal = dca.initWan * 10000;
      const pts = [{ date: '第0年', value: bal }];
      for (let y = 1; y <= dca.years; y++) {
        for (let m = 0; m < 12; m++) bal = bal * (1 + mr) + dca.monthlyWan * 10000;
        pts.push({ date: `第${y}年`, value: Math.round(bal) });
      }
      return pts;
    };

    const opt = calcCurve(dca.rate + 2);
    const base = calcCurve(dca.rate);
    const cons = calcCurve(Math.max(1, dca.rate - 2));
    const prin = Array.from({ length: dca.years + 1 }, (_, y) => ({
      date: `第${y}年`,
      value: Math.round((dca.initWan + dca.monthlyWan * 12 * y) * 10000),
    }));

    const endBase = base[base.length - 1].value;
    const endPrin = prin[prin.length - 1].value;
    const realEnd = endBase / Math.pow(1 + dca.inflation / 100, dca.years);
    const swrMonth = (endBase * (dca.swr / 100)) / 12;
    const gainPct = endBase > 0 ? ((endBase - endPrin) / endBase * 100) : 0;

    root.querySelector('#d-kpis').innerHTML = `
      <div class="kpi hl"><label>第 ${dca.years} 年基準總資產</label><strong>${fmt(endBase / 10000, 0)} 萬</strong><small>複利獲利佔 ${gainPct.toFixed(0)}%</small></div>
      <div class="kpi"><label>通膨折現「今日購買力」</label><strong>${fmt(realEnd / 10000, 0)} 萬</strong><small>扣除每年 ${dca.inflation}% 通膨</small></div>
      <div class="kpi"><label>累積投入總本金</label><strong>${fmt(endPrin / 10000, 0)} 萬</strong><small>淨複利增值 +${fmt((endBase - endPrin) / 10000, 0)} 萬</small></div>
      <div class="kpi"><label>年提領 ${dca.swr}% 換算每月</label><strong class="up">${fmtInt(swrMonth)} 元</strong><small>樂觀情境可達 ${fmtInt(opt[opt.length - 1].value * dca.swr / 100 / 12)} 元/月</small></div>
    `;

    renderLineChart(root.querySelector('#d-chart'), [
      { color: '#488579', values: opt, width: 2.0 },
      { color: '#c9788d', values: base, width: 2.8, fill: true },
      { color: '#c69137', values: cons, width: 2.0 },
      { color: '#827e74', values: prin, width: 1.6, dashed: true },
    ], { height: 235, lower: 0, formatY: v => `${Math.round(v / 10000)}萬` });

    const marks = [5, 10, 15, 20, 25, 30, dca.years].filter((v, i, a) => v <= dca.years && a.indexOf(v) === i).sort((a, b) => a - b);
    root.querySelector('#d-milestones').innerHTML = `
      <table>
        <thead><tr><th>里程碑</th><th>累積投入本金</th><th>保守 (-2%)</th><th>基準 (${dca.rate}%)</th><th>樂觀 (+2%)</th><th>基準月領 (${dca.swr}%)</th></tr></thead>
        <tbody>
          ${marks.map(y => `
            <tr>
              <td><b>第 ${y} 年</b></td>
              <td>${fmt(prin[y].value / 10000, 0)} 萬</td>
              <td>${fmt(cons[y].value / 10000, 0)} 萬</td>
              <td style="font-weight:800;color:var(--rose-dark)">${fmt(base[y].value / 10000, 0)} 萬</td>
              <td style="color:var(--teal-dark)">${fmt(opt[y].value / 10000, 0)} 萬</td>
              <td>${fmtInt(base[y].value * dca.swr / 100 / 12)} 元/月</td>
            </tr>`).join('')}
        </tbody>
      </table>`;

    const bind = (id, key, parse = Number) => {
      const input=root.querySelector(id);
      const apply=()=>{
        const v=parse(input.value);
        if(input.value===''||!Number.isFinite(v)||v<+input.min||v>+input.max){input.value=dca[key];ctx.toast('請在 '+input.min+' 到 '+input.max+' 之間輸入數字');return}
        dca[key]=v;
        if(input.type==='range'){
          input.parentNode.querySelector('b').textContent=key==='rate'?v.toFixed(1)+'%':v+(key==='years'?' 年':' 萬元');
        }
        renderDca(true);
      };
      if(input.type==='range')input.oninput=apply;
      else input.onchange=apply;
    };
    bind('#d-init', 'initWan');
    bind('#d-mo', 'monthlyWan');
    bind('#d-yr', 'years');
    bind('#d-rate', 'rate');
    bind('#d-inf', 'inflation');
    bind('#d-swr', 'swr');
    root.querySelector('#d-save-note').onclick = () => {
      ctx.addJournalNote({
        title: `複利試算：${dca.years} 年月投 ${dca.monthlyWan} 萬 → ${fmt(endBase / 10000, 0)} 萬`,
        text: `起始 ${dca.initWan} 萬＋每月 ${dca.monthlyWan} 萬，年化 ${dca.rate}% 達 ${fmt(endBase / 10000, 0)} 萬（實質購買力 ${fmt(realEnd / 10000, 0)} 萬），依 ${dca.swr}% 提領率約月領 ${fmtInt(swrMonth)} 元。`,
      });
      ctx.toast('已儲存複利藍圖到「我的研究筆記」');
    };
  };

  const renderDivCal = () => {
    ctx.saveLS('wd5-div-plan', divHoldings);
    const months = Array.from({ length: 12 }, (_, idx) => ({ month: idx + 1, total: 0, items: [] }));
    let totalInvestWan = 0;
    divHoldings.forEach(h => {
      const amt = Math.max(0, Number(h.amountWan) || 0) * 10000;
      totalInvestWan += Number(h.amountWan) || 0;
      const annualDiv = amt * ((Number(h.yieldPct) || 0) / 100);
      const ms = Array.isArray(h.months) ? h.months : [7];
      if (!ms.length) return;
      const perPay = annualDiv / ms.length;
      ms.forEach(m => {
        if (m >= 1 && m <= 12) {
          months[m - 1].total += perPay;
          months[m - 1].items.push({ code: h.code, name: h.name, amt: perPay });
        }
      });
    });
    const annualTotal = months.reduce((a, m) => a + m.total, 0);
    const avgMonthly = annualTotal / 12;
    const avgYield = totalInvestWan > 0 ? (annualTotal / (totalInvestWan * 10000) * 100) : 0;
    const maxM = months.reduce((a, b) => b.total > a.total ? b : a, months[0]);
    const minM = months.reduce((a, b) => b.total < a.total ? b : a, months[0]);

    const body = root.querySelector('#pl-body');
    body.innerHTML = `
      <div class="kpi-strip" style="margin-bottom:16px">
        <div class="kpi"><label>投入總本金</label><strong>${fmt(totalInvestWan, 1)} 萬</strong><small>共 ${divHoldings.length} 檔領息標的</small></div>
        <div class="kpi hl"><label>預估全年總配息</label><strong class="up">${fmtInt(annualTotal)} 元</strong><small>組合加權殖利率 ${avgYield.toFixed(2)}%</small></div>
        <div class="kpi"><label>每月平均配息</label><strong>${fmtInt(avgMonthly)} 元</strong><small>最低 ${minM.month} 月 (${fmtInt(minM.total)})</small></div>
        <div class="kpi"><label>領息最高月份</label><strong>${maxM.month} 月 · ${fmtInt(maxM.total)} 元</strong><small>可混搭季配錯開達成月月領</small></div>
      </div>

      <div class="grid g-12">
        <section class="card c-7">
          <div class="card-head">
            <div>
              <h3>📊 1～12 月預估配息現金流柱狀圖</h3>
              <div class="card-sub">先按「匯入問卷藍圖」帶入最新的股債部位，預留現金不計息。金額、殖利率與配息月份均為假設。</div>
            </div>
          </div>
          <div id="div-bar-chart" style="min-height:200px"></div>
          <div class="grid g-4" style="gap:8px;margin-top:12px">
            ${months.map(m => `
              <div class="card soft" style="padding:8px 10px">
                <div class="row-between"><b>${m.month} 月</b><span class="${m.total > 0 ? 'up' : 'flat'}" style="font-weight:750">$${fmtInt(m.total)}</span></div>
                <div class="card-sub" style="margin-top:3px;font-size:10.5px">${m.items.map(i => i.code).join('、') || '無配息'}</div>
              </div>`).join('')}
          </div>
        </section>

        <section class="card c-5">
          <div class="card-head">
            <h3>🧺 持股投入調整</h3>
            <div class="chip-group">
              <button class="btn ghost sm" id="div-imp-wl">匯入自選股</button>
              <button class="btn teal sm" id="div-imp-wiz">匯入問卷藍圖</button>
            </div>
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px" id="div-rows">
            ${divHoldings.map((h, idx) => `
              <div class="card soft" style="padding:10px 12px">
                <div class="row-between" style="margin-bottom:6px">
                  <button class="stock-link" data-open="${esc(h.code)}">${esc(h.code)} ${esc(h.name)}</button>
                  <button class="btn ghost sm" data-del="${idx}" style="padding:2px 6px">✕</button>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <div><label class="card-sub">投入金額 (萬)</label><input type="number" data-amt="${idx}" min="0" step="0.0001" value="${h.amountWan}"></div>
                  <div><label class="card-sub">預估殖利率 (%)</label><input type="number" data-yld="${idx}" min="0" max="20" step="0.1" value="${h.yieldPct}"></div>
                </div>
                <div class="card-sub" style="margin-top:5px">${h.months?.length?'配息月份　'+h.months.join('、')+' 月':'不配息（不計入月曆收入）'}</div>
              </div>`).join('')}
          </div>
          <div style="display:flex;gap:8px">
            <input type="text" id="div-add-code" placeholder="輸入代號新增（如 0056 / 00929 / 2330）">
            <button class="btn primary sm" id="div-add-btn">＋ 新增</button>
          </div>
        </section>
      </div>
    `;

    renderBarChart(root.querySelector('#div-bar-chart'), months.map(m => ({
      label: `${m.month}月`,
      value: Math.round(m.total),
      color: m.total >= avgMonthly ? '#c9788d' : '#488579',
    })), { height: 210, unit: '元', diverging: false });

    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.navigate('instrument', b.dataset.open));
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      divHoldings.splice(Number(b.dataset.del), 1);
      renderDivCal();
    });
    root.querySelectorAll('[data-amt]').forEach(inp => inp.onchange = () => {
      divHoldings[Number(inp.dataset.amt)].amountWan = Math.max(0, Number(inp.value) || 0);
      renderDivCal();
    });
    root.querySelectorAll('[data-yld]').forEach(inp => inp.onchange = () => {
      divHoldings[Number(inp.dataset.yld)].yieldPct = Math.min(20, Math.max(0, Number(inp.value) || 0));
      renderDivCal();
    });

    const addCodes = async (codeList, defaultWan = 20) => {
      const cat = await ctx.getApi('/api/fugle/etfs?cat=ALL');
      const etfMap = Object.fromEntries((cat.rows || []).map(r => [r.code, r]));
      let added=0;
      for (const raw of codeList) {
        const c = String(raw).trim().toUpperCase();
        if (!/^[0-9A-Z]{4,8}$/.test(c) || divHoldings.some(h => h.code === c)) continue;
        let name = c, yld = 4.0, freq = '季配';
        if (etfMap[c]) {
          name = etfMap[c].name; yld = etfMap[c].yield ?? 0; freq = etfMap[c].divFreq || '季配';
        } else {
          const inst = await ctx.getApi(`/api/instrument/${encodeURIComponent(c)}`);
          if (!inst.ok) continue;
          name = inst.stock.name; yld = inst.stock.yield ?? 0; freq = inst.stock.divFreq || '年配';
        }
        added++; divHoldings.push({ code: c, name, amountWan: defaultWan, yieldPct: freq.includes('不配')?0:yld, months: freq.includes('不配')?[]:PAYOUT_MONTHS[c] || defaultPayoutMonths(freq) });
      }
      if(!added){ctx.toast('代號已存在或快照未收錄，請檢查輸入。');return}
      ctx.toast('新增 '+added+' 檔，配息月份與殖利率為試算假設。');
      renderDivCal();
    };

    root.querySelector('#div-add-btn').onclick = () => {
      const c = root.querySelector('#div-add-code').value.trim();
      if (c) addCodes([c], 20);
    };
    root.querySelector('#div-imp-wl').onclick = async () => {
      const wl = ctx.getWatchlist();
      if (!wl.length) { ctx.toast('目前自選股清單為空'); return; }
      await addCodes(wl.slice(0, 6), 20);

    };
    root.querySelector('#div-imp-wiz').onclick = async () => {
      const wiz = ctx.loadLS('wd4-wizard-last-plan', null);
      if (wiz && Array.isArray(wiz.picks) && wiz.picks.length) {
        const imported = plannerImport(wiz.picks);
        if (!imported) { ctx.toast('缺少有效配置金額，請先重新開啟新手投資配置問卷'); return; }
        divHoldings = imported;
        renderDivCal();
        ctx.toast('已匯入最近一次新手配置問卷持股');
      } else {
        ctx.toast('尚未完成問卷藍圖，請先到「新手配置問卷」產生配置');
      }
    };
  };

  root.querySelectorAll('#pl-tabs button').forEach(b => b.onclick = () => {
    root.querySelectorAll('#pl-tabs button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    tab = b.dataset.t;
    if(root.isConnected)history.replaceState(null,'',tab==='div'?'#dividends':'#planner');
    if (tab === 'dca') renderDca(); else renderDivCal();
  });

  if(startTab==='div')root.querySelector('#pl-tabs [data-t="div"]').click();
  else renderDca();
}
