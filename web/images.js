import {release} from './renderer.js';
import {uniqueBase} from './pages.js';

export const acceptImages = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
const formats = {jpg:'image/jpeg',png:'image/png',webp:'image/webp'};

async function decode(file) {
    const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer());
    const magic = String.fromCharCode(...bytes);
    if (!(bytes[0]===255 && bytes[1]===216 && bytes[2]===255 ||
        magic.startsWith('\x89PNG\r\n\x1a\n') || (magic.startsWith('RIFF') && magic.slice(8)==='WEBP'))) {
        throw Error('请选择 JPG、PNG 或 WebP 图片');
    }
    try {
        return await createImageBitmap(file,{imageOrientation:'from-image'});
    } catch {
        throw Error('图片无法读取');
    }
}

export async function imageCanvas(file,edge=0,white=false) {
    const image = await decode(file);
    const canvas = document.createElement('canvas');
    try {
        const {width,height} = image;
        if(!width || !height || width*height>48_000_000 || Math.max(width,height)>16384) {
            throw Error('图片尺寸过大或无效');
        }
        const scale = edge ? Math.min(1,edge/Math.max(width,height)) : 1;
        canvas.width = Math.max(1,Math.round(width*scale));
        canvas.height = Math.max(1,Math.round(height*scale));
        const ctx = canvas.getContext('2d');
        if(!ctx) throw Error('没有足够空间处理这张图片');
        if(white) {
            ctx.fillStyle = '#fff';
            ctx.fillRect(0,0,canvas.width,canvas.height);
        }
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        return {canvas,width,height};
    } catch(error) {
        release(canvas);
        throw error;
    } finally {
        image.close();
    }
}

export async function readImage(file,names) {
    const {canvas,width,height} = await imageCanvas(file,144);
    try {
        const thumbnail = canvas.toDataURL('image/png');
        const base = uniqueBase(file.name.replace(/\.(jpe?g|png|webp)$/i,''),names);
        return {file,base,width,height,thumbnail};
    } finally { release(canvas); }
}

export async function encodeImage(file,format,quality,signal) {
    signal.throwIfAborted();
    const {canvas} = await imageCanvas(file,0,format==='jpg');
    try {
        signal.throwIfAborted();
        const mime = formats[format];
        const blob = await new Promise(resolve=>canvas.toBlob(resolve,mime,quality/100));
        signal.throwIfAborted();
        if(!blob || blob.type!==mime) throw Error('浏览器不支持此格式，请更换输出格式');
        return blob;
    } finally { release(canvas); }
}

export async function* convertImages(items,options,signal,report) {
    let done=0;
    for(const item of items) {
        report(done,items.length,item);
        const input=await encodeImage(item.file,options.format,options.quality,signal);
        yield {name:item.base+'.'+options.format,input};
        report(++done,items.length,item);
    }
}
