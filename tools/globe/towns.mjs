import {open,tid,mvt} from "./pmlib.mjs"; import zlib from "node:zlib"; import fs from "node:fs";
import {execFile} from "node:child_process"; import {promisify} from "node:util"; const ex=promisify(execFile);
const B="https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-12-16.0/divisions.pmtiles";
const v=(b,p)=>{let r=0,s=1,c;do{c=b[p.i++];r+=(c&127)*s;s*=128}while(c>127);return r};
const H=open("divisions.pmtiles");
const rng=async(o,n)=>(await ex("curl",["-s","-m","30","--retry","2","-r",`${o}-${o+n-1}`,B],{maxBuffer:1<<28,encoding:"buffer"})).stdout;
const dir=(b)=>{b=zlib.gunzipSync(b);const p={i:0},n=v(b,p),e=[];let l=0;for(let i=0;i<n;i++){l+=v(b,p);e.push({id:l})}for(const q of e)q.run=v(b,p);for(const q of e)q.len=v(b,p);for(let i=0;i<n;i++){const x=v(b,p);e[i].off=x===0?e[i-1].off+e[i-1].len:x-1}return e};
const leaves=new Map();
async function tile(z,x,y){const id=tid(z,x,y);let d=H.dir;for(let k=0;k<4;k++){let q=null;for(const e of d){if(e.id<=id)q=e;else break}if(!q)return null;if(q.run>0){if(id>=q.id+q.run)return null;return zlib.gunzipSync(await rng(H.data+q.off,q.len))}if(!leaves.has(q.off))leaves.set(q.off,rng(H.leaf+q.off,q.len).then(dir));d=await leaves.get(q.off)}}
const Z=+process.argv[2],n=2**Z,X=l=>Math.floor((l+180)/360*n),Y=l=>Math.floor((1-Math.asinh(Math.tan(l*Math.PI/180))/Math.PI)/2*n);
const jobs=[];for(const [w,s,e,t] of [[-125,24.3,-66.8,49.5],[-170,51,-130,71.5],[-160.5,18.8,-154.6,22.4]])for(let x=X(w);x<=X(e);x++)for(let y=Y(t);y<=Y(s);y++)jobs.push([x,y]);
console.log(jobs.length);
const out=new Map();let keys=new Set();
// geometry of points
function pts(b,x,y){for(const l of mvt2(b)){if(l.name!=="division")continue;for(const q of l.f){const t=q.tags;for(const k in t)keys.add(k);if(t.country!=="US")continue;if(!/locality|region/.test(t.subtype))continue;if(!q.g)continue;const px=(x+q.g[0]/l.ext)/n,py=(y+q.g[1]/l.ext)/n;out.set(t.id,{n:t["@name"],s:t.region,k:t.subtype==="region"?"state":t.class,p:t.population??0,lat:+(Math.atan(Math.sinh(Math.PI*(1-2*py)))*180/Math.PI).toFixed(4),lon:+(px*360-180).toFixed(4)})}}}
function mvt2(b){const L=mvt(b);// add point geometry
 const p={i:0};let li=0;while(p.i<b.length){const t=v(b,p);const m=v(b,p),e=p.i+m;if(t>>3===3){const l=L[li++];let fi=0;while(p.i<e){const t2=v(b,p),fn=t2>>3;if((t2&7)===0){v(b,p);continue}const k=v(b,p),s=p.i;if(fn===2){const q={i:s};while(q.i<s+k){const w=v(b,q),g=w>>3;if((w&7)===0){v(b,q);continue}const c=v(b,q),e2=q.i+c;if(g===4){v(b,q);const z=()=>{const a=v(b,q);return a%2?-(a+1)/2:a/2};l.f[fi].g=[z(),z()]}q.i=e2}fi++}p.i=s+k}}p.i=e}return L}
let i=0;await Promise.all(Array.from({length:14},async()=>{while(i<jobs.length){const [x,y]=jobs[i++];try{const b=await tile(Z,x,y);if(b)pts(b,x,y)}catch(e){console.log(x,y,String(e).slice(0,90))}}}));
console.log([...keys].join(),out.size);fs.writeFileSync(`bake/div${Z}.json`,JSON.stringify([...out.values()]));
const a=[...out.values()];console.log(a.filter(q=>q.p>0).length,a.filter(q=>q.p>20000).length,a.filter(q=>q.k==="state").length,JSON.stringify(a.sort((p,q)=>q.p-p.p).slice(0,4)));
