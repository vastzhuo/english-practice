const C='ep-v64',F=['./','index.html','app.js?v=64','drive.js?v=64','my-words.js?v=64','my-words-ui.js?v=64','voice-check.js?v=64','words.js?v=64','synonyms.js?v=64','pte.js?v=64','pte-rs.js?v=64','pte-read.js?v=64','pte-logic.js?v=64','pte-write-eval.js?v=64','pte-speak-eval.js?v=64','pte-we.js?v=64','pte-sst.js?v=64','pte-ra.js?v=64','pte-di.js?v=64','pte-swt.js?v=64','pte-templates.js?v=64','study-plan.js?v=64','study-plan-ui.js?v=64','pte-spelling.js?v=64','pte-sgd.js?v=64','pte-app.js?v=64','pte-we-ui.js?v=64','pte-sst-ui.js?v=64','pte-speak-ui.js?v=64','pte-speak-bank.js?v=64','pte-mock.js?v=64','study-ui.js?v=64','grammar.js?v=64','grammar-ui.js?v=64','style.css?v=64','manifest.json','icon-192.png','icon-512.png','icon-180.png','data/my-words.json','data/my-words-audio.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting()});
// Audio and byte-range requests are network-only. An <audio> element asks for
// ranges, the server answers 206 Partial Content, and Cache.put() rejects a 206
// (the old code left that rejection unhandled). A cache fallback could then hand
// the player a truncated body, which is a silent dead player, so never cache or
// match media; offline gets an explicit 504 instead of a broken response.
const MEDIA=/\.(?:mp3|m4a|aac|wav|ogg|oga|opus|flac|mp4|m4v|webm|mov)(?:$|[?#])/i;
const offline=()=>new Response('',{status:504,statusText:'Offline'});
function remember(event,request,response){
  let putting;
  try{
    const copy=response.clone();
    putting=caches.open(C).then(c=>c.put(request,copy)).catch(()=>{});
  }catch(err){putting=Promise.resolve()}
  if(event.waitUntil){try{event.waitUntil(putting)}catch(err){}}
}
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(!req||req.method!=='GET')return;
  let url='';
  try{url=String(req.url||'')}catch(err){}
  const ranged=!!(req.headers&&typeof req.headers.get==='function'&&req.headers.get('range'));
  if(ranged||MEDIA.test(url)){
    e.respondWith(fetch(req).then(r=>r||offline()).catch(()=>offline()));
    return;
  }
  e.respondWith(fetch(req,{cache:'no-cache'}).then(r=>{
    // Only a complete 200 is cacheable; 206 and any non-ok response go straight back.
    if(r&&r.ok&&r.status===200)remember(e,req,r);
    return r;
  }).catch(()=>caches.match(req).then(hit=>hit||offline())));
});
