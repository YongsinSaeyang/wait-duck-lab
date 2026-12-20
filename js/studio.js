import {predictIntent} from './intent.js';
import {data,record,filterQuery,compareRecorded,sizeTest,closeLesson,incomePlan,lesson} from './practice.js';
import {renderLineChart} from './charts.js';
const fmt=(x,n=0)=>Number.isFinite(x)?x.toLocaleString('zh-TW',{minimumFractionDigits:n,maximumFractionDigits:n}):'缺值';
const amt=n=>fmt(n,2),sg=n=>(n>0?'+':'')+amt(n);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nav=(r,t,cl='')=>`<button class="btn ${cl}" data-go="${r}">${t}</button>`;
const field=(id,label,val,min=0,max=1e8)=>`<label class="wd-field">${label}<input id="${id}" type="number" value="${val}" min="${min}" max="${max}" step="1"></label>`;
const menu=[['start','研究首頁'],['first','投資新手'],['audit','量化老手'],['income','退休族']];
const example='本益比低於15，營收年增超過20%';
const promptBox=value=>`<form class="wd-search"><input type="search" maxlength="150" aria-label="輸入選股條件" required value="${esc(value)}" placeholder="試試「本益比低於15，營收年增超過20%」"><button class="btn teal">開始查詢</button></form>`;
function title(k,h,p){return `<div class="wd-title"><small>${k}</small><h2>${h}</h2><p>${p}</p></div>`}
function metric(name,num,description=''){return `<div class="wd-k"><small>${name}</small><b>${num}</b><span>${description}</span></div>`}
const copy=(root,ctx,title,text,payload)=>{
 const before=ctx.getJournal().at(-1)?.id;
 ctx.addJournalNote({title,text,payload});
 if(ctx.getJournal().at(-1)?.id===before)return ctx.toast('儲存空間不足，請先匯出筆記。');
 ctx.toast('已存入我的研究筆記。');
 const el=root.querySelector('#save-scenario');
 el.textContent='已儲存，查看筆記';el.onclick=()=>ctx.navigate('journal');
};
export function renderStudio(root,ctx){
 const route=ctx.state.route;
 root.innerHTML=`<div class="studio"><div class="wd-mode"><nav aria-label="選擇研究任務">${menu.map(([r,n])=>`<button data-go="${r}" aria-pressed="${r===route}">${n}</button>`).join('')}</nav><button class="wd-link" data-go="journal">我的研究筆記 ↗</button></div><div id="wd-stage"></div></div>`;
 const stage=root.querySelector('#wd-stage'), $=q=>stage.querySelector(q);
 root.querySelector('.studio').onclick=e=>{
   const btn=e.target.closest('[data-go]');if(btn)ctx.navigate(btn.dataset.go);
 };
 function bindSearch(){
   const form=$('.wd-search'),input=$('.wd-search input');
   const hint=document.createElement('div'); hint.setAttribute('aria-live','polite');form.after(hint);
   const drop=()=>{hint.replaceChildren();hint.className=''};
   input.addEventListener('input',drop);
   form.onsubmit=e=>{
     e.preventDefault();drop();
     const hit=predictIntent(input.value);
     if(hit){
       if($('#wd-results'))$('#wd-results').replaceChildren();
       const [r,label]=menu.find(([v])=>v===hit.route);
       hint.className='wd-match';
       hint.innerHTML='<span>最相近的問題是「'+esc(hit.text)+'？」</span>'+nav(r,'前往'+label+' →','sm teal')+'<small>本機比對 21 句範例。試算採用範例金額，請自行調整。</small>';
       return;
     }
     ctx.state.studioQuery=input.value;
     if(route==='finder')search();else ctx.navigate('finder');
   };

 }
 if(route==='start'){
   stage.innerHTML=`<section class="wd-hero">
    <div><small>WAIT DUCK　 /　台股研究室</small>
    <h2>今天，你想先弄懂什麼？</h2>
    <p>輸入選股條件，或問「退休後生活費夠不夠？」讓等等鴨帶路。</p>
    ${promptBox(example)}
    <div class="wd-meta">本機意圖分類與條件解析　 ·　 ${fmt(data.rows.length)} 家上市一般業　 ·　 ${data.day} 快照</div></div>
    <img src="assets/duck-portrait.svg" alt="抱著研究筆記的等等鴨">
    </section>
    <div class="wd-paths">${[
      ['first','01','投資新手','我買得起，也跌得起嗎？','把跌幅換成金額，試算能接受的股數。','試算第一筆','wizard','七題配置問卷'],
      ['audit','02','量化老手','這個結果重算得出來嗎？','核對 Agent 的原始回答，切換成本與成交單位。','驗證歷史回測','ducklab','多折前推驗證'],
      ['income','03','退休族','錢在哪個月會不夠用？','調整配息週期和金額，找出現金最低點。','檢查生活費','planner','退休與配息月曆']
    ].map(([r,n,name,h,d,a,g,t])=>`<article><small>${n}　${name}</small><h3>${h}</h3><p>${d}</p><div>${nav(r,a+'　→','teal')}${nav(g,t,'ghost')}</div></article>`).join('')}</div>
    <div class="wd-secondary">${nav('aichat','研究對話台')}${nav('treemap','產業熱力圖')}${nav('compare','多檔比較')}${nav('paper','模擬交易室')}${nav('overview','盤前總覽')}${nav('freshness','資料狀態')}</div>`;
   bindSearch();
 }
 function search(){
   const input=$('.wd-search input'),res=$('#wd-results');
   input.oninput=()=>{res.innerHTML='<p class="wd-meta">條件已變動，請重新查詢。</p>'};
   let result;
   try{result=filterQuery(input.value)}catch(err){res.innerHTML=`<p role="alert" class="wd-warning">${esc(err.message)}</p>`;return}
   const {rules,rows,counts}=result;
   res.innerHTML=`<div class="wd-funnel">${metric('一般業快照',fmt(data.rows.length)+' 家','按代號排序') }${rules.map((r,i)=>metric(esc(r.label),fmt(counts[i])+' 家','此步排除 '+fmt((counts[i-1]??data.rows.length)-counts[i])+' 家')).join('')}</div>
   <div class="wd-panel"><div class="wd-row"><h3>符合全部條件的公司</h3><button id="save-scenario" class="btn sm">保存條件</button></div>
   <div class="wd-table"><table><thead><tr><th>公司</th><th>產業</th><th>收盤價（元）</th><th>本益比</th><th>營收年增</th></tr></thead><tbody></tbody></table></div>
   <div class="wd-row" id="wd-paging"><button class="btn sm" id="prev">上一頁</button><span></span><button class="btn sm" id="next">下一頁</button></div></div>
   <p class="wd-meta">價格及本益比取自 ${data.day}，營收年增取自 ${data.month}。缺少比較欄位的公司會排除，個股頁的資料日期可能不同。</p>`;
   let page=0;
   const paint=()=>{
    const hit=rows.slice(page*6,page*6+6);
    $('tbody').innerHTML=hit.length?hit.map(r=>`<tr><td><button class="wd-link" data-code="${esc(r.code)}">${esc(r.code+' '+r.name)} ↗</button></td><td>${esc(r.sector)}</td><td>${amt(r.price)}</td><td>${amt(r.pe)}</td><td>${Number.isFinite(r.growth)?sg(r.growth)+'%':'缺值'}</td></tr>`).join(''):'<tr><td colspan="5">找不到符合全部條件的公司。可調整任一門檻再查詢。</td></tr>';
    $('#prev').disabled=page===0;$('#next').disabled=(page+1)*6>=rows.length;
    $('#wd-paging span').textContent=hit.length?`${page*6+1}–${page*6+hit.length} / ${rows.length}`:'0 家';
    stage.querySelectorAll('[data-code]').forEach(b=>b.onclick=()=>ctx.openInstrument(b.dataset.code));
   };
   $('#prev').onclick=()=>{page--;paint()};$('#next').onclick=()=>{page++;paint()};paint();
   $('#save-scenario').onclick=()=>copy(root,ctx,'選股研究',rules.map(x=>x.label).join('，')+'，符合 '+rows.length+' 家。',{rules,counts,day:data.day,month:data.month});
   input.oninput=()=>{res.innerHTML='<p class="wd-meta">條件已變動，請重新查詢。</p>'};
 }
 if(route==='finder'){
  stage.innerHTML=title('選股研究　 /　固定快照','每個條件篩掉了多少家公司？','可用股價、本益比與營收年增，條件間用逗號分隔。數值由本機規則解析。')+promptBox(ctx.state.studioQuery??example)+`<div id="wd-results" aria-live="polite"></div>${nav('aiscreen','更多選股條件 →')}`;
  bindSearch();search();
 }
 if(route==='first'){
   stage.innerHTML=title('01　 /　投資新手','我買得起，也跌得起嗎？','用 10 萬元練習。先決定跌 5% 時能接受多少損失，再看下一個交易日的結果。')+
    `<div class="wd-split"><section class="wd-panel">
    <div class="wd-row"><h3>第一筆模擬買入</h3><span class="wd-tag">合成日線</span></div>
    <div class="wd-quote">126.29 <small>元 / 股　 02.25</small></div>
    <div class="wd-fields">${field('qty','預計買入（股）',100,1,1000000)}${field('cap','情境上限（元）',500,1,1e9)}</div>
    <label class="wd-field">為什麼想試這一筆？<input type="text" maxlength="120" id="why" placeholder="例如，想知道小漲能不能抵過費用"></label>
    <div id="wd-control"></div>
    <p class="wd-meta">獨立練習，不影響模擬倉。買入費 0.1%、賣出費 0.2% 均為教學假設。</p></section>
    <section class="wd-panel" id="wd-risk" aria-live="polite"></section></div>
    <div class="wd-secondary">${nav('wizard','從七題配置問卷開始')}${nav('paper','進入模擬交易室 →')}</div>`;
   const calc=()=>{
     const ctl=$('#wd-control'),risk=$('#wd-risk');let a;
     try{a=sizeTest($('#qty').valueAsNumber,$('#cap').valueAsNumber)}catch(e){risk.textContent=e.message;ctl.innerHTML='';return}
     const danger=a.shock>a.cap;
     risk.innerHTML=`<div class="wd-row"><h3>下跌 5% 的情境</h3><span class="wd-tag ${a.blocked?'hot':''}">${a.shortCash?'現金不足':danger?'超過上限':'符合設定'}</span></div>
     <div class="wd-amount ${a.blocked?'hot':''}">${amt(a.shock)} <small>元</small></div>
     <div class="wd-meter ${a.blocked?'hot':''}"><div style="width:${Math.min(100,a.shock/a.cap*100)}%"></div></div>
     <div class="wd-row"><span>${fmt(a.qty)} 股 × ${a.price} 元 × 5%</span><b>上限 ${fmt(a.cap)} 元</b></div>
     <div class="wd-call ${a.blocked?'hot':''}">${a.shortCash?'費用加本金超過 10 萬元。':danger?'超過設定 '+amt(a.shock-a.cap)+' 元。':'距離上限還有 '+amt(a.cap-a.shock)+' 元。'}<br>依現金與情境上限，最多可試算 <strong>${fmt(a.max)} 股</strong>。</div>
     <div class="wd-row"><span>買入金額</span><b>${amt(a.gross)} 元</b></div><div class="wd-row"><span>買入費用</span><b>${amt(a.fee)} 元</b></div><p class="wd-meta">情境僅計算持股市值變動，實際跌幅可能更大。</p>`;
     ctl.innerHTML=a.blocked?(a.max?`<button class="btn teal full" id="shrink">改用 ${a.max} 股重算</button>`:'<p class="wd-warning">可先保留現金，這個上限連一股都無法容納。</p>'):'<button class="btn teal full" id="go">核對這筆練習 →</button>';
     if($('#shrink'))$('#shrink').onclick=()=>{$('#qty').value=a.max;calc()};
     if($('#go'))$('#go').onclick=()=>{
       const why=$('#why').value.trim();
       if(why.length<2){ctx.toast('先寫下你想驗證的事。');$('#why').focus();return}
       const dlg=document.createElement('dialog');dlg.className='wd-confirm';
       dlg.innerHTML=`<form method="dialog"><small>等等鴨　 /　模擬確認</small><h2>等等，這筆符合你的計畫嗎？</h2><p>${esc(why)}</p><div class="wd-call">${a.qty} 股 × ${a.price} 元，含費用共 ${amt(a.gross+a.fee)} 元。<br>跌 5% 時市值減少 ${amt(a.shock)} 元，上限 ${fmt(a.cap)} 元。</div><label><input type="checkbox"> 我已看過金額與風險</label><div class="wd-row"><button class="btn" value="cancel">取消</button><button id="unlock" class="btn teal" disabled type="button">等 3 秒</button></div></form>`;
       stage.append(dlg);const start=performance.now(),go=$('#unlock');
       const guard=()=>{const t=performance.now()-start;go.disabled=t<3000||t>=30000||!$('dialog input').checked;go.textContent=t>=30000?'已逾時，請取消重試':t<3000?'等 '+Math.ceil((3000-t)/1000)+' 秒':'確認並看隔日結果';return !go.disabled};
       const tick=setInterval(guard,150);$('dialog input').onchange=guard;
       ctx.onLeave=()=>{clearInterval(tick);dlg.remove()};dlg.onclose=()=>{clearInterval(tick);dlg.remove()};
       go.onclick=()=>{if(!guard())return;clearInterval(tick);dlg.close();review(a,why,1)};
       dlg.showModal();
     };
   };
   function review(a,why,d){
    const c=closeLesson(a,d);
    stage.innerHTML=title('01　 /　模擬復盤',c.net<0&&c.diff>0?'股價漲了，為什麼還是虧錢？':'扣掉買賣費用，還剩下多少？','用同一筆合成資料，對照不同持有天數。這些數字只用於練習。')+
      `<div class="wd-split"><div class="wd-panel"><h3>${fmt(a.qty)} 股，持有 ${d} 個交易日</h3><div class="wd-amount">${sg(c.net)} <small>元淨損益</small></div>
      <div class="wd-row"><span>買入與賣出價格</span><b>${amt(a.price)} ／ ${amt(c.exit)}</b></div><div class="wd-row"><span>價差合計</span><b>${sg(c.diff)} 元</b></div><div class="wd-row"><span>兩次費用</span><b>−${amt(c.fees)} 元</b></div>
      <div class="wd-call">${esc(why)}</div><button class="btn teal" id="save-scenario">存入研究筆記</button></div>
      <div class="wd-panel"><div class="wd-row"><h3>持有時間比較</h3><span class="wd-tag">合成練習</span></div><div id="first-chart"></div><div class="wd-secondary">${[1,3,5].map(x=>`<button class="btn ${x===d?'teal':''}" data-d="${x}">${x} 日後</button>`).join('')}</div><p class="wd-meta">按各期最後一日收盤價試算賣出。延長觀察期，結果可能改變。</p></div></div><div class="wd-secondary">${nav('first','重做練習')}${nav('paper','進入模擬交易室')}</div>`;
    const series=lesson.slice(a.index,a.index+d+1);
    renderLineChart($('#first-chart'),[{color:'#448578',fill:true,values:series.map(r=>({date:r.date.slice(5),value:+r.close.toFixed(2)}))}],{height:268,formatY:amt});
    stage.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>review(a,why,+b.dataset.d));
    $('#save-scenario').onclick=()=>copy(root,ctx,'合成練習，持有 '+d+' 日',why+'。價差 '+sg(c.diff)+' 元，扣費後 '+sg(c.net)+' 元。',{...a,...c,seed:2401});
   }
   $('#qty').oninput=$('#cap').oninput=calc;calc();
 }


 if(route==='audit'){
   const {runs,ok}=compareRecorded();
   stage.innerHTML=title('02　 /　量化老手','同一段行情，成交單位差在哪裡？','0050 歷史快照，2026/07/01 至 10/30。前 60 日建立均線，後 22 日檢驗。')+
    `<section class="wd-panel"><div class="wd-row"><h3>10 萬元本金，20 / 60 日均線</h3><span class="wd-tag ${ok?'':'hot'}">${ok?'8 組結果與原紀錄相符':'重算有差異，請查核'}</span></div>
     <div class="wd-choices"><div class="tabs" id="lot"><button data-lot="1000">1,000 股</button><button data-lot="1">1 股</button></div>
     <label><input id="fee" type="checkbox" checked> 費用 0.1%</label><label><input id="slip" type="checkbox" checked> 滑價 0.05%</label><button class="btn sm" id="save-scenario">存入筆記</button></div>
     <div id="readout" aria-live="polite"></div></section>
    <details class="wd-panel" id="trace"><summary>查看 Agent 教學案例與 4 次工具呼叫</summary>
    <p class="wd-meta">2026/11/01 的既有紀錄，使用 OpenAI ${esc(record.model)} 與永豐歷史日線。切換先前驗算的八組彙總結果。自訂參數請到研究工作台使用合成行情。</p>
    <h3>當時的提問</h3><p>${esc(record.prompt)}</p><div class="wd-tools">${record.tools.map(x=>`<code>${x.ok?'✓':'×'} ${esc(x.name)}</code>`).join('')}</div>
    <h3>模型回答</h3><p>${esc(record.answer).replaceAll('\n','<br>')}</p></details>
    <div class="wd-secondary">${nav('ducklab','切換至合成資料前推驗證 →')}${nav('finder','條件選股')}</div>`;
   let big=false;
   function render(){
     const r=runs[(big?4:0)+($('#fee').checked?1:0)+($('#slip').checked?2:0)];
     stage.querySelectorAll('[data-lot]').forEach(b=>{b.classList.toggle('on',+b.dataset.lot===r.params.lot);b.setAttribute('aria-pressed',+b.dataset.lot===r.params.lot)});
     $('#readout').innerHTML=`<div class="wd-funnel">${metric('期末資產',amt(r.end)+' 元')}${metric('報酬率',r.trades.length?sg(r.returnPct)+'%':'未進場')}${metric('成交筆數',r.trades.length+' 筆')}${metric('最大回撤',r.trades.length?amt(r.maxDD)+'%':'未持有')}</div>
     <div id="eq"></div><div class="wd-call">${r.trades.length?`09/24 按開盤價計入設定的滑價，買入 ${r.shares} 股，期末仍持有。與同條件買進持有的進場日相同。`:`${r.blocked} 天有持有訊號，現金都不足以買一個單位。整段持有現金，請切換到 1 股比較。`}</div>
     <p class="wd-meta">前日收盤形成訊號，次日開盤試算。每次只改一項，核對成本或單位造成的差異。未含配息、分割、最低費用及實盤撮合。</p>`;
     renderLineChart($('#eq'),[{color:'#398173',fill:true,values:r.curve.map(x=>({date:x.date.slice(5),value:x.equity}))}],{height:131,lower:87000,upper:104000});
     $('#save-scenario').textContent='存入筆記';
     $('#save-scenario').onclick=()=>copy(root,ctx,'0050 歷史重播',r.params.lot+' 股單位，成交 '+r.trades.length+' 筆，期末 '+amt(r.end)+' 元。',{params:r.params,source:'永豐 0050 歷史日線 2026/07/01–10/30',end:r.end});
   }
   stage.querySelectorAll('[data-lot]').forEach(b=>b.onclick=()=>{big=+b.dataset.lot===1000;render()});
   $('#fee').onchange=$('#slip').onchange=render;render();
 }
 if(route==='income'){
   stage.innerHTML=title('03　 /　退休族','全年剛好夠，哪個月會缺錢？','把每月生活費和固定收入分開填，再試試配息減少時，手上現金可以撐多久。')+
   `<div class="wd-split money"><div class="wd-panel">
    <div class="wd-row"><h3>生活費試算</h3><span class="wd-tag">假設金額，元</span></div>
    <div class="wd-fields">${field('spend','每月生活費',30000)}${field('fixed','每月固定收入',22000)}${field('buffer','期初現金',10000)}${field('dividend','每次預計配息',24000)}</div>
    <label class="wd-field">領息週期<select id="interval"><option value="1">每月</option><option selected value="3">每季末</option><option value="6">半年末</option><option value="12">年末</option></select></label>
    <label class="wd-field">假設配息減少 <b id="cut-label">0%</b><input type="range" id="cut" min="0" max="100" step="5" value="0"></label>
    <div class="wd-row"><button class="btn sm" id="stress">試算減配 30%</button><button class="btn teal sm" id="save-scenario">存入筆記</button></div>
    </div><section class="wd-panel" id="income-result" aria-live="polite"></section></div>
    <div class="wd-secondary">${nav('planner','長期複利與配息月曆 →')}${nav('etf','ETF 資料')}${nav('finder','條件選股')}</div>`;
   function calc(){
     const p=Object.fromEntries(['spend','fixed','dividend','buffer','cut'].map(k=>[k,$('#'+k).valueAsNumber]));
     p.interval=+$('#interval').value;$('#cut-label').textContent=p.cut+'%';
     const r=$('#income-result'),save=$('#save-scenario');
     let z;try{z=incomePlan(p)}catch(e){r.textContent=e.message;save.disabled=true;return}
     save.disabled=false;save.textContent='存入筆記';
     const max=Math.max(1,...z.months.map(m=>Math.abs(m.balance)));
     const line=z.first?`${z.first} 月首次出現缺口`:'全年每月底都有足夠現金';
     r.innerHTML=`<div class="wd-row"><h3>${line}</h3><span class="wd-tag ${z.short?'hot':''}">${p.cut?'減配 '+p.cut+'%':'原先假設'}</span></div>
     <div class="wd-amount ${z.short?'hot':''}">${fmt(z.short,z.short%1?2:0)} <small>元最大缺口</small></div>
     <p class="wd-meta">各月底現金餘額（元）　粉紅色代表不足</p>
     <div class="wd-balances">${z.months.map(m=>`<button aria-label="${m.month} 月餘額 ${amt(m.balance)} 元" data-m="${m.month}" class="${m.balance<0?'wd-neg':''}"><span style="height:${Math.max(1,Math.abs(m.balance)/max*47)}%"></span><b>${m.month}</b></button>`).join('')}</div><div class="wd-meta" id="which"></div>
     <div class="wd-call">全年收支淨額 <b>${sg(z.total)} 元</b>。若要每個月底都足夠，期初至少需要 <b>${amt(z.need)} 元</b>。</div>
     <p class="wd-meta">假設各期月底收到配息，再結算當月支出。未計稅、物價與資產價格變動，配息金額可自行調整。</p>`;
     const select=k=>{const m=z.months[k-1];$('#which').textContent=`${k} 月領息 ${amt(m.payout)} 元，月底餘額 ${amt(m.balance)} 元。`;r.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('sel',+b.dataset.m===k))};
     r.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>select(+b.dataset.m));select(z.months.find(m=>m.balance===Math.min(...z.months.map(x=>x.balance))).month);
     save.onclick=()=>copy(root,ctx,'退休現金流試算',`減配 ${p.cut}%，${line}。全年收支 ${sg(z.total)} 元，最大缺口 ${amt(z.short)} 元。`,p);
   }
   stage.querySelectorAll('input,select').forEach(x=>x.oninput=calc);
   $('#stress').onclick=()=>{$('#cut').value=+$('#cut').value===30?0:30;calc()};
   $('#cut').addEventListener('input',label);$('#stress').addEventListener('click',label);
   function label(){$('#stress').textContent=+$('#cut').value===30?'恢復原先假設':'試算減配 30%'}
   calc();
 }
}
