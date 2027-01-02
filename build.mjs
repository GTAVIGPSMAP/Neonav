// Wersja do publikacji: kod sklejony i skrócony do nieczytelnej postaci, bez testów, skryptów i dokumentacji. Wynik: dist/
// Cloudflare Pages: polecenie „npm install && npm run build”, katalog „dist”.
import {readFileSync,writeFileSync,rmSync,mkdirSync,cpSync,readdirSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {createRequire} from 'node:module';
const esbuild=createRequire(process.env.ESBUILD_DIR||import.meta.url)('esbuild');
const ROOT=dirname(new URL(import.meta.url).pathname)+'/',OUT=ROOT+'dist/',read=f=>readFileSync(ROOT+f,'utf8');
// gdzie aplikacja ma prawo działać; własną domenę trzeba tu dopisać przed jej włączeniem
const HOSTS='^(localhost|127\\.0\\.0\\.1|gtavigpsmap\\.github\\.io|([a-z0-9-]+\\.)?neonav[a-z0-9-]*\\.pages\\.dev)$',NOTE='/*! © Neonav. Wszelkie prawa zastrzeżone. Kopiowanie i publikowanie bez zgody właściciela jest zabronione. */';
rmSync(OUT,{recursive:true,force:true});mkdirSync(OUT);
const PAGES=['mapbox.html','jazda.html','narzedzia/glos.html'],MODULE=/<script type="module">([\s\S]*?)<\/script>/,pages=PAGES.map(f=>{const html=read(f),m=html.match(MODULE);if(!m)throw Error('brak modułu: '+f);return {f,html,code:m[1],name:f.replace(/\W+/g,'-').replace(/-html$/,'')}});
const guard=`if(!new RegExp(${JSON.stringify(HOSTS)},'i').test(location.hostname)&&location.protocol.startsWith('http')){document.body.textContent='To nieoficjalna kopia aplikacji Neonav.';throw Error('nieoficjalna kopia')}\n`;
const local={name:'neonav',setup(b){
  b.onResolve({filter:/^strona:/},a=>({path:a.path.slice(7),namespace:'strona'}));
  b.onLoad({filter:/.*/,namespace:'strona'},a=>{const p=pages.find(p=>p.name===a.path),dir=dirname(ROOT+p.f);return {contents:`import 'straz:x';\n`+p.code,resolveDir:dir,loader:'js'}});
  b.onResolve({filter:/^straz:/},()=>({path:'straz',namespace:'straz'}));b.onLoad({filter:/.*/,namespace:'straz'},()=>({contents:guard,loader:'js'}));
  b.onResolve({filter:/^three$/},()=>({path:ROOT+'vendor/three-0.159.0.module.min.js'}));
  b.onResolve({filter:/^\.{1,2}\//},a=>({path:join(a.resolveDir,a.path.split('?')[0])})); // „?v=” służy tylko przeglądarce
}};
const r=await esbuild.build({entryPoints:[...pages.map(p=>({in:'strona:'+p.name,out:p.name})),{in:ROOT+'area-worker.js',out:'area-worker'},{in:ROOT+'materials-worker.js',out:'materials-worker'}],outdir:OUT,bundle:true,splitting:true,format:'esm',minify:true,target:'es2022',charset:'utf8',
  entryNames:'[name]',chunkNames:'k-[hash]',legalComments:'linked',banner:{js:NOTE},plugins:[local],metafile:true,logLevel:'warning'});
const V=read('sw.js').match(/powloka-(\d+)/)[1],out=Object.fromEntries(Object.entries(r.metafile.outputs).map(([k,v])=>[k.split('/').pop(),v]));
const needs=f=>{const seen=new Set(),go=k=>{for(const i of out[k].imports)if(i.kind==='import-statement'){const n=i.path.split('/').pop();if(!seen.has(n)){seen.add(n);go(n)}}};go(f);return [...seen]};
const mini=(s,loader)=>esbuild.transformSync(s,{loader,minify:true,charset:'utf8',legalComments:'none',target:loader==='js'?'es2020':undefined}).code.trim();
for(const p of pages){
  const up='../'.repeat(p.f.split('/').length-1)||'./',file=p.name+'.js';
  let h=p.html.replace(MODULE,()=>`<script type="module" src="${up}${file}?v=${V}"></script>`)
    .replace(/<script type="importmap">[\s\S]*?<\/script>\s*/,'').replace(/<!--kod-->[\s\S]*?<!--\/kod-->/,()=>[`${file}?v=${V}`,...needs(file)].map(f=>`<link rel="modulepreload" href="${up}${f}">`).join(''))
    .replace(/<script>([\s\S]*?)<\/script>/g,(_,c)=>`<script>${mini(c,'js')}</script>`).replace(/<style>([\s\S]*?)<\/style>/g,(_,c)=>`<style>${mini(c,'css')}</style>`).replace(/<!--(?!\[)[\s\S]*?-->/g,'').replace(/\n\s+/g,'\n');
  h=h.replace(/^<!doctype html>/i,'<!doctype html>\n<!-- © Neonav. Wszelkie prawa zastrzeżone. -->');mkdirSync(dirname(OUT+p.f),{recursive:true});writeFileSync(OUT+p.f,h);
}
for(const f of ['ui.css','hub.css'])writeFileSync(OUT+f,mini(read(f),'css'));
writeFileSync(OUT+'sw.js',NOTE+'\n'+mini(read('sw.js'),'js'));
for(const f of ['index.html','manifest.webmanifest','LICENSE.md','ASSET-LICENSE.md','assets','dane','vendor/onnx-1.31.1','vendor/three-LICENSE','vendor/gltf-0.159.0/LICENSE','vendor/meshopt-1.3/LICENSE','vendor/gradio-2.9.0/LICENSE'])cpSync(ROOT+f,OUT+f,{recursive:true});
const list=[];(function walk(d){for(const f of readdirSync(OUT+d)){const q=d+f;statSync(OUT+q).isDirectory()?walk(q+'/'):list.push([q,statSync(OUT+q).size])}})('');
const big=list.filter(([,s])=>s>25*1048576);if(big.length)throw Error('za duże dla Cloudflare: '+big);
const js=list.filter(([f])=>/^[^/]+\.js$/.test(f));console.log('dist:',list.length,'plików,',(list.reduce((s,[,n])=>s+n,0)/1e6).toFixed(1),'MB; kod:',js.length,'plików,',(js.reduce((s,[,n])=>s+n,0)/1e3).toFixed(0),'kB');
