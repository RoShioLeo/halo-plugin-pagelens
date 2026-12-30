import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {pathToFileURL} from 'node:url';

const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
    '.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.wasm':'application/wasm','.ttf':'font/ttf'};
export async function serve(port=0) {
    const http = createServer(async(req,res)=>{
        const pathname = new URL(req.url,'http://localhost').pathname;
        const base = '/tools/pagelens/';
        if (pathname === '/') {
            res.writeHead(302, {Location:base}).end(); return;
        }
        const file = pathname.slice(base.length) || 'index.html';
        if (req.method==='GET' && (pathname.startsWith(base) || pathname===base.slice(0,-1)) && /^[\w\-./]+$/.test(file) && !file.includes('..')) {
            try{
                const data=await readFile(new URL('../build/site/'+file,import.meta.url));
                if(file.endsWith('.html'))res.setHeader('Content-Security-Policy',
                    "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
                    + "worker-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' blob: data:; "
                    + "connect-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
                res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'}).end(data);
                return;
            }catch{}
        }
        res.writeHead(404).end();
    });
    await new Promise((resolve,reject)=>http.once('error',reject).listen(port,'127.0.0.1',resolve));
    return {url:'http://127.0.0.1:'+http.address().port+'/tools/pagelens/', close:()=>http.close()};
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
    console.log((await serve(Number(process.env.PORT||18108))).url);
}
