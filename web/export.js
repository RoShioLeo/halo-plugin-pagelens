import {openPdf,exportPage} from './renderer.js';
import {outputName} from './pages.js';
import {downloadZip} from './vendor/zip.js';
import {convertImages} from './images.js';
import {compose,merge,split,splitRanges} from './pdf-output.js';

export async function convert(groups, options, signal, progress) {
    if (!groups.length) throw Error('请先选择文件');
    if (options.mode==='compose') return compose(groups,options,signal,progress);
    if (options.mode==='merge') return merge(groups,options,signal,progress);
    if (options.mode==='format') {
        return collect(convertImages(groups,options,signal,progress),groups.length,'图片转换',signal);
    }
    if (options.mode==='split') {
        const total=groups.reduce((sum,item)=>sum+splitRanges(item,options.split).length,0);
        return collect(split(groups,options,signal,progress),total,'分割文档',signal);
    }
    const total = groups.reduce((sum,g)=>sum+g.pages.length,0);
    let done = 0;
    async function* images() {
        for (const source of groups) {
            const doc = await openPdf(source.file, signal);
            try {
                for (const n of source.pages) {
                    signal.throwIfAborted();
                    progress(done, total, source, n);
                    const input = await exportPage(doc,n,options,signal);
                    signal.throwIfAborted();
                    done++;
                    yield {name:outputName(source,n,options.format),input,lastModified: new Date()};
                    progress(done, total, source, n);
                }
            } finally {
                await doc.destroy();
            }
        }
    }
    return collect(images(),total,groups.length===1 ? groups[0].base : 'PDF 转图片',signal);
}

async function collect(entries,total,base,signal) {
    if (total === 1) {
        for await (const {input,name} of entries) return {blob:input,name};
    }
    if (!total) throw Error('请先选择要转换的页面');
    const blob = await downloadZip(entries).blob();
    signal.throwIfAborted();
    return {blob,name:base+'.zip'};
}

export function save({name,blob}) {
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.download = name;
    link.href = url;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
}
