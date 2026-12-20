/**
 * 等等鴨 V4｜透明稽核、方法論與新手使用說明、個人設定模組
 */
import { KL_OVERLAYS, KL_SUBPANES } from './charts.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ===================== 1. 資料新鮮度與官方稽核 (Freshness & Audit) ===================== */

export async function renderFreshness(root,ctx){
 const d=await ctx.getApi('/api/freshness');
 const rows=d.auditRows;
 root.innerHTML=`
 <div class="page-hero"><div><div class="eyebrow">DATA / 01</div><h2>資料狀態與快照核對</h2>
 <p>把隨站附上的收盤價和程式讀入的數字逐筆比對。外部行情不會隨網頁更新，缺值另列。</p></div>
 <button class="btn teal" id="fresh-again">重新核對</button></div>
 <div class="kpi-strip">
 ${[['資料筆數',d.totalCount],['數值一致',d.freshCount],['缺值',d.missing],['差異',d.totalCount-d.freshCount-d.missing]].map(([k,v])=>`<div class="kpi"><label>${k}</label><strong>${v}</strong></div>`).join('')}</div>
 <section class="card" style="margin-block:18px"><h3>資料內容與範圍</h3><div style="overflow:auto"><table><thead><tr><th>項目</th><th>期間</th><th>筆數</th><th>用途與限制</th></tr></thead>
 <tbody>${d.items.map(([label,date,n,note])=>`<tr><td>${label}</td><td>${date}</td><td>${n??'—'}</td><td style="white-space:normal;min-width:200px">${note}</td></tr>`).join('')}</tbody></table></div></section>
 <section class="card"><div class="card-head"><h3>抽查收盤價與所有差異</h3><span class="card-sub">核對時間 ${d.now}</span></div>
 <div style="overflow:auto"><table><thead><tr><th>標的</th><th>快照</th><th>讀入值</th><th>結果</th></tr></thead>
 <tbody>${rows.map(r=>`<tr><td><a class="stock-link" href="#instrument/${r.code}">${esc(r.code+' '+r.name)}</a></td><td>${r.raw??'—'}</td><td>${r.display??'—'}</td><td>${r.status}</td></tr>`).join('')}</tbody></table></div></section>
 <section class="card" style="margin-top:18px"><h3>自行比對另一份收盤價</h3>
 <p>貼上股票代號與收盤價，每行一檔，用逗號或 Tab 隔開。請使用相同交易日的資料。</p>
 <textarea id="compare-raw" rows="4" style="width:100%" placeholder="2330,1000"></textarea><button id="compare-load" class="btn sm">帶入範例</button> <button id="compare-check" class="btn teal">比對</button>
 <pre id="compare-result" role="status" style="white-space:pre-wrap"></pre></section>`;
 root.querySelector('#fresh-again').onclick=()=>ctx.syncLiveData();
 const box=root.querySelector('#compare-raw');
 root.querySelector('#compare-load').onclick=()=>{box.value=rows.slice(0,3).map((r,i)=>r.code+','+(r.raw+(i===1?1:0))).join('\n')};
 root.querySelector('#compare-check').onclick=async()=>{
  const {data}=await import('./practice.js');
  const ref=new Map(data.rows.map(r=>[r.code,r.price]));
  root.querySelector('#compare-result').textContent=box.value.trim().split(/\n/).slice(0,1100).map((line,i)=>{
   const parts=line.trim().split(/[，,\t]/).map(x=>x.trim()),[code,n]=parts;
   if(parts.length!==2||!/^\d+(\.\d+)?$/.test(n))return '第 '+(i+1)+' 行格式有誤';
   const price=ref.get(code);
   if(price==null)return code+' 未收錄或價格缺漏';
   return code+'　快照 '+price+'　輸入 '+n+'　'+(Math.abs(+n-price)<0.000001?'一致':'差異 '+(+n-price).toFixed(2));
  }).join('\n');
 };
}


/* ===================== 2. 方法論、風險聲明與新手說明 (Method & Guide) ===================== */

