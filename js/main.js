/**
 * 等等鴨 V4｜主控台與全站路由
 * 統一管理：38 個頁面、Ctrl+K 全站搜尋、到價提醒、通知中心、自選股、研究筆記、
 * 偏好設定（主題/紅綠配色/密度/K線）、教學模式、等等鴨研究助理。
 */
import {request} from './engine.js';
import { sparkSvg } from './charts.js';
import { renderWizardView } from './wizard.js?v=38b';
import { renderOverview, renderMarketOverview, renderMarketEnv, renderRankings, renderCalendar } from './views-market.js';
import { renderInstrument, renderRadar, renderWatchlist, renderReport, renderNews, renderEvents } from './views-research.js?v=38b';
import { renderSignals, renderPositions, renderPerf, renderBacktest, renderLearning } from './views-trading.js';
import { renderPaperDesk, renderDuckLab, renderJournal } from './views-ducklab.js';
import { renderFreshness, renderMethod, renderSettings } from './views-system.js';
import {
  renderTreemapView,
  renderIndustryBubbleView,
  renderStrategiesView,
  renderEtfHubView,
  renderComparePKView,
  renderPlannerView,
} from './views-fugle.js?v=38b';
import {
  renderAiChatView,
  renderAiScreenerView,
  renderMasterStrategiesView,
  renderSkillHubView,
} from './views-iwencai.js';

import {renderStudio} from './studio.js';
const ROUTES = {
  start: {title:'AI 智能選股與量化平台',sub:'選擇研究任務',fn:renderStudio},
  finder: {title:'條件選股',sub:'上市一般業固定快照',fn:renderStudio},
  first: {title:'新手第一筆',sub:'合成交易練習',fn:renderStudio},
  audit: {title:'量化驗證',sub:'0050 工具紀錄',fn:renderStudio},
  income: {title:'退休現金流',sub:'生活費與期初備用金',fn:renderStudio},
  aichat:         { title: '選股研究對話台', sub: '本機條件解析・大勢研判・個股診斷・多卡片分析', fn: renderAiChatView },
  aiscreen:       { title: 'AI 一句話選股', sub: '繁中自然語言多條件解析・今天炒什麼・老股民熱問・未來大事', fn: renderAiScreenerView },
  masters:        { title: '大師與精選策略', sub: '8 大投資大師台股策略・選股條件・加權對照回測曲線', fn: renderMasterStrategiesView },
  skillhub:       { title: 'SkillHub & AI 看板', sub: '一鍵投資研究技能市集・自訂 AI 看板・我的收藏夾', fn: renderSkillHubView },
  wizard:         { title: '新手投資配置問卷', sub: '7 題情境診斷 → 股債比・選股・倉位・批次入場', fn: renderWizardView },
  planner:        { title: '複利退休 × 配息月曆', sub: '三情境長期複利試算・通膨折現・12 個月領息拼圖', fn: renderPlannerView },
  overview:       { title: '盤前總覽', sub: '大盤走勢・熱門焦點・權值貢獻・全球跨資產', fn: renderOverview },
  treemap:        { title: '產業熱力圖', sub: 'Squarified Treemap・市值／成交額 × 7 大時間週期', fn: renderTreemapView },
  industries:     { title: '主題產業輪動泡泡', sub: '60 日報酬 × 成交額動態播放・12 大主流主題', fn: renderIndustryBubbleView },
  strategies:     { title: '策略選股卡片牆', sub: '技術三多風向球・基本面高息成長・籌碼 OD 型態', fn: renderStrategiesView },
  etf:            { title: 'ETF 與折溢價專區', sub: '30 檔股債與主動式 ETF（含 00981A）・管理費與折溢價', fn: renderEtfHubView },
  compare:        { title: 'VS 多檔並排 PK', sub: '2–5 檔歸一化報酬疊圖・回撤・Beta・自動標記冠軍', fn: renderComparePKView },
  signals:        { title: '今日量化訊號', sub: '12 因子技術籌碼評分・ATR 停損與倉位試算', fn: renderSignals },
  positions:      { title: '持倉追蹤與風控', sub: 'R 倍數追蹤・6% 組合風險上限・產業集中度', fn: renderPositions },
  watchlist:      { title: '自選股與到價提醒', sub: '卡片／列表檢視・突破與回檔價位提醒', fn: renderWatchlist },
  paper:          { title: '等等鴨模擬交易室', sub: '先想 3 秒、鎖定跌 5% 上限再確認成交', fn: renderPaperDesk },
  marketoverview: { title: '市場總覽與篩選', sub: 'Regime 燈號・除權息・處置股・全市場 Screener', fn: renderMarketOverview },
  market:         { title: '市場環境分析', sub: '五因子環境評分・60 日法人資金・期貨籌碼', fn: renderMarketEnv },
  rank:           { title: '行情排行與直方圖', sub: '11 區間可點擊分布直方圖・漲跌停縮圖・法人買賣超', fn: renderRankings },
  instrument:     { title: '個股深度研究', sub: '互動 K 線・樂活五線譜・AI 五維雷達・河流圖／ETF 持股', fn: renderInstrument },
  radar:          { title: '基本面雷達', sub: '1,053+ 檔證交所財報・營收加速・技術雙過關', fn: renderRadar },
  calendar:       { title: '財經日曆', sub: '總經數據・央行會議・除權息・月營收截止日', fn: renderCalendar },
  report:         { title: '每日盤前／盤後報告', sub: '每日市場重點、產業輪動與檢查清單', fn: renderReport },
  news:           { title: '重大訊息公告', sub: '上市公司重訊與風險關鍵字自動警示', fn: renderNews },
  events:         { title: '站內通知中心', sub: '全球波動、到價提醒與掃描紀錄', fn: renderEvents },
  perf:           { title: '績效與停損解剖', sub: '勝率・夏普・資金曲線・停損歸因解剖', fn: renderPerf },
  backtest:       { title: '單檔與組合回測', sub: '台股真實成本・年化報酬・TW50 組合風控回測', fn: renderBacktest },
  learning:       { title: '影子追蹤與策略學習', sub: '通過 vs 擋下 vs 隨機對照・Factor IC 檢定', fn: renderLearning },
  ducklab:        { title: '研究工作台與前推驗證', sub: 'Shapley 8 情境・逐日回放・留出與多折前推', fn: renderDuckLab },
  journal:        { title: '我的研究筆記', sub: '保存配置藍圖、實驗快照與投資心得', fn: renderJournal },
  freshness:      { title: '資料狀態與快照核對', sub: '資料期間・缺值・收盤價比對', fn: renderFreshness },
  method:         { title: '方法論與使用說明', sub: '公開規則・風險聲明・新手指南與辭典', fn: renderMethod },
  settings:       { title: '個人設定', sub: '暖奶油／深夜主題・台股／美股配色・K 線預設', fn: renderSettings },
};

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));


