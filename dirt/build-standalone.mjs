import { mkdtemp,readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
const base=process.env.MESHY_WORK||tmpdir();
const out=await mkdtemp(join(base,'dirt-lab-'));
// Build into a fresh scratch directory without touching project files other than the named HTML.
await build({configFile:fileURLToPath(new URL('./vite.config.js',import.meta.url)),build:{outDir:out,emptyOutDir:true}});
 let html=await readFile(join(out,'index.html'),'utf8');
 const entry=html.match(/<script\b[^>]*src="\.\/(assets\/[^" ]+\.js)"[^>]*><\/script>/);
 if(!entry)throw Error('Vite output has no game entry.');
 const js=(await readFile(join(out,entry[1]),'utf8')).replaceAll('</script','<\\/script');
 html=html.replace(entry[0],()=>'<script type="module">'+js+'</script>');
 for(const link of html.matchAll(/<link\b[^>]*href="\.\/(assets\/[^" ]+\.css)"[^>]*>/g)){
  const css=await readFile(join(out,link[1]),'utf8');html=html.replace(link[0],()=>'<style>'+css+'</style>');
 }
 const coupe=await readFile(new URL('../public/models/coupe-game.glb',import.meta.url));
 html=html.replace('</head>',()=>'<script type="application/octet-stream" id="ad-car-data">'+coupe.toString('base64')+'</script></head>');
 const path=process.argv[2]||'car-tuning-ad.html';
 if(!/^[-a-zA-Z0-9]+\.html$/.test(path))throw Error('Use an HTML filename in the project root.');
 await writeFile(new URL('../../'+path,import.meta.url),html);
