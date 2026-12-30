import {readFile,writeFile,copyFile,cp,mkdir,rm,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const dest = 'build/site';
const pdf = 'node_modules/pdfjs-dist';
const read = file => readFile(file,'utf8');
const pkg = JSON.parse(await read('package.json'));
const props = await read('gradle.properties');
const version = props.match(/^version=(.*)$/m)[1];
const build = props.match(/^buildNumber=(.*)$/m)[1];
if (version !== pkg.version) throw Error('请同步 package.json 与 gradle.properties 中的版本');
for (const [name,expected] of Object.entries({...pkg.dependencies,'lucide-static':pkg.devDependencies['lucide-static']})) {
    const manifest = await read('node_modules/'+name+'/package.json').catch(()=>null);
    if(!manifest || JSON.parse(manifest).version !== expected) throw Error('请先运行 npm ci --omit=optional --ignore-scripts');
}
await rm(dest,{force:true,recursive:true});
await cp('web',dest,{recursive:true});
await mkdir(dest+'/vendor',{recursive:true});
for (const name of ['pdf','pdf.worker']) {
    await copyFile(pdf+'/legacy/build/'+name+'.min.mjs',dest+'/vendor/'+name+'.mjs');
}
for (const dir of ['cmaps','standard_fonts','wasm','iccs']) {
    await cp(pdf+'/'+dir,dest+'/vendor/'+dir,{recursive:true});
}
await copyFile('node_modules/client-zip/index.js',dest+'/vendor/zip.js');
await copyFile('node_modules/pdf-lib/dist/pdf-lib.esm.min.js',dest+'/vendor/pdf-lib.mjs');
const icons = ['sun-moon','sun','moon','chevron-left','chevron-right','chevron-down','plus','x','download','file-plus-2',
    'file-text','expand','shield-check','file-image','arrow-right-left','scissors','file-stack','arrow-up','arrow-down'];
const symbols = [];
for(const id of icons){
    const svg = await read('node_modules/lucide-static/icons/'+id+'.svg');
    const paths = svg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/)[1];
    symbols.push('<symbol id="i-'+id+'" viewBox="0 0 24 24">'+paths+'</symbol>');
}
const html = (await read(dest+'/index.html')).replace('<!-- icons -->',symbols.join('\n'))
    .replace('@@version@@','v'+version+' build '+build);
await writeFile(dest+'/index.html',html);
const licenses = [
    ['页影 · PageLens','LICENSE'],['PDF.js','node_modules/pdfjs-dist/LICENSE'],
    ['client-zip','node_modules/client-zip/LICENSE.txt'],['Lucide','licenses/lucide-LICENSE.txt'],
    ['pdf-lib','node_modules/pdf-lib/LICENSE.md'],['@pdf-lib/standard-fonts','node_modules/@pdf-lib/standard-fonts/LICENSE.md'],
    ['@pdf-lib/upng','node_modules/@pdf-lib/upng/LICENSE'],['pako','node_modules/pako/LICENSE'],
    ['tslib','node_modules/tslib/LICENSE.txt'],['tslib copyright','node_modules/tslib/CopyrightNotice.txt']
];
for (const dir of ['cmaps','standard_fonts','wasm','iccs']) {
    for(const name of await readdir(pdf+'/'+dir)){
        if(name.startsWith('LICENSE')) licenses.push(['PDF.js / '+dir+'/'+name,pdf+'/'+dir+'/'+name]);
    }
}
let notices = '';
for (const [name,file] of licenses) notices += name+'\n\n'+await read(file)+'\n\n';
await writeFile(dest+'/licenses.txt',notices);
console.log('PageLens '+version+' / '+build+' -> '+dest);
