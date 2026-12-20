import {paperEstimate,paperPortfolio,runEightScenariosShapley,makeSyntheticData} from './quant.js';
import evidence from './research-case.js';
import snapshot from './research-screen.js';

export const data=snapshot, record=evidence;
const cash=x=>Math.round(x*100)/100;
const int=(n,low=0,high=10000000)=>Number.isSafeInteger(n)&&n>=low&&n<=high;
export function limitShares(state,price,cap) {
 if(!Number.isFinite(price)||price<=0||!int(cap,1,1e9))return 0;
 let lo=0,hi=1000000;
 while(lo<hi){
   const mid=Math.ceil((lo+hi)/2);
   try{if(paperEstimate(state,'buy',mid,price).shock<=cap){lo=mid;continue}}catch{}
   hi=mid-1;
 }
 return lo;
}
export const lesson=makeSyntheticData(2401,500).rows;
export function sizeTest(qty,cap,index=299) {
 if(!int(qty,1,1e6)||!int(cap,1,1e9)||!int(index,0,lesson.length-2))throw Error('請填入正整數股數與情境上限。');
 const price=cash(lesson[index].close),p=paperPortfolio([]),max=limitShares(p,price,cap);
 const gross=cash(qty*price),fee=cash(gross*.001),shock=cash(gross*.05);
 return {index,price,qty,cap,max,gross,fee,shock,blocked:qty>max,shortCash:gross+fee>p.balance};
}
export function closeLesson(s,days=1) {
 const checked=sizeTest(s.qty,s.cap,s.index);
 if(checked.blocked||![1,3,5].includes(days)||!lesson[s.index+days]) throw Error('請先核對風險上限與日期。');
 const exit=cash(lesson[s.index+days].close);
 const book=paperPortfolio([{type:'fill',side:'buy',price:checked.price,qty:s.qty}]);
 const sale=paperEstimate(book,'sell',s.qty,exit);
 return {exit,fees:cash(checked.fee+sale.fee),diff:cash(sale.gross-checked.gross),net:sale.realized,days};
}
export function compareRecorded() {
 const runs=record.runs;
 const ok=record.expected.length===8&&runs.every((r,i)=>{
   const e=record.expected[i];
   return r.mask===e.mask&&r.params.lot===e.lot&&Math.abs(r.end-e.end)<.005&&r.trades.length===e.tradeCount&&r.shares===e.shares&&r.blocked===e.blocked&&Math.abs(r.maxDD-e.maxDD)<1e-6;
 });
 return {runs,ok};
}
export function incomePlan({spend,fixed,dividend,buffer,cut=0,interval=3}){
 if(![spend,fixed,dividend,buffer].every(x=>int(x,0,1e8))||!int(cut,0,100)||![1,3,6,12].includes(interval))throw Error('請填入 0 至 1 億元的整數，並檢查減配幅度。');
 let total=0,need=0,below=0;
 const months=Array.from({length:12},(_,i)=>{
  const payout=(i+1)%interval===0?cash(dividend*(100-cut)/100):0;
  const net=cash(fixed+payout-spend);
  total=cash(total+net);need=Math.max(need,-total);
  if(net<0)below++;
  return {month:i+1,payout,net,balance:cash(buffer+total)};
 });
 return {months,total,need,below,short:Math.max(0,cash(need-buffer)),first:months.find(m=>m.balance<0)?.month??null};
}
const fields={本益比:'pe',pe:'pe',營收年增率:'growth',營收年增:'growth',股價:'price',收盤價:'price'};
export function filterQuery(s){
 const parts=s.normalize('NFKC').trim().toLowerCase().replace(/^(幫我)?(找出|找|篩選|篩出|選出)\s*/,'').replace(/的(股票|公司|台股)$/,'').split(/[,;、\n]|(?:而且|以及|並且|且|和)/).map(x=>x.trim()).filter(Boolean);
 if(!parts.length)throw Error('請填寫至少一個條件。');
 const rules=parts.map(part=>{
  const m=/^(本益比|pe|營收年增率?|股價|收盤價)\s*(大於等於|小於等於|至少|至多|超過|高於|低於|大於|小於|>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)\s*([%元倍]?)$/.exec(part);
  if(!m||!Number.isFinite(+m[3]))throw Error('未辨識「'+part+'」，沒有套用這次查詢。試試「本益比低於15，營收年增超過20%」。');
  const field=fields[m[1]];
  if(m[4]&&m[4]!==({pe:'倍',price:'元',growth:'%'})[field])throw Error('請確認單位，本益比用倍、營收年增用 %、股價用元。');
  const op=({大於等於:'>=',至少:'>=',小於等於:'<=',至多:'<=',高於:'>',超過:'>',大於:'>',低於:'<',小於:'<'})[m[2]]||m[2];
  const target=+m[3];
  return {field,op,target,label:({pe:'本益比',price:'股價',growth:'營收年增'})[field]+' '+op+' '+target+({pe:' 倍',price:' 元',growth:'%'})[field]};
 });
 let rows=data.rows.slice();const counts=[];
 for(const {field,op,target} of rules){
  rows=rows.filter(r=>{const x=r[field];return Number.isFinite(x)&&(field==='growth'||x>0)&&({'<':x<target,'>':x>target,'>=':x>=target,'<=':x<=target,'=':x===target})[op]});
  counts.push(rows.length);
 }
 return {rows:rows.sort((a,b)=>a.code.localeCompare(b.code)),rules,counts};
}
