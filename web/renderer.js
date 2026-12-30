import {withDensity} from './density.js';

const asset = path => new URL('./vendor/' + path, import.meta.url).href;
const files = {
    cMapUrl: asset('cmaps/'), cMapPacked: true,
    standardFontDataUrl: asset('standard_fonts/'), wasmUrl: asset('wasm/'), iccUrl: asset('iccs/')
};

export async function openPdf(file, signal) {
    const pdfjs = await import('./vendor/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = asset('pdf.worker.mjs');
    signal.throwIfAborted();
    const data = new Uint8Array(await file.arrayBuffer());
    signal.throwIfAborted();
    const task = pdfjs.getDocument({data, ...files});
    const destroy = () => { task.destroy().catch(()=>{}); };
    signal.addEventListener('abort', destroy, {once:true});
    try {
        const doc = await task.promise;
        if (doc.isPureXfa) throw Error('暂不支持动态 XFA 表单');
        // PDF.js 6 releases the worker through the original loading task.
        return {
            numPages: doc.numPages,
            getPage: n => doc.getPage(n),
            destroy: () => task.destroy()
        };
    } catch (error) {
        destroy();
        signal.throwIfAborted();
        if (error.name === 'PasswordException') throw Error('请先在本机解锁 PDF，再添加文件');
        if (error.name === 'InvalidPDFException') throw Error('文件损坏或不是有效的 PDF');
        throw error;
    } finally {
        signal.removeEventListener('abort', destroy);
    }
}

export async function renderPage(doc, number, options, signal) {
    signal.throwIfAborted();
    const page = await doc.getPage(number);
    signal.throwIfAborted();
    const original = page.getViewport({scale:1});
    const scale = options.dpi ? options.dpi/72 : options.edge/Math.max(original.width,original.height);
    const viewport = page.getViewport({scale});
    const width = Math.max(1,Math.round(viewport.width)), height = Math.max(1,Math.round(viewport.height));
    const canvas = document.createElement('canvas');
    try {
        if (!Number.isFinite(width * height) || width * height > 48_000_000 || Math.max(width,height) > 16384) {
            throw Error('页面尺寸过大，请降低分辨率');
        }
        canvas.width = width;
        canvas.height = height;
        if (!canvas.getContext('2d')) throw Error('请降低分辨率后重试');
        const render = page.render({canvas, viewport, background:'#ffffff'});
        const cancel = () => render.cancel();
        signal.addEventListener('abort', cancel, {once:true});
        try { await render.promise; }
        finally { signal.removeEventListener('abort', cancel); }
        signal.throwIfAborted();
        return canvas;
    } catch (error) {
        release(canvas);
        signal.throwIfAborted();
        throw error;
    } finally {
        page.cleanup();
    }
}

export function release(canvas) {
    canvas.width = canvas.height = 0;
}

export async function exportPage(doc, page, options, signal) {
    const canvas = await renderPage(doc, page, options, signal);
    try {
        const mime = options.format === 'jpg' ? 'image/jpeg' : 'image/png';
        const blob = await new Promise(resolve=>canvas.toBlob(resolve, mime, options.quality / 100));
        signal.throwIfAborted();
        if (!blob || blob.type !== mime) throw Error('图片生成失败，请降低分辨率后重试');
        return await withDensity(blob,options.dpi);
    } finally {
        release(canvas);
    }
}
