import {openPdf} from './renderer.js';
import {uniqueBase,parsePages} from './pages.js';
import {addDocument,focusFile,stopThumbnails,resumeThumbnails} from './documents.js';
import {convert,save} from './export.js';
import {setupViewer} from './preview.js';

const $ = id => document.getElementById(id);
const files = [];
let job = null;
let loading = false;
const compact = window.matchMedia('(max-width:760px)');
const mobileSettings = $('mobile-settings');
function expandSettings(open) {
    mobileSettings.setAttribute('aria-expanded',String(open));
    mobileSettings.setAttribute('aria-label',open?'收起导出设置':'展开导出设置');
}
mobileSettings.onclick = ()=>expandSettings(mobileSettings.getAttribute('aria-expanded')!=='true');
compact.onchange = ()=>expandSettings(false);
document.addEventListener('pointerdown',event=>{
    if (!event.target.closest('aside')) expandSettings(false);
});
document.addEventListener('keydown',event=>{
    if (event.key==='Escape') expandSettings(false);
});

function options() {
    const value = key=>document.querySelector('input[name="'+key+'"]:checked').value;
    return {format:value('format'),dpi:Number(value('dpi')),quality:Number($('quality').value)};
}
function message(text='',type='') {
    $('notice').textContent = text;
    $('notice').className = type;
    $('notice').hidden = !text;
}
function refresh() {
    const total = files.reduce((sum,item)=>sum+item.pages.size,0);
    const invalid = files.some(item=>item.error);
    const busy = Boolean(job) || loading;
    document.body.classList.toggle('has-files',files.length>0);
    mobileSettings.disabled = busy;
    if (busy || !files.length) expandSettings(false);
    const prefs = options();
    mobileSettings.querySelector('span').textContent = prefs.format.toUpperCase()+' · '+prefs.dpi+' DPI';
    $('short-label').textContent = invalid?'检查页码':total?'下载 '+total+' 页':'选择页面';
    $('documents').inert = busy;
    $('settings').disabled = busy;
    $('empty').hidden = files.length > 0;
    $('file-actions').hidden = !files.length;
    for (const id of ['clear','more','pick']) $(id).disabled = busy;
    $('summary').hidden = !files.length || Boolean(job);
    $('summary').textContent = invalid ? '请检查页码' : '已选 '+total+' 页';
    $('export').hidden = Boolean(job);
    $('export').disabled = !total || busy || invalid;
    $('export').querySelector('span').textContent = total > 1 ? '转换并下载 ZIP' : '转换并下载';
    $('cancel').hidden = $('running').hidden = !job;
    $('pick').lastChild.textContent = loading ? '正在读取…' : '选择 PDF';
}
function changed() {
    message();
    refresh();
}
function settings() {
    const jpeg = options().format === 'jpg';
    $('percent').textContent = $('quality').value+'%';
    $('quality').style.setProperty('--pos',(($('quality').value-1)/99*100)+'%');
    $('quality-field').hidden = !jpeg;
    $('lossless').hidden = jpeg;
    changed();
}
function remove(item,active) {
    const index = files.indexOf(item);
    files.splice(index,1);
    if (active) focusFile(files[index] || files.at(-1));
    changed();
}
function describe(error) {
    if (error.name==='TypeError' && /module|import|fetch/i.test(error.message)) return '组件载入失败，请刷新后重试';
    if (/[一-鿿]/.test(error.message)) return error.message;
    return '文件读取失败，请检查 PDF 或降低分辨率';
}
async function addFiles(incoming) {
    if (job || loading || !incoming.length) return;
    loading = true;
    const errors = [];
    const names = new Set(files.map(f=>f.base.toLowerCase()));
    const signal = new AbortController().signal;
    let first;
    changed();
    stopThumbnails();
    for (const [i,file] of incoming.entries()) {
        $('input-status').hidden = false;
        $('input-status').className = 'muted';
        $('input-status').textContent = '正在读取 '+(i+1)+' / '+incoming.length;
        let pdf;
        try {
            if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw Error('请选择 PDF 文件');
            if (!file.size) throw Error('文件为空');
            pdf = await openPdf(file,signal);
            const total = pdf.numPages;
            if (!total) throw Error('没有可转换的页面');
            const item = {file,base:uniqueBase(file.name,names),total,pages:parsePages('1-'+total,total)};
            files.push(item);
            addDocument(item,changed,remove);
            first ??= item;
        } catch (error) {
            errors.push(file.name+' · '+describe(error));
        } finally {
            await pdf?.destroy().catch(()=>{});
        }
    }
    if (first) focusFile(first);
    else resumeThumbnails();
    $('input-status').textContent = errors.join('\n');
    $('input-status').className = 'error';
    $('input-status').hidden = !errors.length;
    loading = false;
    refresh();
}

async function download(groups) {
    if (loading || job || !groups.length) return;
    job = new AbortController();
    const {signal} = job;
    stopThumbnails();
    message();
    $('progress').value = 0;
    $('stage').textContent = '准备转换…';
    $('cancel').disabled = false;
    refresh();
    let current;
    try {
        const result = await convert(groups,options(),signal,(done,total,item,n)=>{
            current = {item,n};
            $('progress').max = total;
            $('progress').value = done;
            $('stage').textContent = done===total ? '准备下载…' : '正在转换 '+(done+1)+' / '+total+' 页';
        });
        signal.throwIfAborted();
        save(result);
        message('转换完成 · '+result.name,'ok');
    } catch (error) {
        if (signal.aborted) message('已取消转换');
        else message((current ? current.item.file.name+' 第 '+current.n+' 页 · ': '') + describe(error),'error');
    } finally {
        job = null;
        refresh();
        resumeThumbnails();
    }
}

$('files').onchange = ()=>{
    const list = [...$('files').files];
    $('files').value = '';
    addFiles(list);
};
$('more').onclick = $('pick').onclick = ()=>$('files').click();
$('empty').onclick = event=>{
    if (!event.target.closest('button') && !loading && !job) $('files').click();
};
$('clear').onclick = ()=>{
    focusFile(null);
    files.length = 0;
    $('documents').replaceChildren();
    $('input-status').hidden = true;
    changed();
};
$('settings').oninput = settings;
$('export').onclick = ()=>download(files.filter(f=>f.pages.size).map(f=>({...f,pages:[...f.pages].sort((a,b)=>a-b)})));
$('cancel').onclick = ()=>{
    $('cancel').disabled = true;
    $('stage').textContent = '正在取消…';
    job?.abort();
};
setupViewer((item,n)=>download([{...item,pages:[n]}]));

window.addEventListener('dragover',event=>{
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (!loading && !job) $('drag').hidden = false;
});
window.addEventListener('dragleave',event=>{if (!event.relatedTarget) $('drag').hidden = true;});
window.addEventListener('drop',event=>{
    event.preventDefault();
    $('drag').hidden = true;
    if (!$('viewer').open) addFiles([...event.dataTransfer.files]);
});
settings();
