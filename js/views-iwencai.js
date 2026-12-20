/**
 * 等等鴨 V6｜AI 智能投顧、自然語言選股、大師策略庫與個人化工作台
 * 1. AI 投顧對話台 (#aichat) — 新對話、熱門討論、熱門問句、6大快捷指令、快速推理/深度思考
 * 2. AI 一句話自然語言選股 (#aiscreen) — 語意條件解析、今天炒什麼、老股民熱問、未來大事、特色榜單
 * 3. 精選與 8 大投資大師策略庫 (#masters) — 策略回測 vs 加權指數彈窗、策略條件與持倉明細
 * 4. SkillHub 投資技能中心・個人化 AI 看板・我的收藏 (#skillhub)
 */
import { renderLineChart } from './charts.js';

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

function renderMdLite(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code style="background:var(--soft-2);padding:1px 5px;border-radius:5px;font-size:12px">$1</code>')
    .replace(/\n/g, '<br>');
}

function getFavs(ctx) {
  return ctx.loadLS('wd6-favs', { queries: ['PE小於15; 殖利率大於5%', 'AI; 外資淨流入'], strategies: ['buffett', 'inst_sync'], chats: [] });
}
function saveFavs(ctx, f) { ctx.saveLS('wd6-favs', f); }

/* ===================== 1. AI 投顧對話台 (#aichat) ===================== */

