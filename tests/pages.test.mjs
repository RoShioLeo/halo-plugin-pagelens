import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePages,pageRanges,uniqueBase,outputName,parseCuts,cutRanges} from '../web/pages.js';
import {splitRanges} from '../web/pdf-output.js';
import {withDensity} from '../web/density.js';

test('page ranges handle Chinese separators, sort and deduplicate',()=>{
    assert.deepEqual([...parsePages('3，1、2-4,7,9至10',10)],[1,2,3,4,7,9,10]);
    assert.equal(pageRanges(new Set([4,3,2,1,10,7,9])),'1-4, 7, 9-10');
    assert.equal(parsePages('',3).size,0);
    for(const invalid of ['1,','0','4-1','1.2','1e2','-2','1-999999','9-10','abc']) {
        assert.throws(()=>parsePages(invalid,9));
    }
});
test('cuts keep every page once, independent of selected pages',()=>{
    const item={total:10,cuts:parseCuts('7，3、7',10),pages:[2,4],range:'2-4,6-8'};
    assert.deepEqual(splitRanges(item,'cut'),[[1,3],[4,7],[8,10]]);
    assert.deepEqual(splitRanges(item,'page'),[[2,2],[4,4]]);
    assert.deepEqual(splitRanges(item,'range'),[[2,4],[6,8]]);
    assert.deepEqual(cutRanges(parseCuts('',1),1),[[1,1]]);
    assert.deepEqual(cutRanges(parseCuts('1, 2, 9',10),10),[[1,1],[2,2],[3,9],[10,10]]);
    for (const text of ['-1','0','1-5','3,','4.5','10','11','one']) {
        assert.throws(()=>parseCuts(text,10));
    }
    for(let mask=0;mask<512;mask++){
        const stops=new Set(Array.from({length:9},(_,i)=>i+1).filter(i=>mask & (1<<(i-1))));
        const output=cutRanges(stops,10);
        assert.equal(output.length,stops.size+1);
        assert.deepEqual(output.flatMap(([a,b])=>Array.from({length:b-a+1},(_,i)=>i+a)),[1,2,3,4,5,6,7,8,9,10]);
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
