import {openPdf} from './renderer.js';
import {uniqueBase,parsePages} from './pages.js';
import {addDocument,focusFile,stopThumbnails,resumeThumbnails} from './documents.js';
import {convert,save} from './export.js';
import {setupViewer} from './preview.js';
import {options,configure,exportState} from './workspace.js';
import {readImage} from './images.js';
import {addImageRow,arrange} from './queue.js';

const $ = id => document.getElementById(id);
const documents = [], photos = [];
const queue = ()=>options().images ? photos : documents;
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

function message(text='',type='') {
    $('notice').textContent = text;
    $('notice').className = type;
    $('notice').hidden = !text;
}
function refresh() {
    const files = queue(), prefs = options();
    const state = exportState(files,prefs);
    const busy = Boolean(job) || loading;
    document.body.classList.toggle('has-files',files.length>0);
    mobileSettings.disabled = busy;
    if (busy || !files.length) expandSettings(false);
    mobileSettings.querySelector('span').textContent = state.compact;
    $('short-label').textContent = state.short;
    $('documents').inert = busy;
    $('images').inert = busy;
    $('modes').disabled = busy;
    $('settings').disabled = busy;
    $('empty').hidden = files.length > 0;
    $('file-actions').hidden = !files.length;
    for (const id of ['clear','more','pick']) $(id).disabled = busy;
    $('summary').hidden = !files.length || Boolean(job);
    $('summary').textContent = state.summary;
    $('export').hidden = Boolean(job);
    $('export').disabled = state.disabled || busy;
    $('export').querySelector('span').textContent = state.action;
    $('cancel').hidden = $('running').hidden = !job;
    $('pick').lastChild.textContent = loading ? '正在读取…' : prefs.images?'选择图片':'选择 PDF';
}
function changed() {
    message();
    refresh();
}
function settings() {
    configure(options(),documents);
    $('percent').textContent = $('quality').value+'%';
    $('quality').style.setProperty('--pos',(($('quality').value-1)/99*100)+'%');
    changed();
}
function syncList() {
    const {mode}=options();
    arrange(queue(),mode==='compose'||mode==='merge',changed);
    settings();
}
function switchMode() {
    expandSettings(false);
    $('input-status').hidden=true;
    const prefs=options();
    if (prefs.mode==='merge') focusFile(null);
    else if(prefs.images) stopThumbnails();
    else if(documents.length && !documents.some(item=>!item.body.hidden))focusFile(documents[0]);
    else resumeThumbnails();
    syncList();
}
function remove(item,active) {
    const files=queue();
    const index = files.indexOf(item);
    item.el.remove();
    files.splice(index,1);
    if (active) focusFile(files[index] || files.at(-1));
    if(!files.length)$('input-status').hidden=true;
    syncList();
}
function describe(error) {
    if (error.name==='TypeError' && /module|import|fetch/i.test(error.message)) return '组件载入失败，请刷新后重试';
    if (/[一-鿿]/.test(error.message)) return error.message;
    return '文件读取失败，请检查文件或减小尺寸';
}
async function addFiles(incoming) {
    if (job || loading || !incoming.length) return;
    const files = queue(), prefs = options();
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
            if (!file.size) throw Error('文件为空');
            if (prefs.images) {
                const item=await readImage(file,names);
                files.push(item);
                addImageRow(item,photos,remove);
                continue;
            }
            if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw Error('请选择 PDF 文件');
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
    if (first) focusFile(prefs.mode==='merge' ? null : first);
    else if (!prefs.images) resumeThumbnails();
    $('input-status').textContent = errors.join('\n');
    $('input-status').className = 'error';
    $('input-status').hidden = !errors.length;
    loading = false;
    syncList();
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
            $('stage').textContent = done===total ? '准备下载…' : '正在处理 '+(done+1)+' / '+total;
        });
        signal.throwIfAborted();
        save(result);
        message('转换完成 · '+result.name,'ok');
    } catch (error) {
        if (signal.aborted) message('已取消转换');
        else message((current ? current.item.file.name+(current.n?' 第 '+current.n+' 页':'')+' · ': '') + describe(error),'error');
    } finally {
        job = null;
        refresh();
        if (!options().images) resumeThumbnails();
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
    if (!options().images) focusFile(null);
    queue().length = 0;
    $(options().images?'images':'documents').replaceChildren();
    $('input-status').hidden = true;
    changed();
};
$('settings').oninput = settings;
$('modes').onchange = switchMode;
$('export').onclick = ()=>{
    const {images,mode,split}=options();
    if(images)return download([...photos]);
    if(mode==='split' && split==='cut'){
        return download(documents.map(({file,base,total,cuts})=>({file,base,total,cuts:new Set(cuts)})));
    }
    return download(documents.filter(f=>f.pages.size).map(f=>({
        file:f.file,base:f.base,total:f.total,range:f.field.value,pages:[...f.pages].sort((a,b)=>a-b)
    })));
};
$('cancel').onclick = ()=>{
    $('cancel').disabled = true;
    $('stage').textContent = '正在取消…';
    job?.abort();
};
setupViewer((item,n)=>download(options().images ? [item] : [{...item,pages:[n]}]));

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
const webp = document.querySelector('[name="image-format"][value="webp"]');
if(!document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')) webp.parentElement.remove();
switchMode();
