import {openPdf,exportPage} from './renderer.js';
import {outputName} from './pages.js';
import {downloadZip} from './vendor/zip.js';

export async function convert(groups, options, signal, progress) {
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
    if (total === 1) {
        for await (const {input,name} of images()) return {blob:input,name};
    }
    if (!total) throw Error('请先选择要转换的页面');
    const blob = await downloadZip(images()).blob();
    signal.throwIfAborted();
    return {blob,name:(groups.length===1 ? groups[0].base : 'PDF 转图片')+'.zip'};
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
