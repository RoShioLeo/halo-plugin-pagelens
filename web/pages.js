// Cut positions are the last pages of consecutive parts, never a page selection.
export function parseCuts(input,total) {
    if(!input.trim())return new Set();
    const parts=input.trim().split(/[,，、]/).map(part=>part.trim());
    if(parts.some(n=>!/^\d+$/.test(n)))throw Error('用逗号分隔页码，如 3, 7');
    const numbers=parts.map(Number);
    if(numbers.some(n=>n<1||n>=total))throw Error('请填写 1 至 '+(total-1)+' 之间的页码');
    return new Set(numbers.sort((a,b)=>a-b));
}

export function cutRanges(cuts,total) {
    const ends=[...cuts].sort((a,b)=>a-b);
    ends.push(total);
    return ends.map((end,i)=>[i===0?1:ends[i-1]+1,end]);
}

export function intervals(input, total) {
    if (!input.trim()) return [];
    return input.trim().split(/[,，、]/).map(group=>{
        const parts = group.trim().match(/^(\d+)(?:\s*[-–—~至]\s*(\d+))?$/);
        if (!parts) throw Error('页码可填 1, 3-5');
        const first = Number(parts[1]), last = Number(parts[2] ?? first);
        if (first < 1 || last > total || first > total) throw Error('页码范围为 1–' + total);
        if (last < first) throw Error('起始页不能大于结束页');
        return [first,last];
    });
}

export function parsePages(input,total) {
    const pages = new Set();
    for (const [first,last] of intervals(input,total)) {
        for (let n = first; n <= last; n++) pages.add(n);
    }
    return new Set([...pages].sort((a,b)=>a-b));
}

export function pageRanges(pages,breaks=new Set()) {
    const sorted = [...pages].sort((a,b)=>a-b), groups = [];
    for (let i = 0; i < sorted.length; i++) {
        const start = sorted[i];
        while (sorted[i + 1] === sorted[i] + 1 && !breaks.has(sorted[i+1])) i++;
        groups.push(start === sorted[i] ? String(start) : start + '-' + sorted[i]);
    }
    return groups.join(', ');
}

export function uniqueBase(filename, used) {
    let raw = filename.replace(/\.pdf$/i, '').normalize('NFC')
        .replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_')
        .trim().replace(/^\.+|\.+$/g,'').trim();
    raw = Array.from(raw).slice(0, 48).join('').trim().replace(/\.+$/,'') || 'PDF';
    if (/^(aux|con|nul|prn|com\d|lpt\d)(\.|$)/i.test(raw)) raw = '_' + raw;
    let name = raw, n = 2;
    while (used.has(name.toLowerCase())) name = raw + ' (' + n++ + ')';
    used.add(name.toLowerCase());
    return name;
}

export function outputName(source, n, ext) {
    const index = String(n).padStart(Math.max(3, String(source.total).length), '0');
    return source.base + '-' + index + '.' + ext;
}