export async function renderAiChatView(root, ctx) {
  const home = await ctx.getApi('/api/iwencai/home');
  let promptPage = 0;
  let mode = 'fast';
  let activeIntent = '';
  let messages = ctx.loadLS('wd6-chat-msgs', []);

  const intents = [
    ['macro', '📈 大勢研判', '今日大勢研判與外資期貨避險分析'],
    ['predict', '🧭 走勢預測', '2330 台積電走勢與目標價預測'],
    ['buysell', '🎯 買賣點研判', '2454 聯發科現在的買賣點與停損價位'],
    ['diagnose', '🩺 股票診斷', '深度診斷 00981A 主動統一台股增長'],
    ['industry', '🏭 行業分析', '今日熱門板塊解讀與資金輪動分析'],
    ['screen', '🔎 選股票', '選股票：PE小於15; 殖利率大於5%; 營收年增超過10%'],
  ];

  root.innerHTML = `
    <div class="aichat-shell">
      <div class="row-between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <div class="chip-group">
          <button class="btn primary sm" id="ac-new">＋ 開啟新對話</button>
          <button class="btn sm" data-nav="aiscreen">🔎 AI 一句話選股</button>
          <button class="btn sm" data-nav="masters">🎓 大師策略庫</button>
          <button class="btn sm" data-nav="skillhub">🧰 SkillHub & 收藏</button>
        </div>
        <span class="pill teal">收錄 1,096 檔快照與教學標的</span>
      </div>

      <div id="ac-stage" class="aichat-stage"></div>

      <!-- 底部快捷指令列 + 對話輸入框 -->
      <section class="card aichat-composer">
        <div class="chip-group" style="margin-bottom:10px">
          ${intents.map(([k, lbl, sample]) => `<button class="chip-btn" data-intent="${k}" data-sample="${esc(sample)}">${lbl}</button>`).join('')}
        </div>
        <form id="ac-form" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <input type="text" id="ac-input" placeholder="發送投資問題、個股診斷（如 2330 / 00981A）或自然語言選股（如 PE小於15; 殖利率大於5%）…" style="flex:1;min-width:220px">
          <div class="tabs" id="ac-mode-tabs">
            <button type="button" class="on" data-m="fast">⚡ 快速整理</button>
            <button type="button" data-m="deep">🧠 展開分析</button>
          </div>
          <button type="submit" class="btn primary">送出提問 ↑</button>
        </form>
        <div class="card-sub" style="margin-top:6px;text-align:center">內容由等等鴨量化規則引擎依據公開快照生成，僅供研究學習參考，不構成投資建議。</div>
      </section>
    </div>
  `;

  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));

  const renderCardHtml = c => {
    if (c.type === 'market') {
      return `
        <div class="kpi-strip" style="margin-top:10px">
          <div class="kpi"><label>加權指數</label><strong class="${chgCls(c.changePct)}">${fmt(c.close)}</strong><small>${c.changePct >= 0 ? '+' : ''}${c.changePct}% · 成交 ${fmtInt(c.turnover)} 億</small></div>
          <div class="kpi hl"><label>環境綜合評分</label><strong>${c.envScore} 分 · ${esc(c.envLabel)}</strong><small>市場情緒 ${c.sentiment}（${esc(c.sentimentLabel)}）</small></div>
          <div class="kpi"><label>外資現貨 / 台指 OI</label><strong class="${chgCls(c.foreignSpot)}">${c.foreignSpot >= 0 ? '+' : ''}${c.foreignSpot} 億</strong><small>淨未平倉 ${fmtInt(c.foreignOI)} 口</small></div>
        </div>`;
    }
    if (c.type === 'stock') {
      return `
        <div class="card soft" style="padding:12px 14px;margin-top:10px">
          <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:8px">
            <div>
              <b style="font-size:15px">${esc(c.name)} (${esc(c.code)})</b>
              <span class="${chgCls(c.changePct)}" style="font-weight:800;margin-left:8px">${fmt(c.close)} (${c.changePct >= 0 ? '+' : ''}${c.changePct}%)</span>
            </div>
            <div class="chip-group">
              <button class="btn teal sm" data-open="${esc(c.code)}">📊 開啟完整深度研究 →</button>
              <button class="btn sm" data-pk1="${esc(c.code)}">⚔️ 加入 PK</button>
            </div>
          </div>
          <div class="grid g-4" style="gap:8px;font-size:12px">
            <div class="card" style="padding:8px 10px"><span class="card-sub">量化 12 因子</span><br><b>${c.score} 分（${esc(c.grade)}）</b></div>
            <div class="card" style="padding:8px 10px"><span class="card-sub">ATR 參考停損 / 目標1</span><br><b>${fmt(c.stopLoss)} / ${fmt(c.target1)}</b></div>
            <div class="card" style="padding:8px 10px"><span class="card-sub">機構平均目標價</span><br><b class="up">${fmt(c.meanTarget)} (${c.upsidePct >= 0 ? '+' : ''}${c.upsidePct}%)</b></div>
            <div class="card" style="padding:8px 10px"><span class="card-sub">大單近 5 日流向</span><br><b class="${chgCls(c.net5d)}">${c.net5d >= 0 ? '+' : ''}${c.net5d} 億</b></div>
          </div>
          <div class="chip-group" style="margin-top:8px">
            <span class="pill teal">五線譜：${esc(c.lohasZone)}</span>
            ${(c.radarAxes || []).map(a => `<span class="pill">${a.key} ${a.score}/5</span>`).join('')}
          </div>
        </div>`;
    }
    if (c.type === 'screener') {
      const d = c.data;
      return `
        <div class="card soft" style="padding:12px 14px;margin-top:10px">
          <div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:8px">
            <div class="chip-group">
              ${(d.parsedRules || []).map(r => `<span class="pill rose">✓ ${esc(r)}</span>`).join('')}
            </div>
            <button class="btn primary sm" data-toscreen="${esc(d.query)}">在 AI 選股查看全部 ${d.totalMatched} 檔 →</button>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th class="tl">股名／代號</th><th>收盤</th><th>漲跌幅</th><th>PE</th><th>殖利率</th><th>月營收YoY</th><th>外資(張)</th></tr></thead>
              <tbody>
                ${(d.rows || []).slice(0, 6).map(r => `
                  <tr>
                    <td class="tl"><button class="stock-link" data-open="${esc(r.code)}">${esc(r.name)} <small>${esc(r.code)}</small></button></td>
                    <td class="mono"><b>${fmt(r.close)}</b></td>
                    <td>${chgTag(r.changePct)}</td>
                    <td class="mono">${r.pe ?? '—'}</td>
                    <td class="mono">${r.yield != null ? r.yield + '%' : '—'}</td>
                    <td class="mono ${chgCls(r.growth)}">${r.growth != null ? `${r.growth >= 0 ? '+' : ''}${r.growth}%` : '—'}</td>
                    <td class="mono ${chgCls(r.foreignLots)}">${fmtInt(r.foreignLots)}</td>
                  </tr>`).join('') || '<tr><td colspan="7" style="text-align:center">查無符合標的</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }
    if (c.type === 'compare') {
      return `
        <div class="card soft" style="padding:12px 14px;margin-top:10px">
          <div class="row-between" style="margin-bottom:8px">
            <b>⚔️ 多檔關鍵指標速覽</b>
            <button class="btn primary sm" data-pklist="${c.codes.join(',')}">開啟完整歸一化疊圖 PK →</button>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th class="tl">標的</th><th>現價</th><th>近1年報酬</th><th>最大回撤</th><th>Beta</th><th>殖利率</th><th>AI雷達</th></tr></thead>
              <tbody>
                ${c.items.map(x => `
                  <tr>
                    <td class="tl"><button class="stock-link" data-open="${esc(x.code)}">${esc(x.code)} ${esc(x.name)}</button></td>
                    <td class="mono">${fmt(x.close)}</td>
                    <td class="mono ${chgCls(x.ret1y)}"><b>${x.ret1y >= 0 ? '+' : ''}${x.ret1y}%</b></td>
                    <td class="mono">-${x.maxDD}%</td>
                    <td class="mono">${x.beta}</td>
                    <td class="mono">${x.yield != null ? x.yield + '%' : '—'}</td>
                    <td class="mono"><b>${x.radarAvg}/5</b></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }
    if (c.type === 'industries') {
      return `
        <div class="card soft" style="padding:12px 14px;margin-top:10px">
          <div class="row-between" style="margin-bottom:8px">
            <b>🫧 近 60 日領漲主流主題</b>
            <button class="btn teal sm" data-nav="industries">開啟輪動泡泡圖 →</button>
          </div>
          <div class="grid g-2" style="gap:8px">
            ${c.themes.map(t => `
              <div class="card" style="padding:9px 11px">
                <div class="row-between"><b>${esc(t.name)}</b><span class="${chgCls(t.ret60)}" style="font-weight:800">${t.ret60 >= 0 ? '+' : ''}${t.ret60}%</span></div>
                <div class="chip-group" style="margin-top:6px">
                  ${t.members.slice(0, 3).map(m => `<button class="chip-btn" data-open="${esc(m.code)}" style="font-size:11px;padding:2px 7px">${esc(m.name)}</button>`).join('')}
                </div>
              </div>`).join('')}
          </div>
        </div>`;
    }
    if (c.type === 'news') {
      return `
        <div class="card soft" style="padding:12px 14px;margin-top:10px">
          <div class="row-between" style="margin-bottom:8px">
            <b>🚨 重訊風險警戒清單</b>
            <button class="btn sm" data-nav="news">全部重大訊息 →</button>
          </div>
          <div style="display:grid;gap:6px">
            ${c.items.map(n => `
              <div class="card" style="padding:8px 11px;font-size:12px">
                <button class="stock-link" data-open="${esc(n.code)}">${esc(n.code)} ${esc(n.name)}</button>
                <span class="pill rose" style="padding:1px 6px;font-size:10px;margin-left:6px">${esc((n.riskHits || []).join('、'))}</span>
                <div class="card-sub" style="margin-top:3px">${esc(n.subject)}</div>
              </div>`).join('')}
          </div>
        </div>`;
    }
    return '';
  };

  const renderStage = () => {
    const stage = root.querySelector('#ac-stage');
    if (!messages.length) {
      const pageObj = home.hotPrompts[promptPage % home.hotPrompts.length];
      stage.innerHTML = `
        <div class="aichat-welcome">
          <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-bottom:18px;flex-wrap:wrap">
            <img src="assets/duck-portrait.svg" alt="等等鴨 AI" style="width:68px;height:68px;border-radius:20px;border:1px solid var(--line);background:var(--surface)">
            <div style="text-align:left">
              <div class="eyebrow">WAIT-DUCK AI ADVISOR</div>
              <h2 style="margin:3px 0 4px;font-size:24px">Hi，我是等等鴨 AI 投顧</h2>
              <div class="card-sub" style="font-size:13px">我是你的全能台股智能投顧助理，整合證交所財報、樂活五線譜與自然語言選股，已為你準備好今日焦點話題：</div>
            </div>
          </div>

          <div class="grid g-12">
            <!-- 左：熱門討論 1-5 -->
            <section class="card c-5">
              <div class="card-head">
                <div>
                  <h3>🔥 熱門討論</h3>
                  <div class="card-sub">熱點突發・市場最關心的 5 個關鍵問題</div>
                </div>
              </div>
              <div style="display:grid;gap:8px">
                ${home.hotDiscussions.map(d => `
                  <button class="hot-disc-btn" data-ask="${esc(d.prompt)}">
                    <span class="rank-num rank-${d.rank}">${d.rank}</span>
                    <span style="text-align:left;line-height:1.5">${esc(d.title)}</span>
                  </button>`).join('')}
              </div>
            </section>

            <!-- 右：熱門問句 4 格 (支援 1/2 翻頁) -->
            <section class="card c-7">
              <div class="card-head">
                <div>
                  <h3>💡 熱門問句</h3>
                  <div class="card-sub">一鍵體驗 AI 選股、診股、看大勢與大師策略功能</div>
                </div>
                <div class="chip-group">
                  <button class="icon-btn" id="ac-pg-prev" style="width:28px;height:28px">‹</button>
                  <span class="card-sub mono" style="font-weight:700">${promptPage + 1} / ${home.hotPrompts.length}</span>
                  <button class="icon-btn" id="ac-pg-next" style="width:28px;height:28px">›</button>
                </div>
              </div>
              <div class="grid g-2" style="gap:10px">
                ${pageObj.groups.map(g => `
                  <div class="card soft" style="padding:12px 14px">
                    <div style="font-size:12.5px;font-weight:800;margin-bottom:8px;color:var(--teal-dark)">${g.icon} ${esc(g.title)}</div>
                    <div style="display:grid;gap:6px">
                      ${g.items.map(q => `<button class="prompt-link" data-ask="${esc(q)}">↳ ${esc(q)}</button>`).join('')}
                    </div>
                  </div>`).join('')}
              </div>
            </section>
          </div>
        </div>
      `;
      stage.querySelector('#ac-pg-prev').onclick = () => { promptPage = (promptPage + home.hotPrompts.length - 1) % home.hotPrompts.length; renderStage(); };
      stage.querySelector('#ac-pg-next').onclick = () => { promptPage = (promptPage + 1) % home.hotPrompts.length; renderStage(); };
      stage.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => sendMessage(b.dataset.ask));
    } else {
      stage.innerHTML = `<div style="display:grid;gap:14px">${messages.map((m, idx) => {
        if (m.role === 'user') {
          return `<div style="display:flex;justify-content:flex-end"><div class="chat-bubble-user">${esc(m.text)}</div></div>`;
        }
        return `
          <div class="card" style="padding:16px 18px">
            <div class="row-between" style="margin-bottom:8px">
              <div style="display:flex;align-items:center;gap:8px">
                <img src="assets/duck-logo.svg" alt="" style="width:26px;height:26px;border-radius:8px">
                <b>等等鴨 AI 投顧</b>
                <span class="pill ${m.mode === 'deep' ? 'purple' : 'teal'}" style="padding:1px 7px;font-size:10px">${m.mode === 'deep' ? '🧠 展開分析' : '⚡ 快速整理'}</span>
              </div>
              <button class="btn ghost sm" data-favchat="${idx}">☆ 收藏結論</button>
            </div>
            ${m.thinkingSteps?.length ? `
              <details ${m.mode === 'deep' ? 'open' : ''} style="margin-bottom:10px;background:var(--soft);border-radius:10px;padding:8px 12px;font-size:12px">
                <summary style="cursor:pointer;font-weight:700;color:var(--teal-dark)">💭 推理與資料查核過程（${m.thinkingSteps.length} 步）</summary>
                <ol style="margin:6px 0 0 18px;padding:0;line-height:1.7;color:var(--ink-2)">
                  ${m.thinkingSteps.map(s => `<li>${esc(s)}</li>`).join('')}
                </ol>
              </details>` : ''}
            <div style="font-size:13.5px;line-height:1.85">${renderMdLite(m.answer)}</div>
            ${(m.cards || []).map(renderCardHtml).join('')}
            ${m.followups?.length ? `
              <div class="chip-group" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
                <span class="card-sub">繼續追問：</span>
                ${m.followups.map(f => `<button class="chip-btn" data-ask="${esc(f)}">↳ ${esc(f)}</button>`).join('')}
              </div>` : ''}
          </div>`;
      }).join('')}</div>`;

      stage.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => sendMessage(b.dataset.ask));
      stage.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.open));
      stage.querySelectorAll('[data-pk1]').forEach(b => b.onclick = () => { ctx.addToCompare(b.dataset.pk1); ctx.openCompare(); });
      stage.querySelectorAll('[data-pklist]').forEach(b => b.onclick = () => ctx.openCompare(b.dataset.pklist.split(',')));
      stage.querySelectorAll('[data-toscreen]').forEach(b => b.onclick = () => { ctx.state.pendingScreenQuery = b.dataset.toscreen; ctx.navigate('aiscreen'); });
      stage.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));
      stage.querySelectorAll('[data-favchat]').forEach(b => b.onclick = () => {
        const msg = messages[Number(b.dataset.favchat)];
        const favs = getFavs(ctx);
        favs.chats.unshift({ at: new Date().toISOString(), text: msg.answer.slice(0, 180) });
        favs.chats = favs.chats.slice(0, 20);
        saveFavs(ctx, favs);
        ctx.addJournalNote({ title: 'AI 投顧分析收藏', text: msg.answer });
        ctx.toast('已收藏至「我的收藏」與研究筆記！');
      });
    }
  };

  const sendMessage = async (text, intentOverride = '') => {
    const q = String(text || '').trim();
    if (!q) return;
    messages.push({ role: 'user', text: q });
    ctx.saveLS('wd6-chat-msgs', messages.slice(-20));
    renderStage();
    const res = await ctx.postApi('/api/iwencai/chat', { message: q, mode, intent: intentOverride || activeIntent });
    activeIntent = '';
    messages.push({ role: 'assistant', ...res });
    ctx.saveLS('wd6-chat-msgs', messages.slice(-20));
    renderStage();
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };

  root.querySelector('#ac-new').onclick = () => {
    messages = [];
    ctx.saveLS('wd6-chat-msgs', []);
    renderStage();
  };
  root.querySelectorAll('#ac-mode-tabs button').forEach(b => b.onclick = () => {
    root.querySelectorAll('#ac-mode-tabs button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    mode = b.dataset.m;
  });
  root.querySelectorAll('[data-intent]').forEach(b => b.onclick = () => {
    sendMessage(b.dataset.sample, b.dataset.intent);
  });
  root.querySelector('#ac-form').onsubmit = e => {
    e.preventDefault();
    const inp = root.querySelector('#ac-input');
    const q = inp.value.trim();
    if (!q) return;
    inp.value = '';
    sendMessage(q);
  };

  renderStage();

  // If jumped here from SkillHub or Master Strategy with a pending prompt, auto-run it!
  if (ctx.state.pendingChatPrompt) {
    const p = ctx.state.pendingChatPrompt;
    ctx.state.pendingChatPrompt = '';
    await sendMessage(p);
  }
}

/* ===================== 2. AI 一句話自然語言選股 (#aiscreen) ===================== */

export async function renderAiScreenerView(root, ctx) {
  const [disc, masterData] = await Promise.all([
    ctx.getApi('/api/iwencai/discovery'),
    ctx.getApi('/api/iwencai/strategies'),
  ]);
  let vetTab = '技術面';
  let currentRes = null;

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">WAIT-DUCK AI SCREENER · NATURAL LANGUAGE STOCK PICKER</div>
        <h2>🔎 AI 一句話自然語言選股</h2>
        <p>直接用白話中文輸入多個篩選條件（用分號或逗號隔開），系統自動解析為結構化條件並即時篩選全市場 <b>1,096 檔</b> 台股與 ETF。</p>
      </div>
      <div class="chip-group">
        <button class="btn sm" data-nav="aichat">🤖 選股研究對話台 →</button>
        <button class="btn sm" data-nav="masters">🎓 大師策略庫 →</button>
      </div>
    </div>

    <!-- 核心自然語言搜尋框 -->
    <section class="card rose-tint" style="margin-bottom:16px;padding:18px 20px">
      <form id="nl-form" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <input type="search" id="nl-input" placeholder="請輸入篩選條件，多個條件用分號隔開（例如：PE小於15; 殖利率大於5%; 營收年增超過20%; 外資淨流入）" style="flex:1;min-width:260px;min-height:44px;font-size:14px">
        <button type="submit" class="btn primary" style="min-height:44px;padding:0 22px">🔎 立即 AI 選股</button>
        <button type="button" class="btn" id="nl-fav-btn" style="min-height:44px">☆ 收藏條件</button>
      </form>
      <div class="chip-group" style="margin-top:10px">
        <span class="card-sub">快速試試：</span>
        ${['PE小於15; 殖利率大於5%', 'AI; 外資淨流入', '營收年增超過25%; 毛利率大於35%', '主動式 ETF', '高毛利; 低負債', '股價小於100元; 外資連買'].map(q =>
          `<button class="chip-btn" data-runq="${esc(q)}">${esc(q)}</button>`
        ).join('')}
      </div>
    </section>

    <!-- 即時篩選結果面板 -->
    <div id="nl-result-host"></div>

    <!-- 第一排 3 欄：今天炒什麼 / 老股民都愛這麼問 / 未來大事 -->
    <div class="grid g-12" style="margin-bottom:16px">
      <section class="card c-4">
        <div class="card-head"><h3>🔥 今天炒什麼</h3><span class="card-sub">點擊題材直接篩選</span></div>
        <div class="grid g-2" style="gap:8px">
          ${disc.hotTopics.map(t => `
            <button class="card soft topic-tile" data-runq="${esc(t.query)}" style="padding:10px 11px;text-align:left;border:1px solid var(--line)">
              <div class="row-between" style="margin-bottom:4px">
                <b style="font-size:12.5px">🔥 ${esc(t.title)}</b>
              </div>
              <div class="card-sub" style="line-height:1.45;font-size:11px">${esc(t.desc)}</div>
            </button>`).join('')}
        </div>
      </section>

      <section class="card c-4">
        <div class="card-head">
          <h3>🧠 老股民都愛這麼問</h3>
          <div class="tabs" id="nl-vet-tabs">
            ${['技術面', '資金面', '基本面'].map(k => `<button class="${k === vetTab ? 'on' : ''}" data-vt="${k}">${k}</button>`).join('')}
          </div>
        </div>
        <div id="nl-vet-list" class="grid g-2" style="gap:8px"></div>
      </section>

      <section class="card c-4">
        <div class="card-head"><h3>📅 未來大事催化</h3><span class="card-sub">事件驅動選股</span></div>
        <div class="grid g-2" style="gap:8px">
          ${disc.upcomingEvents.map(ev => `
            <button class="event-dark-card" data-runq="${esc(ev.query)}">
              <div style="font-size:10.5px;opacity:.78">${esc(ev.date)}</div>
              <b style="font-size:13px;display:block;margin:3px 0">${esc(ev.title)}</b>
              <div style="font-size:11px;opacity:.85;line-height:1.45">${esc(ev.desc)}</div>
            </button>`).join('')}
        </div>
      </section>
    </div>

    <!-- 第二排 3 欄：特色榜單 / 經典策略 / 大師策略 -->
    <div class="grid g-12" style="margin-bottom:16px">
      <section class="card c-4">
        <div class="card-head"><h3>🏆 特色榜單</h3><span class="card-sub">主題精選</span></div>
        <div class="grid g-2" style="gap:8px">
          ${disc.featuredLists.map(f => `
            <button class="event-dark-card alt" data-runq="${esc(f.query)}">
              <b style="font-size:13px;display:block;margin-bottom:4px">${esc(f.title)}</b>
              <div style="font-size:11px;opacity:.85;line-height:1.45">${esc(f.desc)}</div>
            </button>`).join('')}
        </div>
      </section>

      <section class="card c-4">
        <div class="card-head"><h3>⭐ 經典實戰戰法</h3><button class="btn ghost sm" data-nav="masters">更多 →</button></div>
        <div class="grid g-2" style="gap:8px">
          ${masterData.strategies.filter(s => s.group === 'recommended').slice(0, 4).map(s => `
            <button class="card soft topic-tile" data-nav="masters" style="padding:10px 11px;text-align:left;border:1px solid var(--line)">
              <b style="font-size:12px">${s.avatar} ${esc(s.name)}</b>
              <div style="margin-top:6px;display:flex;justify-content:space-between;font-size:11.5px">
                <span class="up"><b>+${s.annRet}%</b> 年化</span>
                <span class="card-sub">回撤 ${s.maxDD}%</span>
              </div>
            </button>`).join('')}
        </div>
      </section>

      <section class="card c-4">
        <div class="card-head"><h3>🎓 大師策略精選</h3><button class="btn ghost sm" data-nav="masters">全部 8 大師 →</button></div>
        <div class="grid g-2" style="gap:8px">
          ${masterData.strategies.filter(s => s.group === 'master').slice(0, 4).map(s => `
            <button class="card soft topic-tile" data-nav="masters" style="padding:10px 11px;text-align:left;border:1px solid var(--line)">
              <b style="font-size:12px">${s.avatar} ${esc(s.name.split('・')[0])}</b>
              <div class="card-sub" style="margin-top:2px;font-size:10.5px">${esc(s.tags.join(' · '))}</div>
              <div style="margin-top:5px;display:flex;justify-content:space-between;font-size:11.5px">
                <span class="up"><b>+${s.annRet}%</b></span>
                <span class="card-sub">${s.matchCount} 檔符合</span>
              </div>
            </button>`).join('')}
        </div>
      </section>
    </div>

    <!-- 底部：更多熱門品類問句牆 -->
    <section class="card">
      <div class="card-head"><h3>🌍 更多熱門品類快速問句</h3><span class="card-sub">一鍵點擊套用篩選</span></div>
      <div class="grid g-3" style="gap:12px">
        ${disc.categories.map(cat => `
          <div class="card soft" style="padding:12px 14px">
            <b style="font-size:13px;color:var(--rose-dark);display:block;margin-bottom:8px">● ${esc(cat.name)}</b>
            <div style="display:grid;gap:5px">
              ${cat.items.map(it => `<button class="prompt-link" data-runq="${esc(it)}">↳ ${esc(it)}</button>`).join('')}
            </div>
          </div>`).join('')}
      </div>
    </section>
  `;

  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));

  const renderVet = () => {
    const list = disc.veteranQueries[vetTab] || [];
    root.querySelector('#nl-vet-list').innerHTML = list.map(q =>
      `<button class="card soft topic-tile" data-runq="${esc(q)}" style="padding:9px 10px;text-align:left;border:1px solid var(--line);font-size:12px;font-weight:650">🔥 ${esc(q)}</button>`
    ).join('');
    root.querySelectorAll('#nl-vet-list [data-runq]').forEach(b => b.onclick = () => runQuery(b.dataset.runq));
  };
  renderVet();

  root.querySelectorAll('#nl-vet-tabs button').forEach(b => b.onclick = () => {
    root.querySelectorAll('#nl-vet-tabs button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    vetTab = b.dataset.vt;
    renderVet();
  });

  const runQuery = async q => {
    const clean = String(q || '').trim();
    if (!clean) return;
    root.querySelector('#nl-input').value = clean;
    const host = root.querySelector('#nl-result-host');
    host.innerHTML = '<div class="card" style="margin-bottom:16px;padding:28px;text-align:center" class="card-sub">🦆 正在解析語意並掃描全市場 1,096 檔標的…</div>';
    const res = await ctx.getApi(`/api/iwencai/screen?q=${encodeURIComponent(clean)}`, true);
    currentRes = res;

    host.innerHTML = `
      <section class="card" style="margin-bottom:16px;border-color:var(--rose)">
        <div class="card-head">
          <div>
            <h3>✅ AI 選股結果：共命中 ${res.totalMatched} 檔（顯示前 ${res.rows.length} 檔）</h3>
            <div class="card-sub" style="margin-top:4px">${renderMdLite(res.summary)}</div>
          </div>
          <div class="chip-group">
            ${res.rows.length >= 2 ? `<button class="btn teal sm" id="nl-pk-top">⚔️ 前 4 檔送入 PK</button>` : ''}
            <button class="btn sm" id="nl-csv">📥 匯出 CSV</button>
          </div>
        </div>
        <div class="chip-group" style="margin-bottom:12px">
          <span class="card-sub">已解析條件：</span>
          ${res.parsedRules.map(r => `<span class="pill rose">✓ ${esc(r)}</span>`).join('')}
        </div>
        <div class="tbl-wrap" style="max-height:420px;overflow-y:auto">
          <table>
            <thead>
              <tr>
                <th class="tl">股名／代號</th>
                <th class="tl">產業／類別</th>
                <th>收盤價</th>
                <th>漲跌幅</th>
                <th>成交額(億)</th>
                <th>本益比</th>
                <th>殖利率</th>
                <th>營收YoY</th>
                <th>毛利率</th>
                <th>營益率</th>
                <th>外資(張)</th>
                <th class="tl">操作</th>
              </tr>
            </thead>
            <tbody>
              ${res.rows.map(r => `
                <tr>
                  <td class="tl"><button class="stock-link" data-open="${esc(r.code)}">${esc(r.name)} <small>${esc(r.code)}</small></button></td>
                  <td class="tl card-sub">${esc(r.mgmtStyle ? `${r.mgmtStyle} ETF` : r.industry)}</td>
                  <td class="mono"><b>${fmt(r.close)}</b></td>
                  <td>${chgTag(r.changePct)}</td>
                  <td class="mono">${fmt(r.turnoverYi)}</td>
                  <td class="mono">${r.pe ?? '—'}</td>
                  <td class="mono">${r.yield != null ? r.yield + '%' : '—'}</td>
                  <td class="mono ${chgCls(r.growth)}">${r.growth != null ? `${r.growth >= 0 ? '+' : ''}${r.growth}%` : '—'}</td>
                  <td class="mono">${r.grossMargin != null ? r.grossMargin + '%' : '—'}</td>
                  <td class="mono">${r.margin != null ? r.margin + '%' : '—'}</td>
                  <td class="mono ${chgCls(r.foreignLots)}">${fmtInt(r.foreignLots)}</td>
                  <td class="tl">
                    <button class="btn ghost sm" data-w="${esc(r.code)}">${ctx.isWatched(r.code) ? '★' : '☆'}</button>
                    <button class="btn ghost sm" data-pk1="${esc(r.code)}">PK</button>
                  </td>
                </tr>`).join('') || '<tr><td colspan="12" style="text-align:center;padding:24px" class="card-sub">查無符合標的，請放寬部分條件門檻。</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;

    host.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.open));
    host.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { ctx.toggleWatch(b.dataset.w); b.textContent = ctx.isWatched(b.dataset.w) ? '★' : '☆'; });
    host.querySelectorAll('[data-pk1]').forEach(b => b.onclick = () => { ctx.addToCompare(b.dataset.pk1); ctx.toast(`已將 ${b.dataset.pk1} 加入 PK 清單`); });
    const pkBtn = host.querySelector('#nl-pk-top');
    if (pkBtn) pkBtn.onclick = () => ctx.openCompare(res.rows.slice(0, 4).map(x => x.code));
    host.querySelector('#nl-csv').onclick = () => {
      const header = '代號,名稱,產業,收盤價,漲跌幅%,本益比,殖利率%,營收YoY%,毛利率%,營益率%,外資買賣超張\n';
      const csv = header + res.rows.map(r => `${r.code},${r.name},${r.industry},${r.close},${r.changePct},${r.pe ?? ''},${r.yield ?? ''},${r.growth ?? ''},${r.grossMargin ?? ''},${r.margin ?? ''},${r.foreignLots}`).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = `waitduck_ai_screen_${res.date}.csv`;
      a.click();
    };
    host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  root.querySelector('#nl-form').onsubmit = e => {
    e.preventDefault();
    runQuery(root.querySelector('#nl-input').value);
  };
  root.querySelector('#nl-fav-btn').onclick = () => {
    const q = root.querySelector('#nl-input').value.trim();
    if (!q) { ctx.toast('請先輸入選股條件'); return; }
    const favs = getFavs(ctx);
    if (!favs.queries.includes(q)) favs.queries.unshift(q);
    saveFavs(ctx, favs);
    ctx.toast(`已收藏選股條件：「${q}」`);
  };
  root.querySelectorAll('[data-runq]').forEach(b => b.onclick = () => runQuery(b.dataset.runq));

  if (ctx.state.pendingScreenQuery) {
    const q = ctx.state.pendingScreenQuery;
    ctx.state.pendingScreenQuery = '';
    await runQuery(q);
  }
}

/* ===================== 3. 精選戰法 × 8 大投資大師策略庫 (#masters) ===================== */

export async function renderMasterStrategiesView(root, ctx) {
  const data = await ctx.getApi('/api/iwencai/strategies');
  let searchQ = '';

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">WAIT-DUCK MASTER STRATEGIES · FULL TRANSPARENCY</div>
        <h2>🎓 精選實戰戰法 × 8 大投資大師策略庫</h2>
        <p>收錄 4 大實戰經典戰法與 8 大傳奇投資大師台股策略，完整公開 <b>策略選股條件</b>、<b>策略持倉明細</b> 與 <b>快照選股結果</b>，每組皆附模擬加權指數（TAIEX）雙線回測對照。</p>
      </div>
      <input type="search" id="ms-q" placeholder="搜尋大師或策略名稱（如 巴菲特、葛拉漢、AI）…" style="max-width:290px">
    </div>

    <div id="ms-body"></div>

    <!-- 策略詳情與回測對照 Modal -->
    <dialog id="ms-modal" style="max-width:860px">
      <div id="ms-modal-body"></div>
    </dialog>
  `;

  const openDetail = st => {
    const dlg = root.querySelector('#ms-modal');
    const body = root.querySelector('#ms-modal-body');
    let range = 'ALL';
    let listTab = 'holdings';
    const favs = getFavs(ctx);
    let isFav = favs.strategies.includes(st.id);

    const drawModal = () => {
      const sliceN = { '1M': 6, '3M': 16, '1Y': st.curve.length, 'ALL': st.curve.length }[range] || st.curve.length;
      const pts = st.curve.slice(-sliceN);
      const baseS = pts[0]?.stratPct || 0, baseB = pts[0]?.benchPct || 0;

      body.innerHTML = `
        <div class="row-between" style="margin-bottom:10px">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <h3 style="margin:0;font-size:20px">${st.avatar} ${esc(st.name)}</h3>
            <button class="btn ${isFav ? 'teal' : 'primary'} sm" id="ms-fav-tgl">${isFav ? '★ 已收藏策略' : '☆ 立即收藏'}</button>
          </div>
          <button class="icon-btn" id="ms-close">✕</button>
        </div>
        <div class="chip-group" style="margin-bottom:14px">
          ${st.tags.map(t => `<span class="pill rose">${esc(t)}</span>`).join('')}
          <span class="pill teal">調倉週期 ${st.holdDays} 日 · 持倉 ${st.maxHoldings} 檔</span>
        </div>

        <div class="grid g-12" style="margin-bottom:14px">
          <div class="c-5" style="display:grid;gap:10px;align-content:start">
            <div class="card soft" style="padding:12px 14px">
              <div style="font-size:12px;font-weight:750;margin-bottom:8px">📊 策略回測參考收益</div>
              <div class="grid g-3" style="gap:6px;text-align:center">
                <div><b class="up" style="font-size:17px">+${st.annRet}%</b><div class="card-sub">年化收益</div></div>
                <div><b class="up" style="font-size:17px">+${st.cumRet}%</b><div class="card-sub">累計收益</div></div>
                <div><b style="font-size:17px">${st.maxDD}%</b><div class="card-sub">最大回撤</div></div>
              </div>
            </div>
            <div class="card soft" style="padding:12px 14px">
              <div style="font-size:12px;font-weight:750;margin-bottom:4px">💡 策略思路</div>
              <div style="font-size:12.5px;line-height:1.65;color:var(--ink-2)">${esc(st.idea)}</div>
            </div>
            <div class="card teal-tint" style="padding:12px 14px">
              <div class="row-between" style="margin-bottom:6px">
                <b style="font-size:12px">🧭 策略選股條件（一鍵帶入試算）</b>
                <button class="btn primary sm" id="ms-run-nl">帶入 AI 選股 →</button>
              </div>
              <div class="mono" style="font-size:12px;font-weight:700;color:var(--teal-dark)">${esc(st.query)}</div>
            </div>
          </div>

          <div class="c-7 card soft" style="padding:12px 14px">
            <div class="row-between" style="margin-bottom:6px">
              <div>
                <b style="font-size:13px">📈 策略走勢 vs 加權指數 (TAIEX)</b>
                <div class="card-sub"><span style="color:#c9788d;font-weight:700">● 策略累積報酬</span> · <span style="color:#488579;font-weight:700">● 加權指數基準</span></div>
              </div>
              <div class="tabs" id="ms-rng">
                ${[['ALL', '成立至今'], ['1Y', '近一年'], ['3M', '近一季'], ['1M', '近一月']].map(([k, l]) =>
                  `<button class="${k === range ? 'on' : ''}" data-r="${k}">${l}</button>`
                ).join('')}
              </div>
            </div>
            <div id="ms-curve-box"></div>
          </div>
        </div>

        <div class="row-between" style="margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div class="subtabs" style="margin-bottom:0;border-bottom:0" id="ms-ltabs">
            <button class="${listTab === 'holdings' ? 'on' : ''}" data-lt="holdings">策略持倉 (${st.holdings.length})</button>
            <button class="${listTab === 'matches' ? 'on' : ''}" data-lt="matches">快照選股結果 (${st.matchCount})</button>
          </div>
          ${st.holdings.length >= 2 ? `<button class="btn teal sm" id="ms-pk-hold">⚔️ 策略持倉並排 PK</button>` : ''}
        </div>

        <div class="tbl-wrap" style="max-height:240px;overflow-y:auto">
          ${listTab === 'holdings' ? `
            <table>
              <thead><tr><th class="tl">股票簡稱</th><th>最新價</th><th>調入參考價</th><th>建議倉位</th><th>模擬盈虧</th><th>本益比</th><th>營收YoY</th></tr></thead>
              <tbody>
                ${st.holdings.map(h => `
                  <tr>
                    <td class="tl"><button class="stock-link" data-open="${esc(h.code)}">${esc(h.name)} <small>${esc(h.code)}</small></button></td>
                    <td class="mono"><b>${fmt(h.close)}</b></td>
                    <td class="mono">${fmt(h.entryPrice)}</td>
                    <td class="mono">${h.weightPct}%</td>
                    <td class="mono ${chgCls(h.pnlPct)}"><b>${h.pnlPct >= 0 ? '+' : ''}${h.pnlPct}%</b></td>
                    <td class="mono">${h.pe ?? '—'}</td>
                    <td class="mono ${chgCls(h.growth)}">${h.growth != null ? `${h.growth >= 0 ? '+' : ''}${h.growth}%` : '—'}</td>
                  </tr>`).join('') || '<tr><td colspan="7" style="text-align:center">目前無持倉</td></tr>'}
              </tbody>
            </table>` : `
            <table>
              <thead><tr><th class="tl">股票簡稱</th><th class="tl">產業</th><th>最新價</th><th>漲跌幅</th><th>PE</th><th>殖利率</th><th>毛利率</th><th>營收YoY</th></tr></thead>
              <tbody>
                ${st.matches.map(m => `
                  <tr>
                    <td class="tl"><button class="stock-link" data-open="${esc(m.code)}">${esc(m.name)} <small>${esc(m.code)}</small></button></td>
                    <td class="tl card-sub">${esc(m.industry)}</td>
                    <td class="mono"><b>${fmt(m.close)}</b></td>
                    <td>${chgTag(m.changePct)}</td>
                    <td class="mono">${m.pe ?? '—'}</td>
                    <td class="mono">${m.yield != null ? m.yield + '%' : '—'}</td>
                    <td class="mono">${m.grossMargin != null ? m.grossMargin + '%' : '—'}</td>
                    <td class="mono ${chgCls(m.growth)}">${m.growth != null ? `${m.growth >= 0 ? '+' : ''}${m.growth}%` : '—'}</td>
                  </tr>`).join('') || '<tr><td colspan="8" style="text-align:center">目前無符合結果</td></tr>'}
              </tbody>
            </table>`}
        </div>
      `;

      renderLineChart(body.querySelector('#ms-curve-box'), [
        { color: '#c9788d', width: 2.5, fill: true, values: pts.map(p => ({ date: p.date.slice(5), value: (p.stratPct - baseS) / 100 })) },
        { color: '#488579', width: 1.8, dashed: true, values: pts.map(p => ({ date: p.date.slice(5), value: (p.benchPct - baseB) / 100 })) },
      ], { height: 195, percent: true });

      body.querySelector('#ms-close').onclick = () => dlg.close();
      body.querySelector('#ms-fav-tgl').onclick = () => {
        const f = getFavs(ctx);
        if (isFav) f.strategies = f.strategies.filter(x => x !== st.id);
        else f.strategies.unshift(st.id);
        isFav = !isFav;
        saveFavs(ctx, f);
        drawModal();
      };
      body.querySelector('#ms-run-nl').onclick = () => {
        dlg.close();
        ctx.state.pendingScreenQuery = st.query;
        ctx.navigate('aiscreen');
      };
      const pkH = body.querySelector('#ms-pk-hold');
      if (pkH) pkH.onclick = () => { dlg.close(); ctx.openCompare(st.holdings.slice(0, 5).map(h => h.code)); };
      body.querySelectorAll('#ms-rng button').forEach(b => b.onclick = () => { range = b.dataset.r; drawModal(); });
      body.querySelectorAll('#ms-ltabs button').forEach(b => b.onclick = () => { listTab = b.dataset.lt; drawModal(); });
      body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { dlg.close(); ctx.openInstrument(b.dataset.open); });
    };

    drawModal();
    dlg.showModal();
  };

  const renderGrid = () => {
    const q = searchQ.trim().toLowerCase();
    const filt = data.strategies.filter(s => !q || s.name.toLowerCase().includes(q) || s.tags.some(t => t.toLowerCase().includes(q)));
    const rec = filt.filter(s => s.group === 'recommended');
    const mast = filt.filter(s => s.group === 'master');

    const cardHtml = s => `
      <div class="card strat-card" style="padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
        <div>
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
            <span style="width:36px;height:36px;border-radius:11px;background:var(--soft);display:inline-flex;align-items:center;justify-content:center;font-size:19px">${s.avatar}</span>
            <div>
              <b style="font-size:14.5px;display:block">${esc(s.name)}</b>
              <div class="chip-group" style="gap:4px;margin-top:3px">
                ${s.tags.map(t => `<span class="pill rose" style="padding:1px 6px;font-size:10px">${esc(t)}</span>`).join('')}
              </div>
            </div>
          </div>
          <div class="grid g-3" style="gap:6px;text-align:center;padding:10px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)">
            <div><b class="up" style="font-size:16.5px">+${s.annRet}%</b><div class="card-sub">年化收益</div></div>
            <div><b class="up" style="font-size:16.5px">+${s.cumRet}%</b><div class="card-sub">累計收益</div></div>
            <div><b style="font-size:16.5px">${s.maxDD}%</b><div class="card-sub">最大回撤</div></div>
          </div>
          <div class="card-sub" style="margin-top:8px">目前符合 <b>${s.matchCount} 檔</b> 台股（如 ${s.holdings.slice(0, 3).map(h => h.name).join('、') || '—'}）</div>
        </div>
        <button class="btn primary full sm" data-viewst="${esc(s.id)}">立即查看回測與持倉 →</button>
      </div>`;

    root.querySelector('#ms-body').innerHTML = `
      ${rec.length ? `<div style="margin-bottom:22px"><h3 style="margin:0 0 12px;font-size:16px">⭐ 為你推薦・實戰經典戰法</h3><div class="grid g-4" style="gap:14px">${rec.map(cardHtml).join('')}</div></div>` : ''}
      ${mast.length ? `<div><h3 style="margin:0 0 12px;font-size:16px">🎓 傳奇投資大師策略（台股實戰版）</h3><div class="grid g-4" style="gap:14px">${mast.map(cardHtml).join('')}</div></div>` : ''}
      ${!rec.length && !mast.length ? '<div class="card" style="padding:36px;text-align:center" class="card-sub">查無符合的大師策略</div>' : ''}
    `;

    root.querySelectorAll('[data-viewst]').forEach(b => b.onclick = () => {
      const st = data.strategies.find(x => x.id === b.dataset.viewst);
      if (st) openDetail(st);
    });
  };

  root.querySelector('#ms-q').oninput = e => { searchQ = e.target.value; renderGrid(); };
  renderGrid();
}

/* ===================== 4. SkillHub 投資技能中心・AI 看板・我的收藏 (#skillhub) ===================== */

export async function renderSkillHubView(root, ctx) {
  let tab = 'skills';
  const [home, ov, masterData] = await Promise.all([
    ctx.getApi('/api/iwencai/home'),
    ctx.getApi('/api/overview'),
    ctx.getApi('/api/iwencai/strategies'),
  ]);
  const boardCfg = ctx.loadLS('wd6-board-cfg', { env: true, wl: true, hot: true, master: true, div: true, alerts: true });

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">WAIT-DUCK SKILLHUB · AI DASHBOARD · BOOKMARKS</div>
        <h2>🧰 SkillHub 技能中心・AI 看板與收藏</h2>
        <p>整合三大個人化投研工作流：一鍵觸發專業研究技能（SkillHub）、自訂釘選你的專屬多卡片 AI 看板，以及集中管理所有收藏的選股條件與大師策略。</p>
      </div>
      <div class="tabs" id="sh-tabs">
        <button class="on" data-t="skills">🧰 SkillHub 投資技能</button>
        <button data-t="board">🖥️ 個人化 AI 看板</button>
        <button data-t="favs">⭐ 我的收藏夾</button>
      </div>
    </div>
    <div id="sh-body"></div>
  `;

  const renderSkills = () => {
    const body = root.querySelector('#sh-body');
    body.innerHTML = `
      <section class="card soft" style="margin-bottom:16px;padding:14px 18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <b>🎯 選填代入標的代號：</b>
        <input type="text" id="sh-code" placeholder="留空使用預設，或輸入如 2330、00981A、2454" style="max-width:260px">
        <span class="card-sub">輸入後點擊任一個股類技能，將自動帶入該標的執行深度診斷！</span>
      </section>
      <div class="grid g-4" style="gap:14px">
        ${home.skills.map(sk => `
          <div class="card strat-card" style="padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
            <div>
              <div class="row-between" style="margin-bottom:8px">
                <span style="font-size:24px">${sk.icon}</span>
                <span class="pill teal">${esc(sk.cat)}</span>
              </div>
              <b style="font-size:14.5px;display:block;margin-bottom:5px">${esc(sk.name)}</b>
              <div class="card-sub" style="line-height:1.55">${esc(sk.desc)}</div>
            </div>
            <button class="btn primary full sm" data-runskill="${esc(sk.prompt)}">▶ 執行此 AI 技能 →</button>
          </div>`).join('')}
      </div>
    `;
    body.querySelectorAll('[data-runskill]').forEach(b => b.onclick = () => {
      const customCode = body.querySelector('#sh-code').value.trim().toUpperCase();
      let prompt = b.dataset.runskill;
      if (customCode && /\b(00\d{2,4}[A-Z]?|\d{4})\b/.test(prompt)) {
        prompt = prompt.replace(/\b(00\d{2,4}[A-Z]?|\d{4})\b/, customCode);
      }
      ctx.state.pendingChatPrompt = prompt;
      ctx.navigate('aichat');
    });
  };

  const renderBoard = async () => {
    const body = root.querySelector('#sh-body');
    const wlCodes = ctx.getWatchlist();
    const wlData = wlCodes.length ? await ctx.getApi(`/api/watchlist/quotes?codes=${encodeURIComponent(wlCodes.slice(0, 6).join(','))}`) : { items: [] };
    const buffett = masterData.strategies.find(s => s.id === 'buffett') || masterData.strategies[0];

    const toggles = [
      ['env', '🌡️ 大盤環境與情緒'],
      ['wl', '⭐ 自選股快照'],
      ['hot', '🔥 今日 AI 熱議焦點'],
      ['master', '🎓 巴菲特策略精選'],
      ['div', '🗓️ 配息現金流目標'],
      ['alerts', '⏰ 到價提醒監控'],
    ];

    body.innerHTML = `
      <section class="card soft" style="margin-bottom:16px;padding:12px 16px">
        <div class="chip-group">
          <span style="font-size:12px;font-weight:750">🎛️ 自訂顯示卡片（即時儲存）：</span>
          ${toggles.map(([k, l]) => `<button class="chip-btn ${boardCfg[k] ? 'on' : ''}" data-btgl="${k}">${boardCfg[k] ? '✓ ' : ''}${l}</button>`).join('')}
        </div>
      </section>
      <div class="grid g-12">
        ${boardCfg.env ? `
          <section class="card c-6">
            <div class="card-head"><h3>🌡️ 大盤多空與籌碼總覽</h3><button class="btn ghost sm" data-nav="market">深度環境 →</button></div>
            <div class="kpi-strip">
              <div class="kpi"><label>加權指數</label><strong class="${chgCls(ov.taiexLatest.changePct)}">${fmt(ov.taiexLatest.close)}</strong><small>${ov.taiexLatest.changePct >= 0 ? '+' : ''}${ov.taiexLatest.changePct}%</small></div>
              <div class="kpi hl"><label>環境評分</label><strong>${ov.environment.score} · ${ov.environment.label}</strong><small>情緒 ${ov.environment.sentiment}</small></div>
              <div class="kpi"><label>外資現貨</label><strong class="${chgCls(ov.flows.latest.foreign)}">${ov.flows.latest.foreign >= 0 ? '+' : ''}${ov.flows.latest.foreign} 億</strong><small>期貨 ${fmtInt(ov.flows.taifex.foreignNetOI)} 口</small></div>
            </div>
          </section>` : ''}
        ${boardCfg.wl ? `
          <section class="card c-6">
            <div class="card-head"><h3>⭐ 我的自選盯盤</h3><button class="btn ghost sm" data-nav="watchlist">管理自選 →</button></div>
            <div class="grid g-2" style="gap:8px">
              ${(wlData.items || []).map(s => `
                <button class="card soft" data-open="${esc(s.code)}" style="padding:9px 11px;text-align:left;border:1px solid var(--line)">
                  <div class="row-between"><b>${esc(s.name)} <small class="card-sub">${esc(s.code)}</small></b><b class="${chgCls(s.changePct)}">${fmt(s.close)}</b></div>
                  <div class="row-between" style="margin-top:4px;font-size:11.5px"><span class="card-sub">${esc(s.industry)}</span><span class="${chgCls(s.changePct)}">${s.changePct >= 0 ? '+' : ''}${s.changePct}%</span></div>
                </button>`).join('') || '<div class="card-sub">尚未加入自選股</div>'}
            </div>
          </section>` : ''}
        ${boardCfg.hot ? `
          <section class="card c-6">
            <div class="card-head"><h3>🔥 今日市場熱議焦點</h3><button class="btn ghost sm" data-nav="aichat">問問 AI →</button></div>
            <div style="display:grid;gap:7px">
              ${home.hotDiscussions.slice(0, 4).map(d => `<button class="hot-disc-btn" data-runask="${esc(d.prompt)}"><span class="rank-num rank-${d.rank}">${d.rank}</span><span style="text-align:left">${esc(d.title)}</span></button>`).join('')}
            </div>
          </section>` : ''}
        ${boardCfg.master ? `
          <section class="card c-6">
            <div class="card-head"><h3>🎓 ${esc(buffett.name)} 模擬持倉</h3><button class="btn ghost sm" data-nav="masters">大師策略庫 →</button></div>
            <div class="chip-group">
              ${buffett.holdings.map(h => `<button class="chip-btn" data-open="${esc(h.code)}"><b>${esc(h.name)}</b> ${fmt(h.close)} <span class="${chgCls(h.changePct)}">${h.changePct >= 0 ? '+' : ''}${h.changePct}%</span></button>`).join('')}
            </div>
          </section>` : ''}
        ${boardCfg.div ? `
          <section class="card c-6">
            <div class="card-head"><h3>🗓️ 每月領息與複利進度</h3><button class="btn ghost sm" data-nav="planner">開啟規劃器 →</button></div>
            <div class="card soft" style="padding:12px 14px;font-size:13px;line-height:1.7">
              搭配 <b>0050 + 00878 + 00713 + 00937B</b> 等季配與月配組合，即可打造平穩 12 個月被動現金流；點擊右側即可調整你的持股與退休年數。
            </div>
          </section>` : ''}
        ${boardCfg.alerts ? `
          <section class="card c-6">
            <div class="card-head"><h3>⏰ 到價提醒監控</h3><button class="btn ghost sm" id="sh-open-al">新增提醒 →</button></div>
            <div style="display:grid;gap:6px">
              ${ctx.getAlerts().slice(0, 4).map(a => `<div class="card soft" style="padding:8px 11px;font-size:12px"><b>${esc(a.code)}</b> · ${a.above ? `漲破 ${a.above} ` : ''}${a.below ? `跌破 ${a.below}` : ''} <span class="card-sub">${esc(a.note)}</span></div>`).join('') || '<div class="card-sub">尚未設定到價提醒</div>'}
            </div>
          </section>` : ''}
      </div>
    `;

    body.querySelectorAll('[data-btgl]').forEach(b => b.onclick = () => {
      boardCfg[b.dataset.btgl] = !boardCfg[b.dataset.btgl];
      ctx.saveLS('wd6-board-cfg', boardCfg);
      renderBoard();
    });
    body.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));
    body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.open));
    body.querySelectorAll('[data-runask]').forEach(b => b.onclick = () => { ctx.state.pendingChatPrompt = b.dataset.runask; ctx.navigate('aichat'); });
    const alBtn = body.querySelector('#sh-open-al');
    if (alBtn) alBtn.onclick = () => ctx.openAlertModal();
  };

  const renderFavs = () => {
    const favs = getFavs(ctx);
    const body = root.querySelector('#sh-body');
    const favStrats = masterData.strategies.filter(s => favs.strategies.includes(s.id));
    body.innerHTML = `
      <div class="grid g-12">
        <section class="card c-6">
          <div class="card-head"><h3>🔎 收藏的 AI 選股問句 (${favs.queries.length})</h3></div>
          <div style="display:grid;gap:8px">
            ${favs.queries.map((q, i) => `
              <div class="card soft row-between" style="padding:10px 12px">
                <button class="stock-link" data-runnl="${esc(q)}" style="text-align:left">🔎 ${esc(q)}</button>
                <button class="btn ghost sm" data-rmq="${i}">刪除</button>
              </div>`).join('') || '<div class="card-sub">尚未收藏任何選股條件</div>'}
          </div>
        </section>

        <section class="card c-6">
          <div class="card-head"><h3>🎓 收藏的大師策略 (${favStrats.length})</h3><button class="btn ghost sm" data-nav="masters">逛策略庫 →</button></div>
          <div style="display:grid;gap:8px">
            ${favStrats.map(s => `
              <div class="card soft row-between" style="padding:10px 12px">
                <div><b>${s.avatar} ${esc(s.name)}</b><div class="card-sub">年化 +${s.annRet}% · 符合 ${s.matchCount} 檔</div></div>
                <button class="btn primary sm" data-runnl="${esc(s.query)}">立即選股 →</button>
              </div>`).join('') || '<div class="card-sub">尚未收藏任何策略</div>'}
          </div>
        </section>

        <section class="card c-12">
          <div class="card-head"><h3>💬 收藏的 AI 分析結論 (${favs.chats.length})</h3></div>
          <div style="display:grid;gap:8px">
            ${favs.chats.map((c, i) => `
              <div class="card soft row-between" style="padding:10px 12px">
                <div style="font-size:12.5px;line-height:1.6">${renderMdLite(c.text)}…</div>
                <button class="btn ghost sm" data-rmc="${i}">移除</button>
              </div>`).join('') || '<div class="card-sub">在「AI 投顧對話台」點選「☆ 收藏結論」即可保存於此。</div>'}
          </div>
        </section>
      </div>
    `;
    body.querySelectorAll('[data-runnl]').forEach(b => b.onclick = () => { ctx.state.pendingScreenQuery = b.dataset.runnl; ctx.navigate('aiscreen'); });
    body.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => ctx.navigate(b.dataset.nav));
    body.querySelectorAll('[data-rmq]').forEach(b => b.onclick = () => { favs.queries.splice(Number(b.dataset.rmq), 1); saveFavs(ctx, favs); renderFavs(); });
    body.querySelectorAll('[data-rmc]').forEach(b => b.onclick = () => { favs.chats.splice(Number(b.dataset.rmc), 1); saveFavs(ctx, favs); renderFavs(); });
  };

  root.querySelectorAll('#sh-tabs button').forEach(b => b.onclick = () => {
    root.querySelectorAll('#sh-tabs button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    tab = b.dataset.t;
    if (tab === 'skills') renderSkills();
    else if (tab === 'board') renderBoard();
    else renderFavs();
  });

  renderSkills();
}
