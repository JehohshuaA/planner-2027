import fs from 'node:fs';
export const CACHE='tools/.cache/';fs.mkdirSync(CACHE,{recursive:true});
export function topics(){let cat,out=[];for(const l of fs.readFileSync('private/topics.txt','utf8').split(/\r?\n/)){if(!l.trim()||l[0]=='#')continue;const m=l.match(/^\[(\w+)\]\s*(.*?)\s*\|\s*(.*)$/);if(m){cat={id:m[1],name:m[2],suffix:m[3]};continue}
 const [t,q,k]=l.split('|').map(s=>s.trim());out.push({title:t,search:q||t,keys:(k||q||t).toLowerCase().split('/').map(s=>s.trim()).filter(Boolean),cat})}return out}
export const load=n=>{try{return JSON.parse(fs.readFileSync(CACHE+n))}catch{return {}}};
export const save=(n,o)=>fs.writeFileSync(CACHE+n,JSON.stringify(o));
export async function get(u,ms=12000){try{const r=await fetch(u,{headers:{'user-agent':'Mozilla/5.0 (compatible; reading-list-builder)','accept-language':'en-US,en'},signal:AbortSignal.timeout(ms)});return{s:r.status,url:r.url,t:await r.text()}}catch(e){return{s:0,t:'',url:u}}}
export async function pool(xs,n,f){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<xs.length){const x=xs[i++];await f(x)}}))}
export const dec=s=>s.replace(/<[^>]+>/g,'').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').trim();