let toastTimer = null;

const ctx = {

  state: { route: 'overview', activeCode: '2330', wizardStep: 0 },
  cache: {},

  loadLS(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : structuredClone(fallback); }
    catch { return structuredClone(fallback); }
  },
  saveLS(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  },

  toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  },

  async getApi(url, force = false) {
    if (!force && this.cache[url] && Date.now() - this.cache[url].ts < 60000) return this.cache[url].data;
    const data = await request(url);
    this.cache[url] = { ts: Date.now(), data };
    return data;
  },

  async postApi(url, body = {}) {
    return request(url,body);
  },

  /* Preferences */
  getPrefs() { return this.loadLS('wd4-prefs', { theme: 'light', color: 'tw', density: 'normal' }); },
  setPref(k, v) {
    const p = this.getPrefs();
    p[k] = v;
    this.saveLS('wd4-prefs', p);
    applyPrefs();
  },
  getKlinePrefs() {
    return this.loadLS('wd4-kline-prefs', { tf: 'd', range: '6M', log: false, ovs: ['ma5', 'ma20', 'ma60'], subs: ['vol', 'macd'] });
  },
  saveKlinePrefs(p) { this.saveLS('wd4-kline-prefs', p); },

  /* Watchlist */
  getWatchlist() { return this.loadLS('wd4-watchlist', ['2330', '0050', '00981A', '00679B']); },
  isWatched(code) { return this.getWatchlist().includes(String(code).toUpperCase()); },
  toggleWatch(code, forceVal) {
    const c = String(code).toUpperCase(), list = this.getWatchlist();
    if(!/^[0-9A-Z]{4,8}$/.test(c)) return this.toast('請輸入正確代號');
    const has = list.includes(c), want = forceVal === undefined ? !has : !!forceVal;
    const next = want ? (has ? list : [c, ...list]) : list.filter(x => x !== c);
    this.saveLS('wd4-watchlist', next);
    refreshBadges();
    refreshMiniWatchlist();
  },

  /* VS Compare PK list */
  getCompareList() { return this.loadLS('wd5-compare', ['0050', '006208', '00981A']); },
  setCompareList(list) {
    const clean = [...new Set((list || []).map(x => String(x).trim().toUpperCase()).filter(Boolean))].slice(0, 5);
    this.saveLS('wd5-compare', clean.length ? clean : ['0050', '006208', '00981A']);
  },
  addToCompare(code) {
    const c = String(code || '').trim().toUpperCase();
    if (!c) return;
    const cur = this.getCompareList().filter(x => x !== c);
    this.setCompareList([c, ...cur].slice(0, 5));
  },
  openCompare(codes = null) {
    if (Array.isArray(codes) && codes.length) this.setCompareList(codes);
    this.navigate('compare');
  },

  /* Recent searched codes */
  getRecent() { return this.loadLS('wd4-recent', ['2330', '0050', '2454', '00679B']); },
  pushRecent(code) {
    const c = String(code).toUpperCase();
    const next = [c, ...this.getRecent().filter(x => x !== c)].slice(0, 8);
    this.saveLS('wd4-recent', next);
  },

  /* Price Alerts */
  getAlerts() { return this.loadLS('wd4-alerts', []); },
  addPriceAlert({ code, above, below, note }) {
    const c = String(code).trim().toUpperCase();
    if (!c) return;
    const list = this.getAlerts();
    list.unshift({ id: crypto.randomUUID(), code: c, above: above ? Number(above) : null, below: below ? Number(below) : null, note: note || '', at: new Date().toISOString() });
    this.saveLS('wd4-alerts', list.slice(0, 60));
    refreshBadges();
  },
  removePriceAlert(id) {
    this.saveLS('wd4-alerts', this.getAlerts().filter(x => x.id !== id));
    refreshBadges();
  },
  openAlertModal(code = '', refPrice = null, onSaved = null) {
    $('al-code').value = code;
    $('al-above').value = refPrice ? (refPrice * 1.05).toFixed(2) : '';
    $('al-below').value = refPrice ? (refPrice * 0.95).toFixed(2) : '';
    $('al-note').value = '';
    renderAlertDialogList();
    $('dlg-alert')._onSaved = onSaved;
    $('dlg-alert').showModal();
  },

  /* Notifications */
  getNotifications() {
    const local = this.loadLS('wd4-notis', null);
    if (local) return local;
    return this.cache['/api/overview']?.data?.notifications || [];
  },
  markAllNotificationsRead() {
    const list = this.getNotifications().map(n => ({ ...n, read: true }));
    this.saveLS('wd4-notis', list);
    refreshBadges();
  },

  /* Research Journal */
  getJournal() { return this.loadLS('wd4-journal', []); },
  addJournalNote({ title, text, payload = null }) {
    const list = this.getJournal();
    list.push({ id: crypto.randomUUID(), at: new Date().toISOString(), title, text, payload });
    this.saveLS('wd4-journal', list.slice(-50));
    refreshBadges();
  },
  clearJournal() { this.saveLS('wd4-journal', []); refreshBadges(); },

  /* Navigation */
  async navigate(route, extra = null) {
    const r = Object.hasOwn(ROUTES,route) ? route : 'overview';
    this.onLeave?.(); this.onLeave=null;
    this.state.route = r;
    document.body.classList.remove('side-open');
    $('side-backdrop').hidden = true;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.route === r));
    $('page-title').textContent = ROUTES[r].title;
    $('page-sub').textContent = ROUTES[r].sub;
    const hashTarget = r === 'instrument' && extra ? `#instrument/${extra}` : r==='calendar'?'#earnings':r==='planner'&&extra==='div'?'#dividends':`#${r}`;
    if (location.hash !== hashTarget) history.replaceState(null, '', hashTarget);

    const region = $('view-root');
    const root = document.createElement('div');
    region.replaceChildren(root);
    root.innerHTML = '<div class="card" style="padding:48px;text-align:center;color:var(--muted)">🦆 正在準備資料…</div>';
    window.scrollTo({ top: 0, behavior: 'instant' });
    try {
      if (r === 'wizard' && !this.cache.wizardCatalog) {
        this.cache.wizardCatalog = await this.getApi('/api/wizard/catalog');
      }
      if (!root.isConnected) return;
      await ROUTES[r].fn(root, this, extra);
    } catch (err) {
      console.error(err);
      root.innerHTML = `<div class="warn-box">畫面載入發生錯誤：${esc(err.message)}</div>`;
    }
  },

  openInstrument(code) {
    if(!/^[0-9A-Z]{4,8}$/i.test(String(code).trim())) return this.toast('請輸入正確代號');
    this.state.activeCode = String(code).trim().toUpperCase();
    this.navigate('instrument', this.state.activeCode);
  },

  async syncLiveData() {
    this.toast('正在重新計算本次快照…');
    try {
      const r = await this.postApi('/api/refresh');
      this.cache = {};
      this.toast('已重算教學快照。');
      await bootstrapHeader();
      this.navigate(this.state.route, this.state.route === 'instrument' ? this.state.activeCode : location.hash==='#dividends'?'div':null);
    } catch {
      this.toast('重算失敗，請確認網路後重新整理。');
    }
  },
};

