// No credentials, remote API, or upload of user input.
const bases=['https://cdn.jsdelivr.net/pyodide/v0.28.3/full/','https://unpkg.com/pyodide@0.28.3/'];
let boot,seq=0;const waiting=new Map();
const msg=s=>{const p=document.querySelector('#loading-local');if(p){p.textContent=s;p.hidden=!s;}};
function connect(base){
 return new Promise((resolve,reject)=>{
  const w=new Worker(new URL('./runtime.js',import.meta.url));
  let up=false;
  const timeout=setTimeout(fail,42000);
  function fail(){
    clearTimeout(timeout);w.terminate();
    if(up){boot=null;for(const {reject} of waiting.values())reject(Error('運算服務中斷，請重試'));waiting.clear()}
    reject(Error('無法載入運算元件'));
  }
  w.onerror=fail;
  w.onmessage=({data})=>{
    if(data.ready){up=true;clearTimeout(timeout);resolve(w);return}
    if(!up)return fail();
    const p=waiting.get(data.id);if(!p)return;
    waiting.delete(data.id);
    if(data.error)p.reject(Error(data.error));else p.resolve(data.result);
  };
  w.postMessage({base});
 });
}
async function start(){
 for(let i=0;i<bases.length;i++){
   msg(i?'正切換備用下載位置…':'首次開啟需下載運算元件，這段時間可先做入門練習。');
   try{const worker=await connect(bases[i]);msg('');return worker}catch{}
 }
 boot=null;
 msg('載入失敗，請確認網路後再按「重算」。');
 throw Error('運算元件下載失敗。請確認網路或切換瀏覽器後重新整理。');
}
export async function request(url,body){
 if(!url.startsWith('/api/'))throw Error('找不到這項操作');
 const w=await(boot??=start());
 return new Promise((resolve,reject)=>{const id=++seq;waiting.set(id,{resolve,reject});w.postMessage({id,url,body})});
}
