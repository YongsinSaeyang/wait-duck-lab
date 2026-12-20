// Local one-nearest-neighbour intent routing. No investment advice or numeric inference.
const examples={
 first:['我是新手，想買第一筆','手上現金夠買幾股','跌百分之五會損失多少','買股票要算哪些成本','我想先模擬買入','我能接受多少虧損','交易費用會吃掉報酬嗎'],
 audit:['我想比較策略回測結果','怎麼確認模型有算對','為什麼回測沒有成交','想驗證均線策略','比較滑價和手續費','交易單位會影響績效嗎','想看 Agent 工具紀錄'],
 income:['退休後每月生活費夠嗎','季配息可不可以支應開銷','現金流有缺口怎麼辦','退休金每個月夠不夠用','如果減配要準備多少現金','每月固定收入和支出','哪個月領不到配息']
};
const terms=s=>{
 const x=s.normalize('NFKC').toLowerCase().replace(/[^\p{L}]/gu,'');
 return [...new Set(Array.from({length:Math.max(0,x.length-1)},(_,i)=>x.slice(i,i+2)))];
};
const docs=Object.entries(examples).flatMap(([route,list])=>list.map(text=>({route,text,words:terms(text)})));
const df=new Map();
for(const d of docs) for(const t of d.words)df.set(t,(df.get(t)||0)+1);
const w=t=>Math.log(1+(docs.length+1)/((df.get(t)||0)+1))**2;
const total=words=>words.reduce((a,b)=>a+w(b),0);
export function predictIntent(text){
 // A financial filter, unverified promise or ambiguous request must not silently turn into a different task.
 if(/本益比|營收|股價|收盤價|[<>＝=]|保證|一定漲|必賺|穩賺|\bpe\b/i.test(text))return null;
 const q=terms(text);if(!q.length)return null;
 const scores=docs.map(d=>{
   const hits=q.filter(t=>d.words.includes(t));
   return {route:d.route,text:d.text,score:total(hits)/Math.sqrt(total(d.words)*total(q)),hits};
 }).sort((a,b)=>b.score-a.score);
 const best=scores[0],second=scores.find(d=>d.route!==best.route);
 if(best.score<.21||best.score-second.score<.047||best.hits.length<2)return null;
 return best;
}
