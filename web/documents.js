import {parsePages,pageRanges,intervals,parseCuts,cutRanges} from './pages.js';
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

function paintTile(item,box) {
    const n=Number(box.parentElement.dataset.page);
    const cutting=item.method==='cut';
    box.disabled=cutting && n===item.total;
    box.checked=(cutting?item.cuts:item.pages).has(n);
    const label=cutting?'在第 '+n+' 页后分割':'选择第 '+n+' 页';
    box.setAttribute('aria-label',box.disabled?'最后一页':label);
    box.parentElement.title=box.disabled?'':label;
}

function tile(item,n) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.innerHTML = '<label class="sheet"><input type="checkbox"><span class="cut-mark">'+icon('scissors')+'</span><span class="loading">载入中</span></label>'
        + '<div class="caption"><span>第 '+n+' 页</span><button class="icon quiet">'+icon('expand')+'</button></div>';
    el.firstElementChild.dataset.page = n;
    const select = el.querySelector('input');
    paintTile(item,select);
    select.onchange = ()=>{
        const cutting=item.method==='cut';
        const values=cutting?item.cuts:item.pages;
        if (select.checked) values.add(n);
        else values.delete(n);
        if(cutting)updateCuts(item);
        else update(item);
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

export function configurePages(item,method) {
    if(item.method===method)return;
    item.method=method;
    const ranges=method==='range', cutting=method==='cut';
    item.el.classList.toggle('cutting',cutting);
    item.el.querySelector('.range-line').hidden=cutting;
    item.el.querySelector('.cut-controls').hidden=!cutting;
    item.el.querySelector('.range-tip').hidden=!ranges;
    item.field.setAttribute('aria-label',ranges?'分割范围':'选择页码');
    item.field.placeholder=ranges?'分割范围，如 1-3, 4-6':'页码，如 1, 3-5';
    item.breaks=ranges && !item.error ? new Set(intervals(item.field.value,item.total).map(([first])=>first)) : undefined;
    paint(item);
}

function paint(item) {
    const cutting=item.method==='cut';
    const error=cutting?item.cutError:item.error;
    const meta=item.el.querySelector('.meta');
    meta.textContent=error?'检查页码':cutting?item.total+' 页':item.pages.size+' / '+item.total+' 页';
    meta.classList.toggle('invalid',Boolean(error));
    const hint=item.el.querySelector('.error');
    hint.textContent=error;
    hint.hidden=!error;
    for(const box of item.tiles.querySelectorAll('input'))paintTile(item,box);
}

function updateCuts(item,fromInput=false) {
    if(!fromInput){
        item.cutField.value=[...item.cuts].sort((a,b)=>a-b).join(', ');
        item.cutError='';
    }
    item.cutField.setAttribute('aria-invalid',String(Boolean(item.cutError)));
    const preview=item.el.querySelector('.cut-preview');
    preview.hidden=Boolean(item.cutError);
    if(item.total===1)preview.textContent='只有 1 页，整份保留';
    else if(!item.cuts.size)preview.textContent='点击剪刀或输入页码';
    else {
        const labels=cutRanges(item.cuts,item.total).map(([a,b])=>a===b?a:a+'–'+b);
        preview.textContent='第 '+labels.join('、')+' 页';
    }
    paint(item);
    item.onChange();
}

function update(item,fromInput=false) {
    item.all.indeterminate = item.pages.size > 0 && item.pages.size !== item.total;
    item.all.checked = item.pages.size === item.total;
    if (!fromInput) {
        item.field.value = pageRanges(item.pages,item.breaks);
        item.error = '';
    }
    item.field.setAttribute('aria-invalid',String(Boolean(item.error)));
    paint(item);
    item.onChange();
}

export function addDocument(item,onChange,onRemove) {
    const el = document.createElement('article');
    el.innerHTML =
        '<div class="file-line"><button class="name quiet" aria-expanded="false">'+icon('file-text')+'<span></span>'+icon('chevron-down')+'</button>'
        +'<span class="meta"></span><div class="order"></div><button class="remove quiet icon">'+icon('x')+'</button></div>'
        +'<div class="file-body" hidden><div class="range-line"><label><input type="checkbox">全选</label>'
        +'<input type="text" placeholder="页码，如 1, 3-5" aria-label="选择页码" autocomplete="off" spellcheck="false"></div>'
        +'<div class="cut-controls" hidden><label class="cut-line">在第<input type="text" placeholder="如 3, 7" aria-label="分割位置" autocomplete="off" spellcheck="false">页后分割</label>'
        +'<p class="cut-preview" aria-live="polite"></p></div>'
        +'<p class="range-tip" hidden>用逗号分隔，每段导出一份 PDF。例如 1-3, 4-6</p>'
        +'<p class="error" role="alert" hidden></p><div class="tiles"></div>'
        +'<div class="paging"><button class="icon quiet" aria-label="上一组">'+icon('chevron-left')+'</button>'
        +'<span></span><button class="icon quiet" aria-label="下一组">'+icon('chevron-right')+'</button></div></div>';
    Object.assign(item,{el,onChange,index:0,body:el.querySelector('.file-body'),tiles:el.querySelector('.tiles'),
        cuts:new Set(),cutError:'',cutField:el.querySelector('.cut-line input'),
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
    item.cutField.parentElement.hidden=item.total===1;
    item.cutField.oninput=()=>{
        try {
            item.cuts=parseCuts(item.cutField.value,item.total);
            item.cutError='';
        } catch(error) {
            item.cutError=error.message;
        }
        updateCuts(item,true);
    };
    item.cutField.onkeydown=event=>{
        if(event.key==='Enter' && !item.cutError){
            updateCuts(item);
            item.cutField.blur();
        }
    };
    item.all.onchange = ()=>{
        item.breaks = undefined;
        item.pages = item.all.checked ? parsePages('1-'+item.total,item.total) : new Set();
        update(item);
    };
    item.field.oninput = ()=>{
        try {
            item.pages = parsePages(item.field.value,item.total);
            item.breaks = item.method==='range' ? new Set(intervals(item.field.value,item.total).map(([first])=>first)) : undefined;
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
    updateCuts(item);
}
