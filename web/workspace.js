import {intervals} from './pages.js';
import {acceptImages} from './images.js';

const $ = id=>document.getElementById(id);
const value = name=>document.querySelector('input[name="'+name+'"]:checked').value;
const defaults={compose:'图片合集',merge:'合并文档'};
const names={compose:'',merge:''};
let previous;

export function options() {
    const mode=value('mode');
    const images=mode==='compose'||mode==='format';
    return {
        mode, images,
        format:value(mode==='format'?'image-format':'format'),
        dpi:Number(value('dpi')),quality:Number($('quality').value),
        paper:value('paper'),margin:Number(value('margin')),split:value('split'),
        filename:$('filename').value
    };
}

export function configure(prefs,documents) {
    const {mode,images,format,split}=prefs;
    if (previous!==mode) {
        if (previous in names) names[previous]=$('filename').value;
        $('filename').value=names[mode] || '';
        $('filename').placeholder=defaults[mode] || '';
        previous=mode;
    }
    document.body.dataset.mode=mode;
    $('documents').hidden=images;
    $('images').hidden=!images;
    $('files').accept=images?acceptImages:'.pdf,application/pdf';
    $('file-heading').textContent=images?'图片文件':'PDF 文件';
    $('accept-hint').textContent=images?'支持 JPG、PNG、WebP':'支持多个文件';
    $('drag').textContent=images?'松开添加图片':'松开添加 PDF';
    for (const el of document.querySelectorAll('[data-for]')) el.hidden=!el.dataset.for.split(' ').includes(mode);
    $('quality-field').hidden=!(mode==='render'||mode==='format') || format==='png';
    const ranges = mode==='split' && split==='range';
    for (const item of documents) {
        if (item.splitRanges===ranges) continue;
        item.splitRanges=ranges;
        item.el.querySelector('.range-tip').hidden=!ranges;
        item.field.setAttribute('aria-label',ranges?'分割范围':'选择页码');
        item.field.placeholder=ranges?'分割范围，如 1-3, 4-6':'页码，如 1, 3-5';
        item.breaks=ranges && !item.error ? new Set(intervals(item.field.value,item.total).map(([first])=>first)) : undefined;
    }
}

export function exportState(queue,prefs) {
    const {mode,images,dpi,format,split,paper}=prefs;
    const total=images?queue.length:queue.reduce((n,item)=>n+item.pages.size,0);
    const invalid=!images && queue.some(item=>item.error);
    const type=format==='webp'?'WebP':format.toUpperCase();
    const compact={
        render:type+' · '+dpi+' DPI',format:type,merge:'文件名',
        compose:paper==='a4'?'PDF · A4':'PDF · 适合图片',
        split:split==='page'?'逐页分割':'按范围分割'
    };
    let summary=images?'共 '+total+' 张':'已选 '+total+' 页';
    let action=total>1?'转换并下载 ZIP':'转换并下载';
    let short=total?'下载 '+total+(images?' 张':' 页'):'选择页面';
    let disabled=!total;
    if (mode==='compose'||mode==='merge') {
        action=mode==='compose'?'生成 PDF':'合并 PDF';
        short=action;
        const count=images?queue.length:queue.filter(item=>item.pages.size).length;
        if(mode==='merge' && count<2) {
            disabled=true;
            summary='请至少选择两份 PDF';
            short='选择两份 PDF';
        } else summary=images?'共 '+total+' 页':count+' 份文件 · '+total+' 页';
    }
    if (mode==='split' && !invalid) {
        const parts=split==='page'?total:queue.reduce((n,item)=>n+intervals(item.field.value,item.total).length,0);
        action=parts>1?'分割并下载 ZIP':'导出 PDF';
        summary='导出 '+parts+' 份 PDF';
        short=parts?'下载 '+parts+' 份':'选择页面';
    }
    if (invalid) summary=short='请检查页码';
    return {action,short,summary,compact:compact[mode],disabled:invalid||disabled};
}
