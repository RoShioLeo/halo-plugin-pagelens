// Canvas uses browser-default print metadata. Write the requested density without re-encoding pixels.
function crc32(bytes) {
    let crc = -1;
    for (const byte of bytes) {
        crc ^= byte;
        for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ -1) >>> 0;
}

async function pngDensity(blob, dpi) {
    const data = new Uint8Array(21);
    const view = new DataView(data.buffer);
    view.setUint32(0, 9);
    data.set([112, 72, 89, 115], 4); // pHYs
    view.setUint32(8, Math.round(dpi / 0.0254));
    view.setUint32(12, Math.round(dpi / 0.0254));
    data[16] = 1;
    view.setUint32(17, crc32(data.subarray(4, 17)));
    // Replace an existing pHYs if present before the first IDAT chunk.
    let offset = 33;
    while (offset + 12 <= blob.size) {
        const header = new DataView(await blob.slice(offset, offset + 8).arrayBuffer());
        const type = header.getUint32(4);
        if (type === 0x49444154 || type === 0x70485973) {
            const end = type === 0x70485973 ? offset + 12 + header.getUint32(0) : offset;
            return new Blob([blob.slice(0, offset), data, blob.slice(end)], {type: blob.type});
        }
        offset += header.getUint32(0) + 12;
    }
    throw Error('PNG 编码失败');
}

export async function withDensity(blob, dpi) {
    if (blob.type === 'image/png') return pngDensity(blob, dpi);
    const head = new Uint8Array(await blob.slice(0, 18).arrayBuffer());
    const hasHeader = head[3] === 0xe0 && String.fromCharCode(...head.slice(6,10)) === 'JFIF';
    const jfif = hasHeader ? head : new Uint8Array([255,216,255,224,0,16,74,70,73,70,0,1,1,1,0,0,0,0]);
    jfif[13] = 1;
    const view = new DataView(jfif.buffer);
    view.setUint16(14,dpi);
    view.setUint16(16,dpi);
    return new Blob([jfif, blob.slice(hasHeader ? 18 : 2)], {type: blob.type});
}