export function renderMethod(root, ctx) {
  let tab = 'method';
  const glossary = [
    ['股債比（Asset Allocation）', '把資金分配在「追求成長的股票」與「降低波動的債券／現金」之間。研究顯示，長期投資組合的波動與風險 80% 以上由股債比決定。'],
    ['批次入場（Tranche Entry）', '把預計投入的資金拆成 3–5 批，搭配「拉回觸發價」與「時間保底日」進場，既避免一次買在高點，也避免一路觀望空手踏空。'],
    ['評級 甲／乙／丙', '依 12 項量化條件總分分級：85 分以上為「甲」、75–84 為「乙」、65–74 為「丙（觀察）」。評級代表規則強度，不保證獲利。'],
    ['R（風險單位）', '進場價到停損價的距離。+1R 代表賺 1 倍風險金額、−1R 代表觸及停損。以 R 衡量可跨股價公平比較績效。'],
    ['ATR（平均真實波幅）', '衡量一檔股票近期每天平均波動多少元，用來設定科學化停損距離與判斷是否追高（距 20MA 超過 3 ATR 擋下）。'],
    ['ADX / RSI / 量比', 'ADX 衡量趨勢強度（不分漲跌）；RSI(0–100) 觀察短線超買超賣；量比是今日量與近 20 日均量的比值。'],
    ['影子追蹤（Shadow Tracking）', '不只看買進的股票，更把被規則擋下的候選與隨機對照組一起追蹤結果，用數據檢驗濾網到底有沒有用。'],
    ['Shapley 差異分攤', '把交易手續費、滑價與 1 股／1000 股門檻 3 項因素換 6 種順序加入再平均，拆解真實報酬差距來源。'],
  ];

  root.innerHTML = `
    <div class="page-hero">
      <div>
        <div class="eyebrow">METHODOLOGY, RISK DISCLOSURE & BEGINNER GUIDE</div>
        <h2>規則公開、結果可驗證</h2>
        <p>所有訊號、新手配置公式、風控門檻與績效計算完全透明公開。本站僅為教育與研究輔助工具，不構成任何投資建議或下單邀約。</p>
      </div>
      <div class="tabs" id="md-tabs">
        <button class="on" data-mt="method">方法論與風控</button>
        <button data-mt="guide">新手三分鐘上手</button>
        <button data-mt="glossary">量化名詞辭典</button>
      </div>
    </div>
    <div id="md-body"></div>
  `;

  const draw = () => {
    const body = root.querySelector('#md-body');
    if (tab === 'method') {
      body.innerHTML = `
        <div class="warn-box" style="margin-bottom:16px">
          ⚠️ <b>風險與研究聲明：</b>本平台所有量化訊號、新手配置問卷藍圖與歷史回測皆為規則式確定性運算結果，僅供研究與學習使用，不代表未來績效，亦不提供實際券商送單功能。投資前請自行評估財務狀況與風險承受能力。
        </div>
        <div class="grid g-2">
          <section class="card">
            <div class="card-head"><h3>⚙️ 量化波段訊號 6 大步驟</h3></div>
            <ol style="padding-left:18px;font-size:13px;line-height:1.95;color:var(--ink-2)">
              <li><b>流動性股票池：</b>過濾日成交值偏低標的，排除處置股與全額交割股。</li>
              <li><b>12 因子技術面計分：</b>涵蓋均線多頭排列、週線趨勢共振、MACD、ADX ≥ 18、健康 RSI 區間、KD 偏多、量比擴張與基本面支撐。</li>
              <li><b>追高防護濾網：</b>股價距離 20 日均線超過 3 倍 ATR、或單日接近漲停者一律攔截不發訊號。</li>
              <li><b>籌碼與基本面加權：</b>結合證交所月營收年增、營收加速、營業利益率、估值與三大法人籌碼。</li>
              <li><b>大盤環境評分：</b>綜合趨勢、廣度、動能、資金、VIX 波動 5 因子（0–100 分），空頭環境主動收縮倉位或拉長分批。</li>
              <li><b>2% / 6% 風控紀律：</b>單筆停損控制在總資金 2% 內；全部未平倉同時停損風險上限 6%，達目標 1 (1.6R) 上移停損保護。</li>
            </ol>
          </section>
          <section class="card">
            <div class="card-head"><h3>🧭 新手投資配置問卷 4 階段公式</h3></div>
            <ol style="padding-left:18px;font-size:13px;line-height:1.95;color:var(--ink-2)">
              <li><b>股債與現金比：</b>以投資年限、人生階段、最大心理回撤上限、緊急預備金與目前市場情緒透明推導，並開放滑桿即時壓力試算。</li>
              <li><b>核心＋衛星選股：</b>核心採低費率市值型與低波高息 ETF + 防禦美債／投等債 ETF；衛星由證交所 1,053+ 檔真實基本面與量化訊號挑出。</li>
              <li><b>波動度反比倉位：</b>較穩健資產權重較高、高波動個股權重受限（個股上限 15%），並試算大盤 -15% 與單股 -20% 壓力情境。</li>
              <li><b>雙軌批次入場：</b>結合「拉回觸發價（可一鍵設到價提醒）」與「時間保底日」，徹底解決新手怕買高又怕踏空的兩難。</li>
            </ol>
          </section>
        </div>
      `;
    } else if (tab === 'guide') {
      body.innerHTML = `
        <section class="card">
          <div class="card-head"><h3>🦆 三分鐘上手等等鴨 V6</h3></div>
          <div class="grid g-2">
            <div class="card soft"><b>1. 如果你是投資新手</b><p class="card-sub" style="margin-top:6px;line-height:1.8">直接點左側最上方「🧭 新手投資配置問卷」，回答 7 題白話問題，30 秒產出股債比、標的清單、倉位與分批進場表，再點「一鍵建立到價提醒」與「帶入模擬倉練習」。</p></div>
            <div class="card soft"><b>2. 每天開盤前看什麼</b><p class="card-sub" style="margin-top:6px;line-height:1.8">打開「🏠 盤前總覽」看大盤環境分、市場情緒、三大法人與全球指數，再看「📰 每日盤前報告」與「⚡ 今日量化訊號」。</p></div>
            <div class="card soft"><b>3. 想深度研究一檔股票</b><p class="card-sub" style="margin-top:6px;line-height:1.8">按快捷鍵 <b>Ctrl + K</b> 輸入代號或公司名，進入「📈 個股深度研究」切換日／週／月 K、疊加布林通道與 11 種副圖，並核對證交所財報與同業表現。</p></div>
            <div class="card soft"><b>4. 下單前先練三秒冷靜</b><p class="card-sub" style="margin-top:6px;line-height:1.8">到「🦆 等等鴨模擬交易室」輸入想買的股數與理由，檢核跌 5% 是否超出承受上限、冷靜等 3 秒再確認，養成寫交易筆記的紀律。</p></div>
          </div>
        </section>
      `;
    } else {
      body.innerHTML = `<section class="card">
        <div class="card-head"><h3>📖 量化與資產配置白話辭典</h3></div>
        <div class="tbl-wrap"><table>
          <thead><tr><th class="tl" style="width:220px">名詞</th><th class="tl">白話解釋</th></tr></thead>
          <tbody>
            ${glossary.map(([k, v]) => `<tr><td class="tl"><b>${esc(k)}</b></td><td class="tl" style="white-space:normal;line-height:1.75">${esc(v)}</td></tr>`).join('')}
          </tbody>
        </table></div>
      </section>`;
    }
  };
  draw();
  root.querySelectorAll('#md-tabs button').forEach(b => b.onclick = () => {
    tab = b.dataset.mt;
    root.querySelectorAll('#md-tabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
}

/* ===================== 3. 個人設定 (Settings — 主題、漲跌配色、密度、K線偏好) ===================== */

export function renderSettings(root, ctx) {
  const draw = () => {
    const p = ctx.getPrefs();
    const kp = ctx.getKlinePrefs();
    const optGroup = (key, cur, items) => `<div class="st-opts">${items.map(([v, l, sub]) => `
      <button type="button" class="st-opt ${cur === v ? 'on' : ''}" data-pref="${key}" data-val="${v}">
        <b>${l}</b>${sub ? `<small>${sub}</small>` : ''}
      </button>`).join('')}</div>`;

    root.innerHTML = `
      <div class="page-hero">
        <div>
          <div class="eyebrow">PERSONAL PREFERENCES</div>
          <h2>個人設定</h2>
          <p>所有顯示偏好與 K 線預設指標即時套用並自動保存在本機瀏覽器中。</p>
        </div>
      </div>

      <div class="grid g-12">
        <section class="card c-7" style="display:grid;gap:20px">
          <div>
            <h3 style="margin:0 0 8px">🎨 外觀主題</h3>
            ${optGroup('theme', p.theme, [['light', '等等鴨暖奶油（淺色）', '柔和護眼、白天閱讀最舒適'], ['dark', '深夜研究模式（深色）', '溫潤炭黑低眩光，適合夜間復盤']])}
          </div>
          <div>
            <h3 style="margin:0 0 8px">📊 漲跌配色習慣</h3>
            ${optGroup('color', p.color, [['tw', '台股慣例（紅漲綠跌）', '玫瑰紅上漲、松葉綠下跌'], ['us', '歐美慣例（綠漲紅跌）', '松葉綠上漲、玫瑰紅下跌']])}
          </div>
          <div>
            <h3 style="margin:0 0 8px">📏 介面資訊密度</h3>
            ${optGroup('density', p.density, [['normal', '舒適（預設）', '寬裕留白與清晰卡片間距'], ['compact', '緊湊終端', '單頁顯示更多數據與表格列']])}
          </div>
          <div>
            <h3 style="margin:0 0 8px">🕯️ 個股 K 線預設疊圖</h3>
            <div class="chip-group">
              ${KL_OVERLAYS.map(([k, l]) => `<button class="chip-btn ${kp.ovs.includes(k) ? 'on' : ''}" data-kov="${k}">${l}</button>`).join('')}
            </div>
          </div>
          <div>
            <h3 style="margin:0 0 8px">📉 個股 K 線預設副圖（最多 3 個）</h3>
            <div class="chip-group">
              ${KL_SUBPANES.map(([k, l]) => `<button class="chip-btn ${kp.subs.includes(k) ? 'on' : ''}" data-ksub="${k}">${l}</button>`).join('')}
            </div>
          </div>
        </section>

        <section class="card c-5">
          <div class="card-head"><h3>👀 即時配色預覽</h3></div>
          <div style="display:grid;gap:10px">
            <div class="card soft" style="padding:12px 14px;display:flex;justify-content:space-between"><b>台積電 2330</b><b class="up">▲ +35.00 (+1.67%)</b></div>
            <div class="card soft" style="padding:12px 14px;display:flex;justify-content:space-between"><b>南亞科 2408</b><b class="down">▼ −18.50 (−8.98%)</b></div>
            <div class="card soft" style="padding:12px 14px;display:flex;justify-content:space-between"><b>中華電 2412</b><b class="flat">— 0.00 (0.00%)</b></div>
          </div>
          <div class="insight" style="margin-top:14px">
            目前設定：<b>${p.theme === 'dark' ? '深夜模式' : '暖奶油淺色'}</b> · <b>${p.color === 'tw' ? '台股紅漲綠跌' : '歐美綠漲紅跌'}</b> · <b>${p.density === 'compact' ? '緊湊' : '舒適'}</b>。
          </div>
        </section>
      </div>
    `;

    root.querySelectorAll('[data-pref]').forEach(b => b.onclick = () => {
      ctx.setPref(b.dataset.pref, b.dataset.val);
      draw();
    });
    root.querySelectorAll('[data-kov]').forEach(b => b.onclick = () => {
      const k = b.dataset.kov, i = kp.ovs.indexOf(k);
      if (i >= 0) kp.ovs.splice(i, 1); else kp.ovs.push(k);
      ctx.saveKlinePrefs(kp); draw();
    });
    root.querySelectorAll('[data-ksub]').forEach(b => b.onclick = () => {
      const k = b.dataset.ksub, i = kp.subs.indexOf(k);
      if (i >= 0) kp.subs.splice(i, 1);
      else if (kp.subs.length < 3) kp.subs.push(k);
      else ctx.toast('副圖最多同時開啟 3 個，請先取消一個！');
      ctx.saveKlinePrefs(kp); draw();
    });
  };
  draw();
}
