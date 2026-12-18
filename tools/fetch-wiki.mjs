import {topics,load,save,get,pool} from './lib.mjs';
const c={};const ts=[...new Set(topics().map(t=>t.wiki))];const ch=[];for(let i=0;i<ts.length;i+=40)ch.push(ts.slice(i,i+40));
await pool(ch,2,async b=>{const r=await get('https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=info|pageprops&inprop=url&ppprop=disambiguation&titles='+encodeURIComponent(b.join('|')));const q=JSON.parse(r.t).query;const mv={};for(const x of [...(q.normalized||[]),...(q.redirects||[])])mv[x.from]=x.to;
 for(const t of b){let n=t;while(mv[n])n=mv[n];const p=q.pages.find(p=>p.title==n);c[t]=p&&!p.missing&&!p.pageprops?{title:p.title,url:p.fullurl}:null}});
save('wiki.json',c);console.log('wiki ok',Object.values(c).filter(Boolean).length,'/',ts.length,'bad:',Object.keys(c).filter(k=>!c[k]).join('; '));
