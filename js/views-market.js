/**
 * 等等鴨 V4｜全市場情報模組
 * 包含：盤前總覽 (Overview)、市場總覽與篩選器 (Market Overview & Screener)、
 * 市場環境深度分析 (Market Environment 4 Tabs)、排行榜與產業熱度 (Rankings)、財經日曆 (Calendar)
 */
import { renderLineChart, renderMiniCandles, renderGaugeSvg, renderBarChart, renderHistogram11, sparkSvg } from './charts.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => Number.isFinite(n) ? n.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const fmtInt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—';
const chgCls = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
const chgTag = (v, suffix = '%') => {
  if (!Number.isFinite(v)) return '<span class="tag-flat">—</span>';
  const cls = v > 0 ? 'tag-up' : v < 0 ? 'tag-down' : 'tag-flat';
  const arrow = v > 0 ? '▲ ' : v < 0 ? '▼ ' : '';
  return `<span class="${cls}">${arrow}${v >= 0 ? '+' : ''}${v.toFixed(2)}${suffix}</span>`;
};

/* ===================== 1. 盤前總覽 (Overview) ===================== */

export async function renderOverview(root, ctx) {
  const ov = await ctx.getApi('/api/overview');
  const { taiexLatest: tx, environment: env, breadth: brd, flows, contrib, world, calendarWeek, signalsTop, freshness } = ov;
  let range = '1Y';
  let contribTab = 'top30';
  let contribQ = '';
  let worldTab = 'all';
  let wlMode = 'cards';

  const unreadCount = ctx.getNotifications().filter(n => !n.read).length;

  root.innerHTML = `
    <!-- 新手配置快啟橫幅 -->
    <div class="duck-coach" style="margin-bottom:16px;justify-content:space-between;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:14px;flex:1;min-width:260px">
        <img src="assets/duck-portrait.svg" alt="等等鴨">
        <div>
          <div class="eyebrow">WAIT-DUCK V6 FLAGSHIP · AI 投顧 × 量化研究 × 新手配置</div>
          <div style="font-size:15px;font-weight:750;margin:3px 0">第一次投資不知道怎麼分配股債與進場時機？</div>
          <div class="card-sub">用 7 題白話問卷，根據目前大盤環境分（${env.score} · ${env.label}）幫你配出股債比、選股清單、倉位上限與分批入場計畫，或直接探索產業熱力圖、AI 選股與主動式 ETF。</div>
        </div>
      </div>
      <div class="chip-group">
        <button class="btn primary" id="ov-go-wiz">🧭 開始新手配置問卷 →</button>
        <button class="btn teal sm" data-nav="treemap">🗺️ 產業熱力圖</button>
        <button class="btn sm" data-nav="etf">🧺 ETF 專區</button>
        <button class="btn sm" data-nav="planner">🌱 複利×配息</button>
      </div>
    </div>

    <!-- 市場焦點發現中心：熱門個股 4 聯卡 + 即時直方圖與精選 ETF／策略 -->
    <div class="grid g-12" style="margin-bottom:16px">
      <section class="card c-7">
        <div class="card-head">
          <div>
            <h3>🔥 熱門焦點個股</h3>
            <div class="card-sub">高成交動能與波動焦點，點擊直接進入 K 線、樂活五線譜與 AI 雷達健檢</div>
          </div>
          <button class="btn ghost sm" data-nav="treemap">看熱力圖 →</button>
        </div>
        <div class="grid g-4" style="gap:10px;margin-bottom:14px">
          ${(ov.hotStocks || []).map(h => `
            <div class="card soft hot-card" data-open-inst="${esc(h.code)}" style="padding:11px 12px;cursor:pointer">
              <div class="row-between" style="margin-bottom:4px">
                <b style="font-size:13px">${esc(h.name)}</b>
                <span class="card-sub">${esc(h.code)}</span>
              </div>
              <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:6px">
                <strong class="${chgCls(h.changePct)}" style="font-size:16px">${fmt(h.close)}</strong>
                <span class="${chgCls(h.changePct)}" style="font-size:11px;font-weight:750">${h.changePct >= 0 ? '+' : ''}${h.changePct}%</span>
              </div>
              <div>${sparkSvg(h.spark, h.changePct >= 0 ? 'var(--up)' : 'var(--down)', 120, 30)}</div>
            </div>`).join('')}
        </div>

        <div style="border-top:1px solid var(--line);padding-top:12px">
          <div class="row-between" style="margin-bottom:8px">
            <b style="font-size:13px">🧺 熱門 ETF（含最新主動式 00981A / 00406A）</b>
            <button class="btn ghost sm" data-nav="etf">全部 30 檔 ETF →</button>
          </div>
          <div class="chip-group">
            ${(ov.hotEtfs || []).map(e => `
              <button class="chip-btn" data-open-inst="${esc(e.code)}">
                <b>${esc(e.code)}</b> ${esc(e.name)}
                ${e.mgmtStyle === '主動式' ? '<span class="pill rose" style="padding:0 5px;font-size:9.5px">主動</span>' : ''}
                <span class="${chgCls(e.changePct)}">${e.changePct >= 0 ? '+' : ''}${e.changePct}%</span>
              </button>`).join('')}
          </div>
        </div>
      </section>

      <section class="card c-5">
        <div class="card-head">
          <div>
            <h3>📊 快照漲跌分布直方圖</h3>
            <div class="card-sub">點擊任一區間直接跳轉完整排行篩選</div>
          </div>
          <button class="btn ghost sm" data-nav="rank">完整排行 →</button>
        </div>
        <div id="ov-hist-preview"></div>
        <div style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px">
          <div class="row-between" style="margin-bottom:6px">
            <b style="font-size:12.5px">💎 精選策略選股預覽</b>
            <button class="btn ghost sm" data-nav="strategies">12 大策略牆 →</button>
          </div>
          <div style="display:grid;gap:6px">
            ${(ov.featuredStrategies || []).map(s => `
              <div class="card soft" data-nav="strategies" style="padding:7px 10px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:12px">
                <span><b>${esc(s.title)}</b></span>
                <span class="pill teal" style="padding:1px 7px;font-size:10.5px">${s.count} 檔符合 →</span>
              </div>`).join('')}
          </div>
        </div>
      </section>
    </div>

    <div class="grid g-12">
      <!-- 今日狀態 -->
      <section class="card c-5">
        <div class="card-head">
          <h3>📋 今日狀態</h3>
          <button class="btn ghost sm" data-nav="freshness">資料狀態 →</button>
        </div>
        <div class="kpi-strip">
          <div class="kpi"><label>資料可信狀態</label><strong class="down">${freshness.freshCount}/${freshness.totalCount} 最新</strong><small>最後掃描 ${esc(ov.scanTime)}</small></div>
          <div class="kpi"><label>待閱通知／訊號</label><strong>${unreadCount} 則未讀</strong><small>今日通過訊號 ${signalsTop.length}+ 檔</small></div>
        </div>
        <div style="margin-top:14px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <b style="font-size:13px">最新站內通知</b>
            <button class="btn ghost sm" data-nav="events">全部通知 →</button>
          </div>
          <div style="display:grid;gap:7px">
            ${ctx.getNotifications().slice(0, 3).map(n => `
              <div class="card soft" style="padding:9px 11px">
                <div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px">
                  <b>${n.level === 'alert' ? '🚨 ' : n.level === 'warn' ? '⚠️ ' : '🔔 '}${esc(n.title)}</b>
                  <span class="card-sub">${esc(n.time)}</span>
                </div>
                <div class="card-sub" style="margin-top:3px">${esc(n.body)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- 加權指數走勢 1M/3M/6M/1Y -->
      <section class="card c-7">
        <div class="card-head">
          <div>
            <h3>📈 加權指數走勢</h3>
            <div class="card-sub" id="ov-idx-sub">收盤 ${fmt(tx.close)} · ${esc(ov.taiexSource)}</div>
          </div>
          <div class="tabs" id="ov-rng-tabs">
            ${['1M', '3M', '6M', '1Y'].map(r => `<button class="${r === range ? 'on' : ''}" data-r="${r}">${r}</button>`).join('')}
          </div>
        </div>
        <div id="ov-idx-chart" class="chart-box"></div>
      </section>

      <!-- 加權指數日 K 近 20 日卡 -->
      <section class="card c-4">
        <div class="card-head">
          <div>
            <h3>🕯️ 加權指數（TAIEX）</h3>
            <div class="card-sub">${esc(ov.date)} 收盤</div>
          </div>
          ${chgTag(tx.changePct)}
        </div>
        <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:6px">
          <strong style="font-size:30px;letter-spacing:-.8px" class="${chgCls(tx.change)}">${fmt(tx.close)}</strong>
          <span class="card-sub">${tx.change >= 0 ? '▲' : '▼'} ${fmt(Math.abs(tx.change))} · 成交 ${fmtInt(tx.turnover)} 億</span>
        </div>
        <div class="card-sub" style="margin-bottom:6px">日 K 近 20 日 · <span style="color:#c69137">MA5 ${fmt(tx.ma5)}</span> · <span style="color:#9b8bc0">MA10 ${fmt(tx.ma10)}</span></div>
        <div id="ov-mini-k"></div>
        <div class="grid g-3" style="gap:8px;margin-top:10px;font-size:12px">
          <div class="card soft" style="padding:7px 9px"><span class="card-sub">開盤</span><br><b>${fmt(tx.open)}</b></div>
          <div class="card soft" style="padding:7px 9px"><span class="card-sub">最高</span><br><b>${fmt(tx.high)}</b></div>
          <div class="card soft" style="padding:7px 9px"><span class="card-sub">最低</span><br><b>${fmt(tx.low)}</b></div>
          <div class="card soft" style="padding:7px 9px"><span class="card-sub">昨收</span><br><b>${fmt(tx.prev)}</b></div>
          <div class="card soft" style="padding:7px 9px"><span class="card-sub">量比 5日</span><br><b>${tx.volRatio5}x</b></div>
          <div class="card soft" style="padding:7px 9px"><span class="card-sub">外資現貨</span><br><b class="${chgCls(flows.latest.foreign)}">${flows.latest.foreign >= 0 ? '+' : ''}${flows.latest.foreign} 億</b></div>
        </div>
      </section>

      <!-- 市場脈動（情緒儀表 + 漲跌家數 + 三大法人 + 期貨資金） -->
      <section class="card c-8">
        <div class="card-head">
          <div>
            <h3>💓 市場脈動</h3>
            <div class="card-sub">加權 ${fmt(tx.close)}（${tx.changePct >= 0 ? '+' : ''}${tx.changePct}%），外資 ${flows.latest.foreign >= 0 ? '買超' : '賣超'} ${Math.abs(flows.latest.foreign)} 億，市場情緒 ${env.sentiment}（${env.sentimentLabel}）</div>
          </div>
          <button class="btn ghost sm" data-nav="market">市場環境分析 →</button>
        </div>
        <div class="grid g-3" style="align-items:start">
          <div style="text-align:center">
            <div class="card-sub" style="margin-bottom:4px">市場情緒（0 恐慌 ～ 100 樂觀）</div>
            ${renderGaugeSvg(env.sentiment, env.sentimentLabel, `環境評分 ${env.score} · ${env.label}`)}
            <div class="card-sub" style="margin-top:4px">20MA ${fmtInt(env.ma20)} / 60MA ${fmtInt(env.ma60)}</div>
          </div>

          <div style="display:grid;gap:12px">
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <b>上市漲跌家數</b><span class="card-sub">漲停 ${brd.tse.limitUp} · 跌停 ${brd.tse.limitDown}</span>
              </div>
              <div class="bar-track" style="height:10px">
                <div class="bar-fill" style="width:${brd.tse.upPct}%;background:var(--up)"></div>
                <div class="bar-fill" style="width:${100 - brd.tse.upPct}%;background:var(--down)"></div>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-top:4px">
                <span class="up">漲 ${brd.tse.up} (${brd.tse.upPct}%)</span><span class="flat">平 ${brd.tse.flat}</span><span class="down">跌 ${brd.tse.down}</span>
              </div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <b>上櫃漲跌家數</b><span class="card-sub">漲停 ${brd.otc.limitUp} · 跌停 ${brd.otc.limitDown}</span>
              </div>
              <div class="bar-track" style="height:10px">
                <div class="bar-fill" style="width:${brd.otc.upPct}%;background:var(--up)"></div>
                <div class="bar-fill" style="width:${100 - brd.otc.upPct}%;background:var(--down)"></div>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-top:4px">
                <span class="up">漲 ${brd.otc.up} (${brd.otc.upPct}%)</span><span class="flat">平 ${brd.otc.flat}</span><span class="down">跌 ${brd.otc.down}</span>
              </div>
            </div>
            <div class="card soft" style="padding:10px 12px">
              <div style="font-size:12px;font-weight:700;margin-bottom:6px">三大法人買賣超（億元）</div>
              <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;font-size:12px">
                <div><span class="card-sub">外資</span><br><b class="${chgCls(flows.latest.foreign)}">${flows.latest.foreign >= 0 ? '+' : ''}${flows.latest.foreign}</b></div>
                <div><span class="card-sub">投信</span><br><b class="${chgCls(flows.latest.trust)}">${flows.latest.trust >= 0 ? '+' : ''}${flows.latest.trust}</b></div>
                <div><span class="card-sub">自營</span><br><b class="${chgCls(flows.latest.dealer)}">${flows.latest.dealer >= 0 ? '+' : ''}${flows.latest.dealer}</b></div>
                <div><span class="card-sub">合計</span><br><b class="${chgCls(flows.latest.total)}">${flows.latest.total >= 0 ? '+' : ''}${flows.latest.total}</b></div>
              </div>
            </div>
          </div>

          <div style="display:grid;gap:8px;font-size:12.5px">
            <div class="card soft" style="padding:9px 12px;display:flex;justify-content:space-between"><span>外資台指淨未平倉</span><b class="${chgCls(flows.taifex.foreignNetOI)}">${fmtInt(flows.taifex.foreignNetOI)} 口</b></div>
            <div class="card soft" style="padding:9px 12px;display:flex;justify-content:space-between"><span>投信台指淨未平倉</span><b class="${chgCls(flows.taifex.trustNetOI)}">+${fmtInt(flows.taifex.trustNetOI)} 口</b></div>
            <div class="card soft" style="padding:9px 12px;display:flex;justify-content:space-between"><span>選擇權 P/C（未平倉）</span><b>${flows.taifex.pcRatioOI}%</b></div>
            <div class="card soft" style="padding:9px 12px;display:flex;justify-content:space-between"><span>上市融資餘額</span><b>${fmtInt(flows.latest.margin)} 億 <small class="${chgCls(flows.marginChgPct)}">(${flows.marginChgPct >= 0 ? '+' : ''}${flows.marginChgPct}%)</small></b></div>
            <div class="card soft" style="padding:9px 12px;display:flex;justify-content:space-between"><span>上市成交金額</span><b>${fmtInt(flows.latest.turnover)} 億</b></div>
          </div>
        </div>
      </section>

      <!-- 權值股貢獻點數 -->
      <section class="card c-7">
        <div class="card-head">
          <div>
            <h3>⚖️ 權值股貢獻點數</h3>
            <div class="card-sub">${esc(contrib.date)} 收盤 · 依證交所權值結構計算 · 成分股 ${contrib.includedCount} 檔</div>
          </div>
          <div class="tabs" id="ov-ic-tabs">
            ${[['top30', '權值前 30'], ['gainers', '拉抬最多'], ['losers', '拖累最多'], ['sectors', '產業'], ['all', '全部']].map(([k, l]) => `<button class="${k === contribTab ? 'on' : ''}" data-ict="${k}">${l}</button>`).join('')}
          </div>
        </div>
        <div class="kpi-strip" style="margin-bottom:10px">
          <div class="kpi"><label>上漲股合計貢獻</label><strong class="up">+${fmt(contrib.upPoints)} 點</strong><small>${contrib.upCount} 檔</small></div>
          <div class="kpi"><label>下跌股合計貢獻</label><strong class="down">${fmt(contrib.downPoints)} 點</strong><small>${contrib.downCount} 檔</small></div>
          <div class="kpi"><label>前 30 大權值股</label><strong class="${chgCls(contrib.top30Points)}">${contrib.top30Points >= 0 ? '+' : ''}${fmt(contrib.top30Points)} 點</strong><small>合計權重 ${contrib.top30Weight}%</small></div>
        </div>
        <details style="font-size:12px;color:var(--teal-dark);margin-bottom:10px">
          <summary style="cursor:pointer;font-weight:650">✓ 對帳檢核：加總 ${contrib.sumPoints >= 0 ? '+' : ''}${fmt(contrib.sumPoints)} 點 vs 官方 ${contrib.officialPoints >= 0 ? '+' : ''}${fmt(contrib.officialPoints)} 點（差 ${fmt(contrib.residual)} 點）</summary>
          <p class="card-sub" style="margin:6px 0 0">條長以該組第二大絕對值作為比例基準，避免單一超大權值股（如台積電）壓扁其他成分股條長；超長條以斜線標示截斷，右側點數照實顯示。</p>
        </details>
        <input id="ov-ic-search" type="search" placeholder="篩選權值股代號或名稱…" style="margin-bottom:8px;max-width:260px">
        <div id="ov-ic-list" style="max-height:360px;overflow-y:auto"></div>
      </section>

      <!-- 自選股快速卡片 + 今日精選訊號 -->
      <div class="c-5 grid" style="align-content:start">
        <section class="card">
          <div class="card-head">
            <h3>⭐ 我的自選股</h3>
            <div style="display:flex;gap:6px;align-items:center">
              <div class="tabs"><button class="${wlMode === 'cards' ? 'on' : ''}" id="ov-wl-c">卡片</button><button class="${wlMode === 'list' ? 'on' : ''}" id="ov-wl-l">列表</button></div>
              <button class="btn ghost sm" data-nav="watchlist">管理 →</button>
            </div>
          </div>
          <div id="ov-wl-body">載入中…</div>
        </section>

        <section class="card">
          <div class="card-head">
            <h3>⚡ 今日焦點量化訊號</h3>
            <button class="btn ghost sm" data-nav="signals">全部訊號 →</button>
          </div>
          <div style="display:grid;gap:8px">
            ${signalsTop.slice(0, 4).map(s => `
              <div class="card soft" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px">
                <div>
                  <span class="grade-badge grade-${s.grade_en}" style="width:24px;height:24px;font-size:12px;margin-right:6px">${s.grade}</span>
                  <button class="stock-link" data-open-inst="${s.code}">${esc(s.name)} <small>${s.code}</small></button>
                  <div class="card-sub" style="margin-top:3px">現價 ${fmt(s.close)} · 停損 ${fmt(s.stop_loss)} · 目標1 ${fmt(s.target1)}</div>
                </div>
                <div style="text-align:right">
                  <b style="font-size:18px;color:var(--rose-dark)">${s.score}</b><span class="card-sub"> 分</span>
                  <div class="card-sub">追高：${s.chase_risk}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>

      <!-- 全球市場 -->
      <section class="card c-12">
        <div class="card-head">
          <div>
            <h3>🌍 全球市場與跨資產脈動</h3>
            <div class="card-sub">台北時間 ${esc(world.asOf)} · ${esc(world.source)}</div>
          </div>
          <div class="tabs" id="ov-w-tabs">
            ${[['all', '重點精選'], ['indices', '全球股指'], ['futures', '期貨與 VIX'], ['bonds', '美債殖利率'], ['fx_comm', '匯率與商品'], ['crypto', '加密資產']].map(([k, l]) => `<button class="${k === worldTab ? 'on' : ''}" data-wt="${k}">${l}</button>`).join('')}
          </div>
        </div>
        <div class="session-bar">
          ${[['台股 (TW)', '09:00–13:30'], ['日股 (JP)', '08:00–14:30'], ['歐股 (EU)', '16:00–00:30'], ['美股 (US)', '22:30–05:00']].map(([m, hrs]) => {
            const hr = new Date().getHours();
            const isWknd = [0, 6].includes(new Date().getDay());
            const live = !isWknd && ((m.includes('TW') && hr >= 9 && hr < 14) || (m.includes('JP') && hr >= 8 && hr < 15) || (m.includes('EU') && hr >= 16) || (m.includes('US') && (hr >= 22 || hr < 5)));
            return `<div class="session-item"><span><b>${m}</b> <small class="card-sub">${hrs}</small></span><span class="pill ${live ? 'teal' : ''}" style="padding:2px 8px;font-size:10px">${live ? '● 交易中' : '休市'}</span></div>`;
          }).join('')}
        </div>
        <div id="ov-world-grid" class="world-grid"></div>
      </section>

      <!-- 本週財經日曆 + 類股資金流向 -->
      <section class="card c-5">
        <div class="card-head">
          <h3>📅 近期重要財經日曆</h3>
          <button class="btn ghost sm" data-nav="calendar">完整日曆 →</button>
        </div>
        <div style="display:grid;gap:8px">
          ${calendarWeek.map(ev => `
            <div class="card soft" style="padding:9px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px">
              <div>
                <div style="font-size:11px;color:var(--muted)">${ev.date} ${ev.time} · <span class="pill ${ev.importance === '高' ? 'rose' : 'teal'}" style="padding:1px 6px;font-size:10px">${ev.region} · ${ev.importance}</span></div>
                <div style="font-weight:700;font-size:13px;margin-top:3px">${esc(ev.title)}</div>
              </div>
              <div class="card-sub" style="text-align:right;white-space:nowrap">預估 ${esc(ev.estimate || '—')}<br>前值 ${esc(ev.prev || '—')}</div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="card c-7">
        <div class="card-head">
          <div>
            <h3>🔥 類股資金流向與平均漲跌幅</h3>
            <div class="card-sub">${esc(ov.date)} · 點擊產業前往排行榜細看</div>
          </div>
          <button class="btn ghost sm" data-nav="rank">完整排行 →</button>
        </div>
        <div class="heat-grid">
          ${flows.sectors.slice(0, 12).map(s => `
            <button class="heat-cell" data-rank-sec="${esc(s.sector)}" style="background:${s.avgChg > 0 ? 'var(--up-bg)' : s.avgChg < 0 ? 'var(--down-bg)' : 'var(--soft)'}">
              <strong>${esc(s.sector)}</strong>
              <b class="${chgCls(s.avgChg)}">${s.avgChg >= 0 ? '+' : ''}${s.avgChg.toFixed(2)}%</b>
              <small>領漲：${esc(s.leader)} (${s.count}檔)</small>
            </button>
          `).join('')}
        </div>
      </section>
    </div>
  `;

  // Chart renderers
  const drawIndex = () => {
    const cnt = { '1M': 22, '3M': 66, '6M': 130, '1Y': 242 }[range] || 242;
    const slice = ov.taiexSeries.slice(-cnt);
    const ret = slice.length >= 2 ? (slice.at(-1).c / slice[0].c - 1) * 100 : 0;
    root.querySelector('#ov-idx-sub').innerHTML = `近 ${range} <b class="${chgCls(ret)}">${ret >= 0 ? '+' : ''}${ret.toFixed(2)}%</b> · 收盤 ${fmt(tx.close)} · 共 ${slice.length} 個交易日`;
    renderLineChart(root.querySelector('#ov-idx-chart'), [
      { color: '#488579', fill: true, values: slice.map(b => ({ date: b.d.slice(5), value: b.c })) },
    ], { height: 225 });
  };
  drawIndex();
  renderMiniCandles(root.querySelector('#ov-mini-k'), ov.taiex20);
  if (ov.histogramPreview) {
    renderHistogram11(root.querySelector('#ov-hist-preview'), {
      ...ov.histogramPreview,
      activeBucket: '',
    }, bkey => {
      ctx.state.rankBucket = bkey;
      ctx.navigate('rank');
    }, { compact: true });
  }

  root.querySelectorAll('#ov-rng-tabs button').forEach(b => b.onclick = () => {
    range = b.dataset.r;
    root.querySelectorAll('#ov-rng-tabs button').forEach(x => x.classList.toggle('on', x === b));
    drawIndex();
  });

  // Index contrib list
  const drawContrib = () => {
    const host = root.querySelector('#ov-ic-list');
    const q = contribQ.trim().toLowerCase();
    if (contribTab === 'sectors') {
      const list = contrib.sectors.filter(s => !q || s.sector.toLowerCase().includes(q));
      const mx = Math.max(1, ...list.map(x => Math.abs(x.points)));
      host.innerHTML = list.map(s => {
        const w = Math.min(48, Math.abs(s.points) / mx * 48);
        const col = s.points >= 0 ? 'var(--up)' : 'var(--down)';
        return `<div class="contrib-row" data-rank-sec="${esc(s.sector)}">
          <b>${esc(s.sector)}</b><span class="card-sub">${s.weight}%</span><span class="card-sub">${s.count}檔</span>
          <div class="contrib-bar-box"><div class="contrib-bar-mid"></div><div class="contrib-bar" style="background:${col};${s.points >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`}"></div></div>
          <b class="${chgCls(s.points)}" style="text-align:right">${s.points >= 0 ? '+' : ''}${fmt(s.points)}</b>
        </div>`;
      }).join('');
    } else {
      const list = (contrib[contribTab] || []).filter(r => !q || r.code.includes(q) || r.name.toLowerCase().includes(q));
      const absVals = list.map(r => Math.abs(r.points)).sort((a, b) => b - a);
      const scaleMax = Math.max(1, absVals[1] || absVals[0] || 1);
      host.innerHTML = list.map(r => {
        const cut = Math.abs(r.points) > scaleMax * 1.15;
        const w = Math.min(48, Math.abs(r.points) / scaleMax * 44);
        const col = r.points >= 0 ? 'var(--up)' : 'var(--down)';
        return `<div class="contrib-row" data-open-inst="${r.code}">
          <div><b>${esc(r.name)}</b> <small class="card-sub">${r.code}</small></div>
          <span class="card-sub">${r.weight.toFixed(2)}%</span>
          <span class="${chgCls(r.changePct)}">${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}%</span>
          <div class="contrib-bar-box"><div class="contrib-bar-mid"></div><div class="contrib-bar ${cut ? 'cut' : ''}" style="background:${col};${r.points >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`}"></div></div>
          <b class="${chgCls(r.points)}" style="text-align:right">${r.points >= 0 ? '+' : ''}${fmt(r.points)}</b>
        </div>`;
      }).join('') || '<div class="card-sub" style="padding:18px;text-align:center">沒有符合的權值股</div>';
    }
    host.querySelectorAll('[data-open-inst]').forEach(el => el.onclick = () => ctx.openInstrument(el.dataset.openInst));
    host.querySelectorAll('[data-rank-sec]').forEach(el => el.onclick = () => { ctx.state.rankSector = el.dataset.rankSec; ctx.navigate('rank'); });
  };
  drawContrib();
  root.querySelectorAll('#ov-ic-tabs button').forEach(b => b.onclick = () => {
    contribTab = b.dataset.ict;
    root.querySelectorAll('#ov-ic-tabs button').forEach(x => x.classList.toggle('on', x === b));
    drawContrib();
  });
  root.querySelector('#ov-ic-search').oninput = e => { contribQ = e.target.value; drawContrib(); };

  // World markets grid
  const drawWorld = () => {
    const items = worldTab === 'all'
      ? [world.indices[0], world.indices[2], world.indices[5], world.futures[2], world.bonds[2], world.fx_comm[0], world.fx_comm[3], world.crypto[0]]
      : (world[worldTab] || []);
    root.querySelector('#ov-world-grid').innerHTML = items.map(it => {
      const pos = it.hi > it.lo ? Math.max(4, Math.min(96, (it.price - it.lo) / (it.hi - it.lo) * 100)) : 50;
      const col = it.chg >= 0 ? 'var(--up)' : 'var(--down)';
      return `<div class="world-card">
        <div class="top"><b style="font-size:13px">${esc(it.name)}</b><span class="card-sub">${esc(it.region)}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:6px">
          <div>
            <div class="px">${fmt(it.price, it.price > 500 ? 0 : 2)}</div>
            <span class="${chgCls(it.chg)}" style="font-size:12px;font-weight:700">${it.chg >= 0 ? '+' : ''}${it.chg.toFixed(2)}%</span>
          </div>
          ${sparkSvg(it.spark, col, 74, 26)}
        </div>
        <div class="range-bar"><div class="range-dot" style="left:${pos}%"></div></div>
        <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--muted)"><span>${fmt(it.lo, it.lo > 500 ? 0 : 1)}</span><span>${esc(it.asof)}</span><span>${fmt(it.hi, it.hi > 500 ? 0 : 1)}</span></div>
      </div>`;
    }).join('');
  };
  drawWorld();
  root.querySelectorAll('#ov-w-tabs button').forEach(b => b.onclick = () => {
    worldTab = b.dataset.wt;
    root.querySelectorAll('#ov-w-tabs button').forEach(x => x.classList.toggle('on', x === b));
    drawWorld();
  });

  // Watchlist preview
  const drawWl = async () => {
    const host = root.querySelector('#ov-wl-body');
    const codes = ctx.getWatchlist();
    if (!codes.length) {
      host.innerHTML = `<div class="card soft" style="text-align:center;padding:20px">
        <div style="font-weight:700;margin-bottom:4px">還沒有自選股</div>
        <div class="card-sub" style="margin-bottom:10px">在個股研究頁按 ☆，或透過新手配置問卷一鍵加入！</div>
        <button class="btn sm primary" id="ov-wl-add-demo">先加入 2330 / 0050 / 00679B</button>
      </div>`;
      host.querySelector('#ov-wl-add-demo').onclick = () => { ['2330', '0050', '00679B'].forEach(c => ctx.toggleWatch(c, true)); drawWl(); };
      return;
    }
    const { items } = await ctx.getApi(`/api/watchlist/quotes?codes=${encodeURIComponent(codes.slice(0, 6).join(','))}`);
    if (wlMode === 'cards') {
      host.innerHTML = `<div class="grid g-2" style="gap:9px">${items.map(s => `
        <div class="card soft" style="padding:10px 12px;cursor:pointer" data-open-inst="${s.code}">
          <div style="display:flex;justify-content:space-between"><b>${esc(s.name)}</b><span class="card-sub">${s.code}</span></div>
          <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:6px">
            <div><strong style="font-size:16px">${fmt(s.close)}</strong><div class="${chgCls(s.changePct)}" style="font-size:11.5px;font-weight:700">${s.changePct >= 0 ? '+' : ''}${s.changePct.toFixed(2)}%</div></div>
            ${sparkSvg(s.spark, s.changePct >= 0 ? 'var(--up)' : 'var(--down)', 62, 22)}
          </div>
        </div>
      `).join('')}</div>`;
    } else {
      host.innerHTML = `<div class="tbl-wrap"><table><tbody>${items.map(s => `
        <tr style="cursor:pointer" data-open-inst="${s.code}">
          <td class="tl"><b>${esc(s.name)}</b> <span class="card-sub">${s.code}</span></td>
          <td class="mono">${fmt(s.close)}</td>
          <td class="${chgCls(s.changePct)} mono">${s.changePct >= 0 ? '+' : ''}${s.changePct.toFixed(2)}%</td>
        </tr>
      `).join('')}</tbody></table></div>`;
    }
    host.querySelectorAll('[data-open-inst]').forEach(el => el.onclick = () => ctx.openInstrument(el.dataset.openInst));
  };
  drawWl();
  root.querySelector('#ov-wl-c').onclick = () => { wlMode = 'cards'; root.querySelector('#ov-wl-c').classList.add('on'); root.querySelector('#ov-wl-l').classList.remove('on'); drawWl(); };
  root.querySelector('#ov-wl-l').onclick = () => { wlMode = 'list'; root.querySelector('#ov-wl-l').classList.add('on'); root.querySelector('#ov-wl-c').classList.remove('on'); drawWl(); };

  // Global navigation hooks
  root.querySelector('#ov-go-wiz').onclick = () => ctx.navigate('wizard');
  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));
  root.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
  root.querySelectorAll('[data-rank-sec]').forEach(b => b.onclick = () => { ctx.state.rankSector = b.dataset.rankSec; ctx.navigate('rank'); });
}

/* ===================== 2. 市場總覽與全市場篩選 (Market Overview) ===================== */

export async function renderMarketOverview(root, ctx) {
  let market = 'ALL', sector = '', size = '', q = '', minChg = '', maxChg = '';
  const initial = await ctx.getApi('/api/market/screener');
  const allSectors = [...new Set(initial.sectors.map(s => s.sector))].sort();

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">MARKET OVERVIEW & SCREENER</div>
        <h2>市場總覽與全市場篩選器</h2>
        <p>整合市場狀態 Regime Baseline、除權息預告、處置／注意股清單、全產業強弱與全市場多條件篩選。</p>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <div class="tabs" id="mo-mk-tabs">
          <button class="on" data-mk="ALL">全部</button><button data-mk="TSE">上市</button><button data-mk="OTC">上櫃</button>
        </div>
        <button class="btn teal sm" id="mo-to-env">市場環境分析 →</button>
      </div>
    </div>

    <!-- Regime Baseline -->
    <section class="card" style="margin-bottom:16px">
      <div class="card-head">
        <h3>🧭 市場狀態 Regime（研究 Baseline）</h3>
        <span class="pill rose">${esc(initial.regime.composite)}</span>
      </div>
      <div class="grid g-4">
        ${initial.regime.components.map(c => `
          <div class="card soft" style="padding:12px 14px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="card-sub">${esc(c.key)}</span>
              <span class="pill ${c.state === 'bull' ? 'teal' : c.state === 'bear' ? 'rose' : 'gold'}" style="padding:2px 8px;font-size:10px">${esc(c.label)}</span>
            </div>
            <div style="font-size:12px;margin-top:8px;color:var(--ink-2)">${esc(c.note)}</div>
          </div>
        `).join('')}
      </div>
    </section>

    <!-- Ex-Div & Disposition -->
    <div class="grid g-2" style="margin-bottom:16px">
      <section class="card">
        <div class="card-head"><h3>💰 近期除權息預告</h3><span class="card-sub">除息前請留意填息率與現金流</span></div>
        <div class="tbl-wrap"><table>
          <thead><tr><th class="tl">日期</th><th class="tl">標的</th><th class="tl">類型</th><th>現金股利</th></tr></thead>
          <tbody>
            ${initial.exDiv.map(x => `<tr>
              <td class="tl mono">${x.date}</td>
              <td class="tl"><button class="stock-link" data-open-inst="${x.code}">${esc(x.name)} <small>${x.code}</small></button></td>
              <td class="tl card-sub">${esc(x.type)}</td>
              <td class="mono"><b>${fmt(x.cashDiv, 3)} 元</b></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>

      <section class="card">
        <div class="card-head"><h3>⚠️ 處置股與注意股監控</h3><span class="card-sub">處置股預設排除於量化訊號池</span></div>
        <div class="tbl-wrap"><table>
          <thead><tr><th class="tl">類別</th><th class="tl">股票</th><th class="tl">原因說明</th></tr></thead>
          <tbody>
            ${initial.disposition.map(x => `<tr>
              <td class="tl"><span class="pill ${x.cat.includes('處置') ? 'rose' : 'gold'}" style="padding:2px 7px;font-size:10px">${esc(x.cat)}</span></td>
              <td class="tl"><button class="stock-link" data-open-inst="${x.code}">${esc(x.name)} <small>${x.code}</small></button></td>
              <td class="tl card-sub" style="white-space:normal">${esc(x.reason)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>
    </div>

    <!-- Full Market Screener -->
    <section class="card">
      <div class="card-head">
        <h3>🔎 全市場篩選器（Screener）</h3>
        <span class="card-sub" id="scr-count">共 ${initial.total} 檔</span>
      </div>
      <div class="grid g-5" style="gap:10px;margin-bottom:14px">
        <input id="scr-q" type="search" placeholder="代號或名稱（如 2330、台積）">
        <select id="scr-sec"><option value="">全部產業</option>${allSectors.map(s => `<option>${esc(s)}</option>`).join('')}</select>
        <select id="scr-size"><option value="">全部規模</option><option>ETF</option><option>大型股</option><option>中型股</option><option>小型股</option></select>
        <input id="scr-min" type="number" step="0.5" placeholder="最小漲跌 %">
        <input id="scr-max" type="number" step="0.5" placeholder="最大漲跌 %">
      </div>
      <div class="tbl-wrap" id="scr-table"></div>
    </section>
  `;

  const loadRows = async () => {
    const qs = new URLSearchParams({ market, sector, size, q, min_chg: minChg, max_chg: maxChg });
    const d = await ctx.getApi('/api/market/screener?' + qs.toString());
    root.querySelector('#scr-count').textContent = `符合 ${d.total} 檔（顯示前 ${d.rows.length} 檔，依成交值排序）`;
    root.querySelector('#scr-table').innerHTML = `<table>
      <thead><tr><th class="tl">代號／名稱</th><th class="tl">市場／規模</th><th class="tl">產業</th><th>股價</th><th>漲跌幅</th><th>成交量(張)</th><th>訊號</th><th class="tl">備註</th></tr></thead>
      <tbody>
        ${d.rows.map(r => `<tr>
          <td class="tl"><button class="stock-link" data-open-inst="${r.code}">${esc(r.name)} <small>${r.code}</small></button></td>
          <td class="tl card-sub">${r.market === 'TSE' ? '上市' : '上櫃'} · ${esc(r.size)}</td>
          <td class="tl card-sub">${esc(r.industry)}</td>
          <td class="mono"><b>${fmt(r.close)}</b></td>
          <td class="mono">${chgTag(r.changePct)}</td>
          <td class="mono">${fmtInt(r.volumeLots)}</td>
          <td>${r.signal ? `<span class="pill rose" style="padding:2px 7px;font-size:10px">${r.signal}級訊號</span>` : '—'}</td>
          <td class="tl card-sub">${esc(r.note || '—')}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;
    root.querySelectorAll('#scr-table [data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
  };
  loadRows();

  root.querySelectorAll('#mo-mk-tabs button').forEach(b => b.onclick = () => {
    market = b.dataset.mk;
    root.querySelectorAll('#mo-mk-tabs button').forEach(x => x.classList.toggle('on', x === b));
    loadRows();
  });
  root.querySelector('#mo-to-env').onclick = () => ctx.navigate('market');
  root.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
  ['#scr-q', '#scr-sec', '#scr-size', '#scr-min', '#scr-max'].forEach(sel => {
    root.querySelector(sel).oninput = () => {
      q = root.querySelector('#scr-q').value;
      sector = root.querySelector('#scr-sec').value;
      size = root.querySelector('#scr-size').value;
      minChg = root.querySelector('#scr-min').value;
      maxChg = root.querySelector('#scr-max').value;
      loadRows();
    };
  });
}

/* ===================== 3. 市場環境深度分析 (4 Tabs) ===================== */

export async function renderMarketEnv(root, ctx) {
  const data = await ctx.getApi('/api/market');
  const { environment: env, flows, breadth: brd } = data;
  let tab = 'summary';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">MARKET ENVIRONMENT · 五因子環境體檢</div>
        <h2>市場環境分析</h2>
        <p>從趨勢、廣度、動能、法人資金、國際波動五個維度量化大盤健康度，決定進攻積極度與新手分批速度。</p>
      </div>
    </div>
    <div class="subtabs" id="me-tabs">
      ${[['summary', '總覽與操作建議'], ['sectors', '類股板塊與法人'], ['funds', '60日資金與期貨'], ['sentiment', '情緒與廣度結構']].map(([k, l]) =>
        `<button class="${k === tab ? 'on' : ''}" data-mt="${k}">${l}</button>`
      ).join('')}
    </div>
    <div id="me-body"></div>
  `;

  const draw = () => {
    const body = root.querySelector('#me-body');
    if (tab === 'summary') {
      body.innerHTML = `
        <div class="grid g-12">
          <section class="card c-5">
            <div class="card-head"><h3>🌡️ 大盤環境綜合評分</h3><span class="pill rose">${env.label}</span></div>
            ${renderGaugeSvg(env.score, `${env.label}環境`, `資料日 ${env.date}`)}
            <div style="display:grid;gap:10px;margin-top:12px">
              ${env.factors.map(f => `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:3px">
                    <b>${esc(f.name)}</b><span class="mono"><b>${f.score}</b> / 100</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width:${f.score}%;background:${f.score >= 60 ? 'var(--up)' : f.score <= 40 ? 'var(--down)' : 'var(--gold)'}"></div></div>
                  <div class="card-sub" style="margin-top:2px">${esc(f.detail)}</div>
                </div>
              `).join('')}
            </div>
          </section>
          <section class="card c-7">
            <div class="card-head"><h3>🧭 各類別操作建議與掃描股票池</h3></div>
            <div style="display:grid;gap:10px;margin-bottom:16px">
              ${env.advice.map(a => `
                <div class="card soft" style="padding:12px 15px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                    <b>${esc(a.group)}</b>
                    <span class="pill teal">${esc(a.stance)}</span>
                  </div>
                  <div class="card-sub" style="margin-top:5px">${esc(a.note)}</div>
                </div>
              `).join('')}
            </div>
            <div class="kpi-strip">
              <div class="kpi"><label>追蹤標的總數</label><strong>${fmtInt(env.scanPool.total)} 檔</strong><small>上市＋金控＋ETF＋上櫃</small></div>
              <div class="kpi"><label>符合流動性門檻</label><strong>${fmtInt(env.scanPool.liquid)} 檔</strong><small>日成交值 ≥ 3,000 萬</small></div>
              <div class="kpi"><label>已排除處置／異常</label><strong>${env.scanPool.excludedDisposition} 檔</strong><small>不納入訊號池</small></div>
            </div>
          </section>
        </div>
      `;
    } else if (tab === 'sectors') {
      body.innerHTML = `
        <section class="card">
          <div class="card-head"><h3>🏭 各產業漲跌幅與法人淨買賣超（張）</h3><span class="card-sub">資料日期 ${flows.latestDate}</span></div>
          <div class="tbl-wrap"><table>
            <thead><tr><th class="tl">產業板塊</th><th>家數</th><th>平均漲跌幅</th><th>上漲 / 下跌</th><th>外資(張)</th><th>投信(張)</th><th>自營(張)</th><th>三大法人合計</th><th class="tl">領漲股</th></tr></thead>
            <tbody>
              ${flows.sectors.map(s => `<tr>
                <td class="tl"><b>${esc(s.sector)}</b></td>
                <td class="mono">${s.count}</td>
                <td class="mono">${chgTag(s.avgChg)}</td>
                <td class="mono"><span class="up">${s.up}</span> / <span class="down">${s.down}</span></td>
                <td class="mono ${chgCls(s.foreign5d)}">${fmtInt(s.foreign5d)}</td>
                <td class="mono ${chgCls(s.trust5d)}">${fmtInt(s.trust5d)}</td>
                <td class="mono ${chgCls(s.dealer5d)}">${fmtInt(s.dealer5d)}</td>
                <td class="mono ${chgCls(s.total5d)}"><b>${fmtInt(s.total5d)}</b></td>
                <td class="tl"><button class="stock-link" data-open-inst="${s.leaderCode}">${esc(s.leader)}</button></td>
              </tr>`).join('')}
            </tbody>
          </table></div>
        </section>
      `;
      body.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
    } else if (tab === 'funds') {
      body.innerHTML = `
        <div class="grid g-12">
          <section class="card c-12">
            <div class="card-head">
              <h3>💵 近 60 日外資現貨買賣超走勢（億元）</h3>
              <span class="card-sub">近 5 日合計：外資 <b class="${chgCls(flows.sum5.foreign)}">${flows.sum5.foreign >= 0 ? '+' : ''}${flows.sum5.foreign} 億</b> · 投信 <b class="${chgCls(flows.sum5.trust)}">${flows.sum5.trust >= 0 ? '+' : ''}${flows.sum5.trust} 億</b> · 合計 <b class="${chgCls(flows.sum5.total)}">${flows.sum5.total >= 0 ? '+' : ''}${flows.sum5.total} 億</b></span>
            </div>
            <div id="me-flow-bar"></div>
          </section>
          <section class="card c-6">
            <div class="card-head"><h3>📊 上市每日成交金額走勢（億元）</h3><span class="card-sub">5 日均量 ${fmtInt(flows.avg5Turnover)} 億</span></div>
            <div id="me-tv-chart"></div>
          </section>
          <section class="card c-6">
            <div class="card-head"><h3>💳 上市融資餘額走勢（億元）</h3><span class="card-sub">最新 ${fmt(flows.latest.margin, 1)} 億 (${flows.marginChgPct >= 0 ? '+' : ''}${flows.marginChgPct}%)</span></div>
            <div id="me-margin-chart"></div>
          </section>
        </div>
      `;
      renderBarChart(body.querySelector('#me-flow-bar'), flows.days.map(d => ({ label: d.date.slice(5), value: d.foreign })), { height: 190, unit: '億' });
      renderLineChart(body.querySelector('#me-tv-chart'), [{ color: '#488579', fill: true, values: flows.days.slice(-35).map(d => ({ date: d.date.slice(5), value: d.turnover })) }], { height: 190 });
      renderLineChart(body.querySelector('#me-margin-chart'), [{ color: '#c9788d', values: flows.days.slice(-35).map(d => ({ date: d.date.slice(5), value: d.margin })) }], { height: 190 });
    } else {
      body.innerHTML = `
        <div class="grid g-2">
          <section class="card">
            <div class="card-head"><h3>🧠 市場情緒結構拆解</h3></div>
            ${renderGaugeSvg(env.sentiment, env.sentimentLabel, '0 恐慌 ～ 100 樂觀')}
            <div class="insight" style="margin-top:12px">
              情緒指標綜合大盤 5 因子、上市櫃漲跌家數比與美國 VIX 波動率。當情緒超過 <b>75（過熱）</b>時，新手配置問卷會自動建議拉長分批週期、縮小首批比重；低於 <b>35（恐慌）</b>時，則保留逢低分批承接彈性。
            </div>
          </section>
          <section class="card">
            <div class="card-head"><h3>📏 市場廣度與結構</h3></div>
            <div class="kpi-strip">
              <div class="kpi"><label>上市上漲比例</label><strong class="up">${brd.tse.upPct}%</strong><small>漲 ${brd.tse.up} / 跌 ${brd.tse.down}</small></div>
              <div class="kpi"><label>上櫃上漲比例</label><strong class="up">${brd.otc.upPct}%</strong><small>漲 ${brd.otc.up} / 跌 ${brd.otc.down}</small></div>
              <div class="kpi"><label>合計漲停家數</label><strong class="up">${brd.tse.limitUp + brd.otc.limitUp} 檔</strong><small>上市 ${brd.tse.limitUp} / 上櫃 ${brd.otc.limitUp}</small></div>
              <div class="kpi"><label>合計跌停家數</label><strong class="down">${brd.tse.limitDown + brd.otc.limitDown} 檔</strong><small>上市 ${brd.tse.limitDown} / 上櫃 ${brd.otc.limitDown}</small></div>
            </div>
            <div class="warn-box" style="margin-top:14px">📌 <b>期貨籌碼警示：</b>${esc(flows.taifex.note)}</div>
          </section>
        </div>
      `;
    }
  };

  draw();
  root.querySelectorAll('#me-tabs button').forEach(b => b.onclick = () => {
    tab = b.dataset.mt;
    root.querySelectorAll('#me-tabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
}

/* ===================== 4. 排行榜與產業熱度 (Rankings) ===================== */

export async function renderRankings(root, ctx) {
  let activeTab = 'gain', market = 'ALL', sector = ctx.state.rankSector || '';
  let histBucket = ctx.state.rankBucket || '';
  let histMarkets = new Set(['TSE', 'OTC']);
  ctx.state.rankSector = '';
  ctx.state.rankBucket = '';

  const TABS = [
    ['gain', '漲幅榜'], ['loss', '跌幅榜'], ['value', '成交金額'], ['volume', '成交量'],
    ['foreign_buy', '外資買超'], ['foreign_sell', '外資賣超'], ['trust_buy', '投信買超'],
  ];

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">LIVE DISTRIBUTION & RANKINGS</div>
        <h2>快照市況分布、排行榜與產業熱度</h2>
        <p>結合「11 區間可點擊漲跌直方圖」與「模擬走勢縮圖排行」，搭配完整法人買賣超榜與產業熱度篩選。</p>
      </div>
      <div class="chip-group">
        <button class="btn sm" data-nav="treemap">🗺️ 產業熱力圖 →</button>
        <button class="btn sm" data-nav="industries">🫧 產業輪動泡泡 →</button>
      </div>
    </div>

    <!-- 11 區間漲跌直方圖 + 附 Sparkline 與漲跌停色塊之即時排行 -->
    <section class="card" style="margin-bottom:16px">
      <div class="card-head">
        <div>
          <h3>📊 快照漲跌區間分布直方圖（點擊柱狀即時篩選）</h3>
          <div class="card-sub" id="rk-hist-sub">涵蓋上市與上櫃市場；點選任一區間立即過濾下方漲跌排行</div>
        </div>
        <div class="chip-group" id="rk-hist-mk">
          <button class="chip-btn on" data-hmk="TSE">✓ 上市</button>
          <button class="chip-btn on" data-hmk="OTC">✓ 上櫃</button>
        </div>
      </div>
      <div id="rk-hist-chart"></div>
      <div class="tbl-wrap" style="margin-top:12px;max-height:360px;overflow-y:auto" id="rk-hist-tbl"></div>
    </section>

    <section class="card" style="margin-bottom:16px">
      <div class="card-head">
        <h3>🔥 產業熱度圖</h3>
        <button class="btn sm ghost" id="rk-clear-sec" hidden>清除產業篩選 ✕</button>
      </div>
      <div id="rk-heat" class="heat-grid"></div>
    </section>

    <section class="card">
      <div class="card-head">
        <div class="tabs" id="rk-tabs">
          ${TABS.map(([k, l]) => `<button class="${k === activeTab ? 'on' : ''}" data-rkt="${k}">${l}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <div class="tabs" id="rk-mk">
            <button class="on" data-mk="ALL">全部</button><button data-mk="TSE">上市</button><button data-mk="OTC">上櫃</button>
          </div>
          <select id="rk-sec-sel" style="width:auto;min-width:140px"><option value="">所有類股</option></select>
        </div>
      </div>
      <div class="tbl-wrap" id="rk-tbl">載入中…</div>
    </section>
  `;

  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));

  const loadHist = async () => {
    const mkStr = [...histMarkets].join(',') || 'TSE,OTC';
    const hd = await ctx.getApi(`/api/fugle/histogram?markets=${encodeURIComponent(mkStr)}&bucket=${encodeURIComponent(histBucket)}`);
    root.querySelector('#rk-hist-sub').textContent = `資料基準 ${hd.date} · 總計 ${hd.total} 檔（上漲 ${hd.upCount} / 平盤 ${hd.flatCount} / 下跌 ${hd.downCount}）${histBucket ? ` · 目前篩選區間：${(hd.buckets.find(b => b.key === histBucket) || {}).label}` : ''}`;
    renderHistogram11(root.querySelector('#rk-hist-chart'), hd, bkey => {
      histBucket = bkey;
      loadHist();
    });

    root.querySelector('#rk-hist-tbl').innerHTML = `
      <table>
        <thead><tr><th class="tl">股名／代號</th><th class="tl">產業</th><th>股價</th><th>漲跌(幅)</th><th>成交量</th><th>成交金額</th><th>走勢縮圖</th><th>追蹤</th></tr></thead>
        <tbody>
          ${hd.rows.slice(0, 25).map(r => {
            const pxBadge = r.isLimitUp
              ? `<span style="background:var(--up);color:#fff;padding:2px 7px;border-radius:6px;font-weight:800">${fmt(r.close)}</span>`
              : r.isLimitDown
                ? `<span style="background:var(--down);color:#fff;padding:2px 7px;border-radius:6px;font-weight:800">${fmt(r.close)}</span>`
                : `<b class="${chgCls(r.changePct)}">${fmt(r.close)}</b>`;
            return `
              <tr>
                <td class="tl"><button class="stock-link" data-open-inst="${r.code}">${esc(r.name)} <small>${r.code} ${esc(r.market)}</small></button></td>
                <td class="tl card-sub">${esc(r.industry)}</td>
                <td class="mono">${pxBadge}</td>
                <td class="mono ${chgCls(r.changePct)}" style="font-weight:700">${r.change >= 0 ? '+' : ''}${fmt(r.change)} (${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}%)</td>
                <td class="mono">${fmtInt(r.volumeLots)} 張</td>
                <td class="mono">${fmt((r.turnover || 0) / 1e8, 2)} 億</td>
                <td>${sparkSvg(r.spark, r.changePct >= 0 ? 'var(--up)' : 'var(--down)', 82, 24)}</td>
                <td><button class="btn sm ghost" data-hstar="${r.code}">${ctx.isWatched(r.code) ? '★' : '☆'}</button></td>
              </tr>`;
          }).join('') || '<tr><td colspan="8" style="text-align:center;padding:20px" class="card-sub">此漲跌區間目前無標的</td></tr>'}
        </tbody>
      </table>`;
    root.querySelectorAll('#rk-hist-tbl [data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
    root.querySelectorAll('#rk-hist-tbl [data-hstar]').forEach(b => b.onclick = () => {
      ctx.toggleWatch(b.dataset.hstar);
      b.textContent = ctx.isWatched(b.dataset.hstar) ? '★' : '☆';
    });
  };

  root.querySelectorAll('#rk-hist-mk button').forEach(b => b.onclick = () => {
    const m = b.dataset.hmk;
    if (histMarkets.has(m) && histMarkets.size > 1) histMarkets.delete(m);
    else histMarkets.add(m);
    root.querySelectorAll('#rk-hist-mk button').forEach(x => {
      const on = histMarkets.has(x.dataset.hmk);
      x.classList.toggle('on', on);
      x.textContent = (on ? '✓ ' : '') + (x.dataset.hmk === 'TSE' ? '上市' : '上櫃');
    });
    loadHist();
  });
  loadHist();

  const load = async () => {
    const d = await ctx.getApi(`/api/rankings?market=${market}&sector=${encodeURIComponent(sector)}`);
    const sel = root.querySelector('#rk-sec-sel');
    if (sel.options.length <= 1) {
      d.allSectors.forEach(s => { const o = document.createElement('option'); o.value = s; o.textContent = s; sel.appendChild(o); });
    }
    sel.value = sector;
    root.querySelector('#rk-clear-sec').hidden = !sector;

    root.querySelector('#rk-heat').innerHTML = d.sectors.slice(0, 14).map(s => `
      <button class="heat-cell" data-hsec="${esc(s.sector)}" style="background:${s.avgChg > 0 ? 'var(--up-bg)' : s.avgChg < 0 ? 'var(--down-bg)' : 'var(--soft)'};${sector === s.sector ? 'outline:2px solid var(--rose)' : ''}">
        <strong>${esc(s.sector)}</strong>
        <b class="${chgCls(s.avgChg)}">${s.avgChg >= 0 ? '+' : ''}${s.avgChg.toFixed(2)}%</b>
        <small>領漲 ${esc(s.leader)}</small>
      </button>
    `).join('');
    root.querySelectorAll('[data-hsec]').forEach(b => b.onclick = () => {
      sector = sector === b.dataset.hsec ? '' : b.dataset.hsec;
      load();
    });

    const rows = d.tabs[activeTab] || [];
    root.querySelector('#rk-tbl').innerHTML = `<table>
      <thead><tr><th>#</th><th class="tl">股票</th><th class="tl">產業</th><th>收盤</th><th>漲跌幅</th><th>成交額(億)</th><th>外資(張)</th><th>投信(張)</th><th>操作</th></tr></thead>
      <tbody>
        ${rows.map((r, idx) => `<tr>
          <td class="mono">${idx + 1}</td>
          <td class="tl"><button class="stock-link" data-open-inst="${r.code}">${esc(r.name)} <small>${r.code}</small></button></td>
          <td class="tl card-sub">${esc(r.industry)}</td>
          <td class="mono"><b>${fmt(r.close)}</b></td>
          <td class="mono">${chgTag(r.changePct)}</td>
          <td class="mono">${fmt((r.turnover || 0) / 1e8, 2)}</td>
          <td class="mono ${chgCls(r.foreignLots)}">${fmtInt(r.foreignLots)} ${Math.abs(r.foreignStreak) >= 3 ? `<small>(${r.foreignStreak > 0 ? '連買' : '連賣'}${Math.abs(r.foreignStreak)})</small>` : ''}</td>
          <td class="mono ${chgCls(r.trustLots)}">${fmtInt(r.trustLots)}</td>
          <td><button class="btn sm ghost" data-star="${r.code}">${ctx.isWatched(r.code) ? '★' : '☆'}</button></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
    root.querySelectorAll('#rk-tbl [data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
    root.querySelectorAll('#rk-tbl [data-star]').forEach(b => b.onclick = () => { ctx.toggleWatch(b.dataset.star); b.textContent = ctx.isWatched(b.dataset.star) ? '★' : '☆'; });
  };
  load();

  root.querySelectorAll('#rk-tabs button').forEach(b => b.onclick = () => {
    activeTab = b.dataset.rkt;
    root.querySelectorAll('#rk-tabs button').forEach(x => x.classList.toggle('on', x === b));
    load();
  });
  root.querySelectorAll('#rk-mk button').forEach(b => b.onclick = () => {
    market = b.dataset.mk;
    root.querySelectorAll('#rk-mk button').forEach(x => x.classList.toggle('on', x === b));
    load();
  });
  root.querySelector('#rk-sec-sel').onchange = e => { sector = e.target.value; load(); };
  root.querySelector('#rk-clear-sec').onclick = () => { sector = ''; load(); };
}

/* ===================== 5. 財經日曆 (Calendar) ===================== */

export async function renderCalendar(root, ctx) {
  const d = await ctx.getApi('/api/calendar');
  let cat = 'all';
  const cats = [['all', '全部事件'], ['mine', '與我相關(自選)'], ['macro', '總經數據'], ['cb', '央行會議'], ['ex', '除權息／法說'], ['rev', '月營收截止']];

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">ECONOMIC & MARKET CALENDAR</div>
        <h2>財經日曆</h2>
        <p>所有時間皆已換算為台北時間（Asia/Taipei）。重大總經與法說會前後波動常放大，適合搭配分批入場節奏參考。</p>
      </div>
      <div class="tabs" id="cal-tabs">
        ${cats.map(([k, l]) => `<button class="${k === cat ? 'on' : ''}" data-cc="${k}">${l}</button>`).join('')}
      </div>
    </div>
    <div id="cal-list" class="grid" style="gap:10px"></div>
  `;

  const draw = () => {
    const wl = new Set(ctx.getWatchlist());
    const list = d.events.filter(ev => {
      if (cat === 'all') return true;
      if (cat === 'mine') return ev.code && wl.has(ev.code);
      return ev.cat === cat;
    });
    const host = root.querySelector('#cal-list');
    if (!list.length) {
      host.innerHTML = `<div class="card" style="text-align:center;padding:34px;color:var(--muted)">此分類暫無事件（若選「與我相關」，請先將標的加入自選股）。</div>`;
      return;
    }
    host.innerHTML = list.map(ev => `
      <div class="card" style="padding:14px 18px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:14px">
          <div style="min-width:96px;text-align:center;padding:8px 10px;border-radius:10px;background:var(--soft)">
            <b style="font-size:13px">${ev.date.slice(5)}</b>
            <div class="card-sub">${ev.time}</div>
          </div>
          <div>
            <div style="display:flex;gap:6px;align-items:center;margin-bottom:4px">
              <span class="pill ${ev.importance === '高' ? 'rose' : 'teal'}" style="padding:2px 8px;font-size:10px">${ev.region} · 重要度 ${ev.importance}</span>
              <span class="card-sub">${esc(ev.source)}</span>
            </div>
            <b style="font-size:14.5px">${esc(ev.title)}</b>
          </div>
        </div>
        <div style="display:flex;gap:16px;align-items:center;font-size:12.5px">
          <div><span class="card-sub">市場預估</span><br><b>${esc(ev.estimate || '—')}</b></div>
          <div><span class="card-sub">前值</span><br><b>${esc(ev.prev || '—')}</b></div>
          ${ev.code ? `<button class="btn sm" data-open-inst="${ev.code}">研究 ${ev.code} →</button>` : ''}
        </div>
      </div>
    `).join('');
    host.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
  };
  draw();
  root.querySelectorAll('#cal-tabs button').forEach(b => b.onclick = () => {
    cat = b.dataset.cc;
    root.querySelectorAll('#cal-tabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
}
