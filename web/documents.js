import {parsePages,pageRanges,intervals} from './pages.js';
import {openPdf,renderPage,release} from './renderer.js';
import {showPage} from './preview.js';

const container = document.getElementById('documents');
const perSheet = 12;
let current = null;
let pending = null;

function icon(name) {
    return '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
}

export function stopThumbnails() {
    pending?.abort();
    pending = null;
}
function freeTiles(item) {
    item.tiles.querySelectorAll('canvas').forEach(release);
    item.tiles.replaceChildren();
}

export function resumeThumbnails() {
    if (current) drawThumbnails(current);
}

async function drawThumbnails(item) {
    stopThumbnails();
    const jobs = [...item.tiles.querySelectorAll('.sheet')].filter(el=>!el.querySelector('canvas'));
    if (!jobs.length) return;
    pending = new AbortController();
    const {signal} = pending;
    let doc;
    try {
        doc = await openPdf(item.file,signal);
        for (const sheet of jobs) {
            signal.throwIfAborted();
            const n = Number(sheet.dataset.page);
            const canvas = await renderPage(doc,n,{edge:320},signal);
            if (signal.aborted) return release(canvas);
            sheet.querySelector('.loading')?.remove();
            sheet.append(canvas);
        }
    } catch {
        if (!signal.aborted) {
            for (const sheet of jobs) {
                const loading = sheet.querySelector('.loading');
                if (loading) loading.textContent = '预览失败';
            }
        }
    } finally {
        await doc?.destroy();
    }
}

function tile(item,n) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.innerHTML = '<label class="sheet"><input type="checkbox"><span class="loading">载入中</span></label>'
        + '<div class="caption"><span>第 '+n+' 页</span><button class="icon quiet">'+icon('expand')+'</button></div>';
    el.firstElementChild.dataset.page = n;
    const select = el.querySelector('input');
    select.checked = item.pages.has(n);
    select.setAttribute('aria-label','选择第 '+n+' 页');
    select.onchange = ()=>{
        if (select.checked) item.pages.add(n);
        else item.pages.delete(n);
        update(item);
    };
    const zoom = el.querySelector('button');
    zoom.title = '预览第 '+n+' 页';
    zoom.setAttribute('aria-label',zoom.title);
    zoom.onclick = ()=>showPage(item,n);
    return el;
}

function display(item,index) {
    item.index = index;
    freeTiles(item);
    const start = index*perSheet;
    const end = Math.min(item.total,start+perSheet);
    for(let number=start+1;number<=end;number++) item.tiles.append(tile(item,number));
    const nav = item.el.querySelector('.paging');
    nav.hidden = item.total <= perSheet;
    nav.querySelector('span').textContent = (start+1)+'–'+end+' / '+item.total;
    nav.firstElementChild.disabled = start === 0;
    nav.lastElementChild.disabled = end === item.total;
    drawThumbnails(item);
}

export function focusFile(item) {
    stopThumbnails();
    if (current) {
        current.body.hidden = true;
        current.toggle.setAttribute('aria-expanded','false');
        freeTiles(current);
    }
    current = item;
    if (item) {
        item.body.hidden = false;
        item.toggle.setAttribute('aria-expanded','true');
        display(item,item.index);
    }
}

function update(item,fromInput=false) {
    item.all.indeterminate = item.pages.size > 0 && item.pages.size !== item.total;
    item.all.checked = item.pages.size === item.total;
    item.el.querySelector('.meta').textContent = item.pages.size+' / '+item.total+' 页';
    if (!fromInput) {
        item.field.value = pageRanges(item.pages,item.breaks);
        item.error = '';
    }
    const hint = item.el.querySelector('.error');
    hint.textContent = item.error;
    hint.hidden = !item.error;
    item.field.setAttribute('aria-invalid',String(Boolean(item.error)));
    for(const box of item.tiles.querySelectorAll('input')){
        box.checked = item.pages.has(Number(box.parentElement.dataset.page));
    }
    item.onChange();
}

export function addDocument(item,onChange,onRemove) {
    const el = document.createElement('article');
    el.innerHTML =
        '<div class="file-line"><button class="name quiet" aria-expanded="false">'+icon('file-text')+'<span></span>'+icon('chevron-down')+'</button>'
        +'<span class="meta"></span><div class="order"></div><button class="remove quiet icon">'+icon('x')+'</button></div>'
        +'<div class="file-body" hidden><div class="range-line"><label><input type="checkbox">全选</label>'
        +'<input type="text" placeholder="页码，如 1, 3-5" aria-label="选择页码" autocomplete="off" spellcheck="false"></div>'
        +'<p class="range-tip" hidden>用逗号分隔，每段导出一份 PDF。例如 1-3, 4-6</p>'
        +'<p class="error" role="alert" hidden></p><div class="tiles"></div>'
        +'<div class="paging"><button class="icon quiet" aria-label="上一组">'+icon('chevron-left')+'</button>'
        +'<span></span><button class="icon quiet" aria-label="下一组">'+icon('chevron-right')+'</button></div></div>';
    Object.assign(item,{el,onChange,index:0,body:el.querySelector('.file-body'),tiles:el.querySelector('.tiles'),
        toggle:el.querySelector('.name'),all:el.querySelector('[type=checkbox]'),field:el.querySelector('[type=text]')});
    const name = item.file.name;
    item.toggle.querySelector('span').textContent = name;
    item.toggle.title = name;
    item.toggle.onclick = ()=>focusFile(current === item ? null : item);
    const remove = el.querySelector('.remove');
    remove.title = '移除 '+name;
    remove.setAttribute('aria-label',remove.title);
    remove.onclick = ()=>{
        const wasActive = current === item;
        if (wasActive) focusFile(null);
        onRemove(item,wasActive);
    };
    item.all.onchange = ()=>{
        item.breaks = undefined;
        item.pages = item.all.checked ? parsePages('1-'+item.total,item.total) : new Set();
        update(item);
    };
    item.field.oninput = ()=>{
        try {
            item.pages = parsePages(item.field.value,item.total);
            item.breaks = item.splitRanges ? new Set(intervals(item.field.value,item.total).map(([first])=>first)) : undefined;
            item.error = '';
        } catch (error) {
            item.error = error.message;
        }
        update(item,true);
    };
    item.field.onfocus = ()=>item.field.select();
    item.field.onkeydown = event=>{
        if(event.key==='Enter' && !item.error && item.pages.size) {
            display(item,Math.floor((item.pages.values().next().value-1)/perSheet));
            item.field.blur();
        }
    };
    const nav = el.querySelector('.paging');
    nav.firstElementChild.onclick = ()=>display(item,item.index-1);
    nav.lastElementChild.onclick = ()=>display(item,item.index+1);
    container.append(el);
    update(item);
}
