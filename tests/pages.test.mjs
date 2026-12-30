import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePages,pageRanges,uniqueBase,outputName} from '../web/pages.js';
import {withDensity} from '../web/density.js';

test('page ranges handle Chinese separators, sort and deduplicate',()=>{
    assert.deepEqual([...parsePages('3，1、2-4,7,9至10',10)],[1,2,3,4,7,9,10]);
    assert.equal(pageRanges(new Set([4,3,2,1,10,7,9])),'1-4, 7, 9-10');
    assert.equal(parsePages('',3).size,0);
    for(const invalid of ['1,','0','4-1','1.2','1e2','-2','1-999999','9-10','abc']) {
        assert.throws(()=>parsePages(invalid,9));
    }
});
test('file names are safe and unique across a batch',()=>{
    const seen = new Set();
    assert.equal(uniqueBase('文献.pdf',seen),'文献');
    assert.equal(uniqueBase('文献.PDF',seen),'文献 (2)');
    assert.equal(uniqueBase('CON.pdf',seen),'_CON');
    assert.doesNotMatch(uniqueBase('../../abc.pdf',seen),/[\/]/);
    assert.equal(outputName({base:'文献',total:2000},3,'jpg'),'文献-0003.jpg');
});
test('set JFIF units and print resolution without duplicating header',async()=>{
    const blob = new Blob([new Uint8Array([255,216,255,217])],{type:'image/jpeg'});
    const first = await withDensity(blob,300);
    const second = await withDensity(first,600);
    assert.equal(first.size,second.size);
    const data = new DataView(await second.arrayBuffer());
    assert.equal(data.getUint8(13),1);
    assert.equal(data.getUint16(14),600);
    assert.equal(data.getUint16(16),600);
});