function applyPrefs() {
  const p = ctx.getPrefs();
  document.documentElement.dataset.theme = p.theme;
  document.documentElement.dataset.color = p.color;
  document.documentElement.dataset.density = p.density;
}

function refreshBadges() {
  const wlLen = ctx.getWatchlist().length;
  $('nav-wl-cnt').textContent = wlLen;
  const sideMiniCnt = $('side-wl-mini-cnt');
  if (sideMiniCnt) sideMiniCnt.textContent = wlLen;
  $('top-alert-cnt').textContent = ctx.getAlerts().length;
  const unread = ctx.getNotifications().filter(n => !n.read).length;
  $('top-noti-cnt').textContent = unread;
  $('nav-ev-cnt').textContent = unread;
  $('nav-jr-cnt').textContent = ctx.getJournal().length;
}

async function refreshMiniWatchlist() {
  const host = $('side-mini-wl');
  if (!host) return;
  const codes = ctx.getWatchlist();
  if (!codes.length) {
    host.innerHTML = '<div class="card-sub" style="padding:6px">尚未追蹤標的，點個股 ☆ 加入</div>';
    return;
  }
  try {
    const { items } = await ctx.getApi(`/api/watchlist/quotes?codes=${encodeURIComponent(codes.slice(0, 6).join(','))}`);
    host.innerHTML = (items || []).map(s => {
      const cls = s.changePct > 0 ? 'up' : s.changePct < 0 ? 'down' : 'flat';
      return `
        <button class="side-wl-row" data-mwl="${esc(s.code)}">
          <div style="min-width:0;text-align:left">
            <b style="display:block;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.name)}</b>
            <small class="card-sub">${esc(s.code)}</small>
          </div>
          <div style="text-align:right">
            <b class="mono ${cls}" style="display:block;font-size:12px">${Number(s.close).toFixed(s.close >= 100 ? 0 : 2)}</b>
            <small class="mono ${cls}" style="font-size:10.5px">${s.changePct >= 0 ? '+' : ''}${Number(s.changePct).toFixed(2)}%</small>
          </div>
        </button>`;
    }).join('');
    host.querySelectorAll('[data-mwl]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.mwl));
  } catch {
    host.innerHTML = '<div class="card-sub" style="padding:6px">暫無快照報價</div>';
  }
}

function renderAlertDialogList() {
  const list = ctx.getAlerts();
  $('al-list').innerHTML = list.length ? list.slice(0, 12).map(a => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);font-size:12.5px">
      <div><b>${esc(a.code)}</b> · ${a.above ? `<span class="up">漲破 ${a.above}</span> ` : ''}${a.below ? `<span class="down">跌破 ${a.below}</span>` : ''}<div class="card-sub">${esc(a.note)}</div><small class="card-sub" data-al-state>比對中…</small></div>
      <button class="btn sm ghost" data-rm-al="${a.id}">刪除</button>
    </div>
  `).join('') : '<div class="card-sub">尚未設定到價提醒。</div>';
  const nodes=[...$('al-list').querySelectorAll('[data-al-state]')];
  if(nodes.length)ctx.getApi('/api/watchlist/quotes?codes='+encodeURIComponent([...new Set(list.slice(0,12).map(r=>r.code))].join(','))).then(d=>nodes.forEach((node,i)=>{
    const a=list[i],v=d.items?.find(r=>r.code===a.code)?.close;
    node.textContent=v==null?'快照無報價':'快照 '+v+' 元 · '+(a.above&&v>=a.above?'達上限':a.below&&v<=a.below?'達下限':'尚未觸發');
  })).catch(()=>nodes.forEach(n=>n.textContent='暫時無法比對'));
  $('al-list').querySelectorAll('[data-rm-al]').forEach(b => b.onclick = () => { ctx.removePriceAlert(b.dataset.rmAl); renderAlertDialogList(); });
}

async function bootstrapHeader() {
  try {
    const ov = await ctx.getApi('/api/overview');
    if (!localStorage.getItem('wd4-notis')) ctx.saveLS('wd4-notis', ov.notifications || []);
    $('top-fresh-lbl').textContent = `${ov.date.slice(5)} 快照`;
    $('side-fresh-txt').textContent = `教學快照 · ${ov.date}`;
    $('nav-sig-cnt').textContent = ov.signalsTop.length + '+';

    // Render persistent topbar TAIEX + TPEx live ticker with mini sparklines
    const ticker = $('top-idx-ticker');
    if (ticker && ov.taiexLatest) {
      const tx = ov.taiexLatest;
      const otc = ov.otcMini || { close: 300.16, change: -3.46, changePct: -1.14, spark: [304, 302, 300.16] };
      const txSpark = (ov.taiex20 || []).map(b => b.c);
      const mkPill = (lbl, v, chgPct, pts, route) => {
        const cls = chgPct >= 0 ? 'up' : 'down';
        return `
          <button class="idx-pill" data-troute="${route}" title="點擊前往大盤分析">
            <div>
              <span class="idx-lbl">${lbl}</span>
              <b class="mono ${cls}">${Number(v).toLocaleString('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>
              <small class="mono ${cls}">${chgPct >= 0 ? '+' : ''}${Number(chgPct).toFixed(2)}%</small>
            </div>
            ${sparkSvg(pts, chgPct >= 0 ? 'var(--up)' : 'var(--down)', 46, 20)}
          </button>`;
      };
      ticker.innerHTML = mkPill('加權', tx.close, tx.changePct, txSpark, 'overview') + mkPill('櫃買', otc.close, otc.changePct, otc.spark, 'market');
      ticker.querySelectorAll('[data-troute]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.troute));
    }

    refreshBadges();
    refreshMiniWatchlist();
  } catch (e) {
    $('top-fresh-lbl').textContent = '請重試';
  }
}

/* ===================== Ctrl+K Global Search Palette ===================== */

function setupCommandPalette() {
  const dlg = $('dlg-search'), inp = $('cmd-input'), resBox = $('cmd-results');
  let timer = null, items = [], selIdx = 0;

  const renderRes = () => {
    resBox.innerHTML = items.map((it, idx) => `
      <button class="cmd-item ${idx === selIdx ? 'sel' : ''}" data-cidx="${idx}">
        <div><b>${esc(it.label)}</b> <span class="card-sub">${esc(it.sub)}</span></div>
        <span class="card-sub">${esc(it.right)}</span>
      </button>
    `).join('') || '<div class="card-sub" style="padding:18px;text-align:center">查無符合項目</div>';
    resBox.querySelectorAll('[data-cidx]').forEach(b => b.onclick = () => pick(Number(b.dataset.cidx)));
  };

  const pick = idx => {
    const it = items[idx];
    if (!it) return;
    dlg.close();
    if (it.type === 'route') ctx.navigate(it.route);
    else if (it.type === 'compare') ctx.openCompare(it.codes);
    else if (it.type === 'nlscreen') { ctx.state.pendingScreenQuery = it.query; ctx.navigate('aiscreen'); }
    else ctx.openInstrument(it.code);
  };

  const query = async q => {
    const needle = q.trim().toLowerCase();
    // Smart "A vs B" comparison detector (e.g. "0050 vs 00981A" or "2330 vs 2454")
    const vsParts = needle.split(/\s+vs\s+|\s*,\s*/i).map(s => s.trim().toUpperCase()).filter(s => /^[0-9A-Z]{4,6}$/.test(s));
    const specialHits = [];
    if (vsParts.length >= 2) {
      specialHits.push({
        type: 'compare',
        codes: vsParts.slice(0, 5),
        label: `⚔️ VS 並排比較：${vsParts.join(' vs ')}`,
        sub: '開啟歸一化報酬疊圖、波動回撤與全指標冠軍 PK',
        right: '立即 PK →',
      });
    }
    if (q.trim().length >= 3 && /[;；<>]|小於|大於|超過|低於|高於|選股|毛利|殖利率|連買/.test(q)) {
      specialHits.push({
        type: 'nlscreen',
        query: q.trim(),
        label: `🔎 AI 一句話選股：「${q.trim()}」`,
        sub: '自動解析語意條件並即時篩選全市場 1,096 檔標的',
        right: 'AI 選股 →',
      });
    }

    const pageHits = Object.entries(ROUTES)
      .filter(([k, r]) => !needle || r.title.toLowerCase().includes(needle) || r.sub.toLowerCase().includes(needle) || k.includes(needle))
      .slice(0, needle ? 5 : 6)
      .map(([k, r]) => ({ type: 'route', route: k, label: `📄 ${r.title}`, sub: r.sub, right: '功能頁 →' }));

    let stockHits = [];
    if (needle && !specialHits.length) {
      const d = await ctx.getApi(`/api/search?q=${encodeURIComponent(needle)}&limit=8`, true);
      stockHits = (d.items || []).map(s => ({
        type: 'stock', code: s.code,
        label: `${s.name} ${s.code}`,
        sub: `${s.market === 'TSE' ? '上市' : '上櫃'} · ${s.industry}`,
        right: s.close ? `${s.close} (${s.changePct >= 0 ? '+' : ''}${s.changePct}%)` : '研究 →',
      }));
    } else if (!needle) {
      stockHits = [
        { type: 'stock', code: '00981A', label: '🔥 主動統一台股增長 00981A', sub: '主動式熱門 ETF · 持股與五線譜', right: '個股研究 →' },
        { type: 'stock', code: '2330', label: '📈 台積電 2330', sub: '半導體權值龍頭 · PE 河流與五線譜', right: '個股研究 →' },
        { type: 'stock', code: '0050', label: '🧺 元大台灣50 0050', sub: '大盤市值核心 ETF', right: '個股研究 →' },
        { type: 'compare', codes: ['0050', '006208', '00981A'], label: '⚔️ PK：0050 vs 006208 vs 00981A', sub: '被動市值型 vs 主動式成長並排對決', right: 'PK 比較 →' },
      ];
    }
    items = [...specialHits, ...stockHits, ...pageHits];
    selIdx = 0;
    renderRes();
  };

  const openSearch = () => { dlg.showModal(); inp.value = ''; inp.focus(); query(''); };
  $('btn-open-search').onclick = openSearch;
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  });
  inp.oninput = () => { clearTimeout(timer); timer = setTimeout(() => query(inp.value), 120); };
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); selIdx = Math.min(items.length - 1, selIdx + 1); renderRes(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); selIdx = Math.max(0, selIdx - 1); renderRes(); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(selIdx); }
  };
}

/* ===================== Wait-Duck AI Assistant (Local rules) ===================== */

function setupAgentPanel() {
  const panel = $('agent-panel'), msgs = $('agent-msgs'), inp = $('agent-in');
  $('btn-agent-toggle').onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) inp.focus(); };
  $('btn-agent-close').onclick = () => { panel.hidden = true; };

  const append = (role, text) => {
    const d = document.createElement('div');
    d.className = 'agent-msg ' + (role === 'user' ? 'user' : '');
    d.textContent = text;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
  };

  const reply = async q => {
    append('user', q);
    // Check if user asks about a specific stock code (4-6 chars like 2330, 0050, 00679B)
    const m = q.toUpperCase().match(/\b(00\d{2,4}[A-Z]?|\d{4})\b/);
    if (m) {
      const res = await ctx.getApi(`/api/instrument/${m[1]}`);
      if (res.ok) {
        const extra = [];
        if (res.lohas?.valid) extra.push(`【樂活五線譜】目前位階「${res.lohas.zone}」，趨勢中線 TL ${res.lohas.latest.tl} 元，距 +2SD 上軌 ${res.lohas.distUpperPct}%。`);
        if (res.aiRadar?.summary) extra.push(`【AI 五維雷達】${res.aiRadar.summary}`);
        if (res.etfHoldings?.items?.length) extra.push(`【ETF 前三大持股】${res.etfHoldings.items.slice(0, 3).map(h => `${h.name}(${h.weight}%)`).join('、')}，折溢價 ${res.etfHoldings.premDiscPct}%。`);
        append('assistant', [...res.aiBrief, ...extra].join('\n\n') + `\n\n👉 按 Ctrl+K 輸入 ${m[1]} 即可開啟完整 K 線、五線譜與 AI 雷達卡片。`);
        return;
      }
    }
    if (q.includes('股債') || q.includes('新手') || q.includes('配置')) {
      append('assistant', '🦆 先列出近期會用到的錢，再用「新手投資配置問卷」試算。拖動股票比例，看看同樣的跌幅會差多少元。');
      return;
    }
    if (q.includes('大盤') || q.includes('環境') || q.includes('分批')) {
      const ov = await ctx.getApi('/api/overview');
      const e = ov.environment;
      append('assistant', `🦆 目前大盤環境評分 ${e.score} 分（${e.label}），市場情緒 ${e.sentiment}（${e.sentimentLabel}），外資期貨淨未平倉 ${ov.flows.taifex.foreignNetOI.toLocaleString()} 口。\n\n這是合成市場情境，可到「大盤環境」查看分數拆解。`);
      return;
    }
    append('assistant','可以輸入「分析 2330」、「大盤環境」或「股債配置」。多條件查詢請用左側的 AI 一句話選股。');
  };

  $('agent-form').onsubmit = e => {
    e.preventDefault();
    const q = inp.value.trim();
    if (!q) return;
    inp.value = '';
    reply(q);
  };
  document.querySelectorAll('[data-aq]').forEach(b => b.onclick = () => reply(b.dataset.aq));
}

/* ===================== Wire Global Controls & Start ===================== */

applyPrefs();
setupCommandPalette();
setupAgentPanel();

document.querySelectorAll('.nav-btn').forEach(b => b.onclick = () => ctx.navigate(b.dataset.route));
document.querySelectorAll('[data-qroute]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.qroute));
$('btn-collapse').onclick = () => document.body.classList.toggle('side-collapsed');
$('btn-mobile-menu').onclick = () => { document.body.classList.toggle('side-open'); $('side-backdrop').hidden = !document.body.classList.contains('side-open'); };
$('side-backdrop').onclick = () => { document.body.classList.remove('side-open'); $('side-backdrop').hidden = true; };
$('btn-fresh-pill').onclick = $('btn-side-fresh').onclick = () => ctx.navigate('freshness');
$('btn-sync-live').onclick = () => ctx.syncLiveData();
$('btn-alerts-open').onclick = () => ctx.openAlertModal();
$('btn-noti-open').onclick = () => ctx.navigate('events');
$('btn-bridge-open').onclick = () => $('dlg-bridge').showModal();
$('btn-quick-theme').onclick = () => ctx.setPref('theme', ctx.getPrefs().theme === 'dark' ? 'light' : 'dark');

$('alert-form').onsubmit = e => {
  e.preventDefault();
  const code = $('al-code').value.trim().toUpperCase();
  const above = $('al-above').value ? Number($('al-above').value) : null;
  const below = $('al-below').value ? Number($('al-below').value) : null;
  if(!/^[0-9A-Z]{4,8}$/.test(code)||above<0||below<0||(above&&below&&above<=below)) return ctx.toast('請檢查代號、上下限與價格。');
  if (!above && !below) return ctx.toast('請至少填寫上漲或下跌其中一個提醒價！');
  ctx.addPriceAlert({ code, above, below, note: $('al-note').value.trim() });
  renderAlertDialogList();
  ctx.toast(`已儲存 ${code} 到價提醒！`);
  $('dlg-alert')._onSaved?.();
};

$('demo-help').onclick=$('btn-bridge-open').onclick;
$('data-more').onclick=()=>ctx.navigate('freshness');
function routeFromHash() {
  const h = location.hash.replace(/^#/, '');
  if (!h) return ctx.navigate('start');
  if(h==='plan')return ctx.navigate('wizard');
  if(h==='dividends'||h==='calendar')return ctx.navigate('planner','div');
  if(h==='earnings')return ctx.navigate('calendar');
  if (h.startsWith('instrument/')) return ctx.openInstrument(h.split('/')[1]);
  return ctx.navigate(h);
}
window.addEventListener('hashchange', routeFromHash);

routeFromHash();
bootstrapHeader();
