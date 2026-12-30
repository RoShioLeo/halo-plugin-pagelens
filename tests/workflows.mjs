import {chromium} from 'playwright-core';
import {serve} from '../scripts/serve.mjs';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir='build/checks';
await mkdir(dir,{recursive:true});
const http=await serve();
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge'});
const page=await browser.newPage({viewport:{width:1240,height:800}});
page.setDefaultTimeout(9000);
const failures=[];
page.on('pageerror',e=>{console.error(e.message); failures.push(e.message);});
page.on('request',r=>{
    if(r.method()!=='GET'||!(r.url().startsWith(http.url)||/^(data|blob):/.test(r.url())))failures.push(r.url());
});
const mode=type=>page.locator('#modes label:has([value="'+type+'"])').click();
const setting=(name,value)=>page.locator('label:has(input[name="'+name+'"][value="'+value+'"])').click();
async function shot(label,width=1240,height=800) {
    await page.setViewportSize({width,height});
    await page.screenshot({path:join(dir,label+'.png'),animations:'disabled',fullPage:width>760});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    const offsets=await page.evaluate(()=>[...document.querySelectorAll('.segments:has(:checked)')].filter(s=>s.offsetWidth).map(s=>{
        const label=s.querySelector('label:has(:checked)').getBoundingClientRect();
        const thumb=getComputedStyle(s,'::before');
        return Math.max(Math.abs(parseFloat(thumb.width)-label.width),
            Math.abs(s.getBoundingClientRect().left+4+new DOMMatrix(thumb.transform).m41-label.left));
    }));
    assert.ok(offsets.every(n=>n<1),label+' alignment '+JSON.stringify(offsets));
}
async function download(path,selector='#export') {
    const [download]=await Promise.all([page.waitForEvent('download',{timeout:15000}),page.click(selector)]);
    await download.saveAs(join(dir,path));
    await page.waitForSelector('#export:visible');
    console.log('download',download.suggestedFilename());
    return download.suggestedFilename();
}
async function fixture(name,width,height,color,type) {
    const data=await page.evaluate(({width,height,color,type})=>{
        const c=document.createElement('canvas');
        c.width=width; c.height=height;
        const g=c.getContext('2d');
        g.fillStyle=color;
        g.fillRect(10,10,width-20,height-20);
        return c.toDataURL(type).split(',')[1];
    },{width,height,color,type});
    return {name,mimeType:type,buffer:Buffer.from(data,'base64')};
}
async function inspectPdf(name) {
    const bytes=await readFile(join(dir,name));
    return page.evaluate(async data=>{
        const lib=await import('./vendor/pdf.mjs');
        lib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',location.href).href;
        const task=lib.getDocument({data:Uint8Array.from(data)});
        const pdf=await task.promise;
        const result=[];
        for(let n=1;n<=pdf.numPages;n++) {
            const p=await pdf.getPage(n),v=p.getViewport({scale:1});
            const canvas=document.createElement('canvas');
            canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);
            await p.render({canvas,viewport:v}).promise;
            const rgba=[...canvas.getContext('2d').getImageData(v.width/2,v.height/2,1,1).data];
            result.push({size:[Math.round(v.width),Math.round(v.height)],rgba,
                text:(await p.getTextContent()).items.map(x=>x.str).join('')});
        }
        await task.destroy();
        return result;
    },[...bytes]);
}

