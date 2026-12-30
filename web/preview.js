import {openPdf, renderPage, release} from './renderer.js';
import {imageCanvas} from './images.js';

const viewer = document.getElementById('viewer');
const surface = document.getElementById('view-page');
const previous = document.getElementById('prev');
const next = document.getElementById('next');
let source, number, pending, photos;

function reset() {
    pending?.abort();
    surface.querySelectorAll('canvas').forEach(release);
    surface.replaceChildren();
}
export function showImage(items,page) {
    return view(items[page-1],page,items);
}
export function showPage(item,page) {
    return view(item,page,null);
}
async function view(item,page,images) {
    const total=images ? images.length : item.total;
    if (page < 1 || page > total) return;
    reset();
    photos=images;
    source = item;
    number = page;
    previous.disabled = number === 1;
    next.disabled = number === total;
    document.getElementById('viewer-title').textContent = item.file.name;
    document.getElementById('view-number').textContent = page+' / '+total;
    document.getElementById('save-page').lastChild.textContent=images?'下载此图':'下载本页';
    surface.textContent = '正在载入预览…';
    if (!viewer.open) viewer.showModal();
    pending = new AbortController();
    const {signal} = pending;
    let pdf;
    try {
        if (!images) pdf = await openPdf(item.file,signal);
        const canvas = images ? (await imageCanvas(item.file,1800)).canvas :
            await renderPage(pdf,page,{edge:1800},signal);
        if (signal.aborted) return release(canvas);
        surface.replaceChildren(canvas);
    } catch {
        if (!signal.aborted) surface.textContent = '此页无法预览';
    } finally {
        await pdf?.destroy();
    }
}
export function setupViewer(onDownload) {
    const go=page=>photos?showImage(photos,page):showPage(source,page);
    previous.onclick = ()=>go(number-1);
    next.onclick = ()=>go(number+1);
    viewer.onkeydown = event=>{
        if (event.key==='ArrowLeft') previous.click();
        if (event.key==='ArrowRight') next.click();
    };
    document.getElementById('close').onclick = ()=>viewer.close();
    viewer.onclose = ()=>{reset(); source = photos = null;};
    document.getElementById('save-page').onclick = ()=>{
        viewer.close();
        onDownload(source,number);
    };
}
