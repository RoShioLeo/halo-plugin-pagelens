import {uniqueBase,intervals,cutRanges} from './pages.js';
import {encodeImage} from './images.js';

const pointsPerMM=72/25.4;
export function paperBox(width,height,paper,margin) {
    const inset=margin * pointsPerMM;
    const portrait=height>=width;
    const a4=paper==='a4';
    const scale=a4 ? 1 : Math.min(72/96,(14400-2*inset)/Math.max(width,height));
    const w=a4 ? (portrait?210:297)*pointsPerMM : width*scale+2*inset;
    const h=a4 ? (portrait?297:210)*pointsPerMM : height*scale+2*inset;
    const ratio=Math.min((w-inset*2)/width,(h-inset*2)/height);
    return {w,h,image:{x:(w-width*ratio)/2,y:(h-height*ratio)/2,width:width*ratio,height:height*ratio}};
}

export function splitRanges(item,method) {
    if(method==='cut')return cutRanges(item.cuts,item.total);
    if(method==='page')return [...item.pages].map(n=>[n,n]);
    return intervals(item.range,item.total);
}

async function create() {
    const {PDFDocument}=await import('./vendor/pdf-lib.mjs');
    const target=await PDFDocument.create();
    target.setCreator('PageLens');
    return target;
}

async function load(file,signal) {
    const {PDFDocument}=await import('./vendor/pdf-lib.mjs');
    const buffer=await file.arrayBuffer();
    signal.throwIfAborted();
    try { return await PDFDocument.load(buffer,{updateMetadata:false}); }
    catch { throw Error('无法读取此 PDF，请检查文件是否加密或损坏'); }
}

async function finish(doc,signal) {
    signal.throwIfAborted();
    const data=await doc.save({objectsPerTick:25});
    signal.throwIfAborted();
    return new Blob([data],{type:'application/pdf'});
}

async function checkpoint(signal) {
    await new Promise(resolve=>setTimeout(resolve,0));
    signal.throwIfAborted();
}

function filename(options,fallback) {
    return uniqueBase(options.filename.trim() || fallback,new Set())+'.pdf';
}

export async function compose(items,options,signal,report) {
    const doc=await create();
    for (const [i,item] of items.entries()) {
        report(i,items.length,item);
        await checkpoint(signal);
        // Draw decoded pixels to respect photo orientation. Preserve transparency for PNG and WebP.
        const jpg=item.file.type==='image/jpeg';
        const blob=await encodeImage(item.file,jpg?'jpg':'png',96,signal);
        const bytes=await blob.arrayBuffer();
        const image=await (jpg?doc.embedJpg(bytes):doc.embedPng(bytes));
        const box=paperBox(image.width,image.height,options.paper,options.margin);
        doc.addPage([box.w,box.h]).drawImage(image,box.image);
        await image.embed();
        report(i+1,items.length,item);
    }
    return {name:filename(options,items.length===1?items[0].base:'图片合集'),blob:await finish(doc,signal)};
}

export async function merge(groups,options,signal,report) {
    const total=groups.reduce((sum,item)=>sum+item.pages.length,0);
    const target=await create();
    let done=0;
    for(const item of groups) {
        report(done,total,item);
        await checkpoint(signal);
        const source=await load(item.file,signal);
        // Copy each input's pages together so they share their fonts and other resources.
        const pages=await target.copyPages(source,item.pages.map(n=>n-1));
        for(const page of pages)target.addPage(page);
        done+=pages.length;
        report(done,total,item);
    }
    return {name:filename(options,'合并文档'),blob:await finish(target,signal)};
}

export async function* split(groups,options,signal,report) {
    const parts=groups.map(item=>splitRanges(item,options.split));
    const total=parts.reduce((sum,list)=>sum+list.length,0);
    const used=new Set();
    let done=0;
    for(const [i,item] of groups.entries()) {
        report(done,total,item);
        if(options.split==='cut' && !item.cuts.size) {
            signal.throwIfAborted();
            yield {name:uniqueBase(item.base,used)+'.pdf',input:item.file};
            report(++done,total,item);
            continue;
        }
        const source=await load(item.file,signal);
        const padded=n=>String(n).padStart(Math.max(3,String(item.total).length),'0');
        for(const [first,last] of parts[i]) {
            report(done,total,item,first);
            await checkpoint(signal);
            const target=await create();
            const indices=Array.from({length:last-first+1},(_,n)=>first-1+n);
            for(const page of await target.copyPages(source,indices))target.addPage(page);
            const suffix=first===last?padded(first):padded(first)+'-'+padded(last);
            const name=uniqueBase(Array.from(item.base).slice(0,32).join('')+'-'+suffix,used)+'.pdf';
            yield {name,input:await finish(target,signal)};
            report(++done,total,item,last);
        }
    }
}