try {
    await page.goto(http.url);
    const red=await fixture('日落.png',400,300,'#ee4422','image/png');
    const green=await fixture('青山.jpg',240,400,'#159953','image/jpeg');
    const blue=await fixture('天空.webp',320,320,'#3377dd','image/webp');
    await page.evaluate(()=>{window.transitions=0;document.addEventListener('transitionrun',e=>{
        if(e.propertyName==='transform' && e.pseudoElement==='::before')window.transitions++;
    });});
    await mode('format');
    await page.setInputFiles('#files',red);
    await page.waitForSelector('.image-row');
    await download('white.jpg');
    await setting('image-format','webp');
    await download('alpha.webp');
    await page.setInputFiles('#files',[green,blue]);
    await page.waitForSelector('.image-row:nth-child(3)');
    await setting('image-format','png');
    assert.equal(await page.isVisible('#quality-field'),false);
    await shot('format');
    await download('converted.zip');
    await mode('compose');
    assert.equal(await page.locator('.image-row').count(),3);
    await page.locator('.image-row').nth(1).getByRole('button',{name:/上移/}).click();
    await page.fill('#filename','图片合成');
    await page.locator('#filename').blur();
    await shot('compose');
    await page.locator('.image-open').first().click();
    await page.waitForSelector('#view-page canvas');
    await page.click('#next');
    await page.waitForSelector('#view-page canvas');
    assert.equal(await page.textContent('#view-number'),'2 / 3');
    await page.click('#close');
    assert.equal(await download('combined.pdf'),'图片合成.pdf');
    const pics=await inspectPdf('combined.pdf');
    assert.deepEqual(pics.map(p=>p.size),[[180,300],[300,225],[240,240]]);
    assert.ok(pics[0].rgba[1]>140 && pics[1].rgba[0]>220 && pics[2].rgba[2]>200);
    await setting('paper','a4');
    await setting('margin','10');
    await shot('compose-phone',390,844);
    await download('a4.pdf');
    const a4=await inspectPdf('a4.pdf');
    assert.deepEqual(a4.map(p=>p.size),[[595,842],[842,595],[595,842]]);
    await page.setViewportSize({width:1240,height:800});
    const rows=page.locator('.image-row');
    await rows.first().dragTo(rows.nth(2));
    assert.equal(await rows.nth(2).locator('button').first().getAttribute('title'),'青山.jpg');
    await mode('merge');
    const sample=await browser.newPage();
    await sample.setContent('<style>@page{size:3in 4in;margin:0}body{margin:0}section{padding:48px 24px;break-after:page;text-align:center}</style><section>First page</section><section>Second page</section><section>Third page</section><section>Fourth page</section>');
    const textPdf=await sample.pdf({preferCSSPageSize:true});
    await sample.setContent('<style>@page{size:3in 4in;margin:0}body{margin:0}section{padding:32px 24px;box-sizing:border-box;height:4in;break-after:page;background:#eef1e6;color:#33483c;font:16px sans-serif}section:nth-child(even){background:#faf0da}b{display:block;font-size:60px;margin-top:72px}</style>'+
        Array.from({length:10},(_,i)=>'<section>春日手记<b>'+String(i+1).padStart(2,'0')+'</b></section>').join(''));
    const ten=await sample.pdf({preferCSSPageSize:true,printBackground:true});
    await sample.close();
    await page.setInputFiles('#files',[{name:'文字.pdf',mimeType:'application/pdf',buffer:textPdf},
        {name:'图片合成.pdf',mimeType:'application/pdf',buffer:await readFile(join(dir,'combined.pdf'))}]);
    await page.waitForSelector('article:nth-child(2)');
    await page.waitForSelector('#export:enabled');
    await page.locator('.name').first().click();
    await page.locator('.range-line input[type=text]').first().fill('2,4');
    await page.locator('article').nth(1).getByRole('button',{name:/上移/}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.sheet canvas').length===4);
    await page.evaluate(()=>window.scrollTo(0,0));
    await shot('merge-phone',320,740);
    await shot('merge');
    await download('merged.pdf');
    const merged=await inspectPdf('merged.pdf');
    assert.equal(merged.length,5);
    assert.deepEqual(merged.slice(-2).map(p=>p.text),['Second page','Fourth page']);
    await mode('split');
    await page.locator('.remove').first().click();
    assert.equal(await page.isChecked('[name=split][value=cut]'),true);
    assert.equal(await page.isDisabled('#export'),true);
    await page.locator('[data-page="2"] .cut-mark').click();
    assert.equal(await page.inputValue('.cut-line input'),'2');
    assert.match(await page.textContent('.cut-preview'),/1–2、3–4/);
    await setting('split','page');
    assert.equal(await page.inputValue('.range-line input[type=text]'),'2,4');
    await page.locator('.range-line input[type=text]').first().fill('1-4');
    await download('single-pages.zip');
    await setting('split','range');
    await page.fill('.range-line input[type=text]','1-2，3-4');
    await page.locator('.range-line input[type=text]').blur();
    await page.waitForSelector('.sheet canvas');
    await shot('split');
    await download('ranges.zip');
    await page.fill('.range-line input[type=text]','2-3');
    await download('range.pdf');
    assert.deepEqual((await inspectPdf('range.pdf')).map(p=>p.text),['Second page','Third page']);
    assert.ok(await page.evaluate(()=>window.transitions>0));
    await mode('render');
    assert.equal(await page.inputValue('.range-line input[type=text]'),'2-3');
    await page.click('#clear');
    await page.setInputFiles('#files',{name:'春日手记.pdf',mimeType:'application/pdf',buffer:ten});
    await page.waitForSelector('.sheet canvas');
    await page.click('.range-line label');
    assert.equal(await page.inputValue('.range-line input[type=text]'),'');
    await mode('split');
    await setting('split','cut');
    await page.waitForFunction(()=>document.querySelectorAll('.sheet canvas').length===10);
    assert.equal(await page.isVisible('[data-page="10"] .cut-mark'),false);
    await page.fill('.cut-line input','10');
    assert.equal(await page.isDisabled('#export'),true);
    await page.fill('.cut-line input','7，3,3');
    await page.press('.cut-line input','Enter');
    assert.equal(await page.inputValue('.cut-line input'),'3, 7');
    await page.locator('[data-page="7"] .cut-mark').click();
    assert.equal(await page.inputValue('.cut-line input'),'3');
    await page.locator('[data-page="7"] .cut-mark').click();
    assert.match(await page.textContent('.cut-preview'),/1–3、4–7、8–10/);
    await page.mouse.move(0,0);
    await page.evaluate(()=>window.scrollTo(0,0));
    await shot('cut');
    await shot('cut-phone',390,844);
    await download('cuts.zip');
    await mode('render');
    assert.equal(await page.inputValue('.range-line input[type=text]'),'');
    await mode('split');
    assert.equal(await page.inputValue('.cut-line input'),'3, 7');
    await shot('cut-small',320,700);
    await page.setInputFiles('#files',{name:'附录.pdf',mimeType:'application/pdf',buffer:textPdf});
    await page.waitForSelector('article:nth-child(2) .cut-line');
    await page.waitForSelector('#export:enabled');
    await download('cuts-mixed.zip');
    await page.locator('.remove').nth(1).click();
    await mode('format');
    await shot('format-phone',360,760);
    await page.click('#mobile-settings');
    const before=await page.locator('[data-for="format"] .segments').boundingBox();
    await setting('image-format','jpg');
    const after=await page.locator('[data-for="format"] .segments').boundingBox();
    assert.equal(after.y,before.y);
    await page.click('#mobile-settings');
    await shot('format-tiny',320,700);
    assert.deepEqual(failures,[]);
    console.log('Image conversion, PDF composition, splitting, merging, slide alignment and privacy checks passed');
} catch(err) {
    console.error((await page.locator('body').innerText({timeout:1000}).catch(()=>'')).slice(-550));
    throw err;
} finally {
    await browser.close();
    http.close();
}
