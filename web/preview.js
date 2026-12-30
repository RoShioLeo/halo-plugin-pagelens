import {openPdf, renderPage, release} from './renderer.js';

const viewer = document.getElementById('viewer');
const surface = document.getElementById('view-page');
const previous = document.getElementById('prev');
const next = document.getElementById('next');
let source, number, pending;

function reset() {
    pending?.abort();
    surface.querySelectorAll('canvas').forEach(release);
    surface.replaceChildren();
}
export async function showPage(item, page) {
    if (page < 1 || page > item.total) return;
    reset();
    source = item;
    number = page;
    previous.disabled = number === 1;
    next.disabled = number === source.total;
    document.getElementById('viewer-title').textContent = item.file.name;
    document.getElementById('view-number').textContent = page+' / '+item.total;
    surface.textContent = '正在载入预览…';
    if (!viewer.open) viewer.showModal();
    pending = new AbortController();
    const {signal} = pending;
    let pdf;
    try {
        pdf = await openPdf(item.file,signal);
        const canvas = await renderPage(pdf,page,{edge:1800},signal);
        if (signal.aborted) return release(canvas);
        surface.replaceChildren(canvas);
    } catch {
        if (!signal.aborted) surface.textContent = '此页无法预览';
    } finally {
        await pdf?.destroy();
    }
}
export function setupViewer(onDownload) {
    previous.onclick = ()=>showPage(source,number-1);
    next.onclick = ()=>showPage(source,number+1);
    viewer.onkeydown = event=>{
        if (event.key==='ArrowLeft') previous.click();
        if (event.key==='ArrowRight') next.click();
    };
    document.getElementById('close').onclick = ()=>viewer.close();
    viewer.onclose = ()=>{reset(); source = null;};
    document.getElementById('save-page').onclick = ()=>{
        viewer.close();
        onDownload(source,number);
    };
}
