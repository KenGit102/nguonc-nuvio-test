import http from 'node:http';
const PORT = Number(process.env.PORT || 7001);
const API = 'https://phim.nguonc.com/api';
const UA = 'Mozilla/5.0 (Mozilla compatible; VietStreamTest/0.1)';
const manifest = { id:'community.kengit102.nguonc.test', version:'0.1.0', name:'NguonC Direct Test', description:'Thử nghiệm phát luồng trực tiếp NguonC; không trả trang embed.', types:['movie','series'], idPrefixes:['tt'], resources:[{name:'stream',types:['movie','series'],idPrefixes:['tt']}], catalogs:[] };
async function getJson(url) { const r=await fetch(url,{headers:{'User-Agent':UA},signal:AbortSignal.timeout(8500)}); if(!r.ok)throw Error('HTTP '+r.status);return r.json(); }
async function getText(url,ref) {const r=await fetch(url,{headers:{'User-Agent':UA,Referer:ref},signal:AbortSignal.timeout(8500)});if(!r.ok)throw Error('HTTP '+r.status);return r.text();}
function normalize(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]/g,'');}
function validUrl(s){try{let u=new URL(s);return /^https?:$/.test(u.protocol)&&!/(\/embed|\/watch|\.html?($|\?))/i.test(u.pathname)?u.href:null;}catch{return null;}}
function directHls(s){const u=validUrl(s);return u && /\.m3u8(?:[?#]|$)/i.test(u)?u:null;}
async function resolveEmbed(embed){
 if(!/^https?:\/\//i.test(String(embed||'')))return null;
 try{
  const html=await getText(embed,'https://phim.nguonc.com/');
  console.log(
  '[STREAMC DEBUG]',
  'HTML length:',
  html.length,
  'Has M3U8:',
  html.includes('.m3u8'),
  'Has data-obf:',
  html.includes('data-obf')
);
  
console.log('[STREAMC CHECK]', {
  packed: html.includes('eval(function(p,a,c,k,e,d)'),
  iframe: /<iframe/i.test(html),
  video: /<video/i.test(html),
  source: /<source/i.test(html),
  player: /player|videojs|hlsjs|jwplayer/i.test(html),
  scripts: (html.match(/<script/gi) || []).length
});
 const scriptSources = [];

const scriptRegex = /<script\b[^"']+["']/gi;

let scriptMatch;

while ((scriptMatch = scriptRegex.exec(html)) !== null) {
  scriptSources.push(scriptMatch[1]);
}

console.log('[STREAMC SCRIPTS]', scriptSources);
   const m=html.match(/https?:\/\/[^\s"'<>\\]+\.m3u8(?:\?[^\s"'<>\\]*)?/i);
  if(m)return directHls(m[0]);
  const obf=html.match(/data-obf=["']([^"']+)["']/i);
  if(obf){const obj=JSON.parse(Buffer.from(obf[1],'base64').toString('utf8'));if(obj.sUb){const u=new URL(obj.sUb,embed).href;return validUrl(u);}}
 }catch(e){console.warn('Embed:',e.message);}
 return null;
}
async function imdbInfo(id,type){const data=await getJson(`https://v3-cinemeta.strem.io/meta/${type}/${encodeURIComponent(id)}.json`);return data.meta||{};}
function episodePick(episodes,number,isMovie){if(!episodes.length)return null;if(isMovie)return episodes.find(e=>/full/i.test(String(e.name||'')))||episodes[0];return episodes.find(e=>Number(String(e.name||'').match(/\d+/)?.[0])===number)||episodes[number-1]||null;}
async function streams(type,id){
 const [imdb,seasonRaw,epRaw]=id.split(':');const isMovie=type==='movie';const season=Number(seasonRaw)||1,epNum=Number(epRaw)||1;
 const meta=await imdbInfo(imdb,type);const titles=[meta.name,meta.originalName].filter(Boolean);
 let matches=[];
 for(const title of titles){try{const d=await getJson(`${API}/films/search?keyword=${encodeURIComponent(title)}&page=1`);console.log('[NGUONC SEARCH]', title, JSON.stringify(d).slice(0, 1000));matches.push(...(d.items||[]));}catch(e){console.warn('Search:',e.message);}}
 const uniq=[...new Map(matches.filter(x=>x.slug).map(x=>[x.slug,x])).values()];
 uniq.sort((a,b)=>Number(normalize(a.name)===normalize(meta.name))*-1-Number(normalize(b.name)===normalize(meta.name))*-1);
 const out=[];
 for(const candidate of uniq.slice(0,3)){
  if(!titles.some(t=>normalize(candidate.name)===normalize(t)||normalize(candidate.original_name)===normalize(t)))continue;
  try{
   const d=await getJson(`${API}/film/${encodeURIComponent(candidate.slug)}`);const movie=d.movie||d;console.log(
  '[NGUONC DETAIL]',
  JSON.stringify(d).slice(0, 3000)
);
   for(const server of movie.episodes||[]){
    const entry=episodePick(server.items||server.server_data||[],epNum,isMovie);if(!entry)continue;
    let url=directHls(entry.m3u8||entry.link_m3u8);
    if(!url)url=await resolveEmbed(entry.embed||entry.link_embed);
    if(!url)continue;
    out.push({name:'NguonC Direct Test',title:`${server.server_name||'NguonC'} • ${isMovie?'Full':`S${season}E${epNum}`}`,url,behaviorHints:{notWebReady:false,proxyHeaders:{request:{Referer:'https://phim.nguonc.com/'}}}});
   }
  }catch(e){console.warn('Detail:',e.message);}
  if(out.length)break;
 }
 return out;
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cache-Control','public,max-age=120');
 const pathname=new URL(req.url,'http://localhost').pathname;
 console.log('[REQUEST]', req.method, pathname);
 try{
  if(pathname==='/manifest.json')return send(res,{...manifest});
  if(pathname==='/health')return send(res,{ok:true});
  const m=pathname.match(/^\/stream\/(movie|series)\/(.+)\.json$/);
  if(m){const id=decodeURIComponent(m[2]);return send(res,{streams:await streams(m[1],id)});}
  res.statusCode=404;return send(res,{error:'Not found'});
 }catch(e){console.error(e);res.statusCode=200;return send(res,{streams:[]});}
});
function send(res,data){res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data));}
server.listen(PORT,'0.0.0.0',()=>console.log(`NguonC test addon port ${PORT}`));
