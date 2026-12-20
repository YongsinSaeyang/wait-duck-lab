// Wait Duck • browser worker. Only bundled teaching data and modules.
let route;
self.onmessage=async ({data:{id,base,url,body}})=>{
 try{
  if(base){
   importScripts(base+'pyodide.js');
   const py=await loadPyodide({indexURL:base});
   const fs=py.FS;
   for(const d of ['core','data'])fs.mkdir('/'+d);
   await Promise.all(['core/router.py','core/data_engine.py','core/iwencai_features.py','core/fugle_features.py','data/financials.json','data/radar.json'].map(async file=>{
    const res=await fetch('../'+file,{cache:'no-cache'});
    if(!res.ok) throw new Error(file);
    fs.writeFile('/'+file,new Uint8Array(await res.arrayBuffer()));
   }));
   py.runPython("import sys; sys.path.insert(0, '/core'); from router import handle");
   route=py.globals.get('handle');
   postMessage({ready:true});
   return;
  }
  const result=JSON.parse(route(JSON.stringify([url,body??null])));
  postMessage({id,result});
 }catch(e){console.error(e);postMessage({id,error:base?'載入失敗':'這組條件無法計算，請確認輸入或換一個代號。'})}
};
