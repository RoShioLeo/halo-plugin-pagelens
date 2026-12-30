import {chromium} from 'playwright-core';
import {serve} from '../scripts/serve.mjs';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const target='build/checks';
await mkdir(target,{recursive:true});
const http=await serve();
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge',headless:true});
try {
    const sample = await browser.newPage();
    const titles=['江南春日','湖上行舟','城南花事','茶山小径','山间小雨','日落归途'];
    const colors=['#c7d8cd','#d1dfeb','#ebd0c6','#dce2bf','#b6c9cd','#f4dda8'];
    const notes=['燕子来时，柳叶才展开。','风从湖面吹来。','细雨打湿了青石板。','穿过一片新茶。','竹叶上的雨滴落在手心。','天色渐晚，车站亮起了灯。'];
    const pages=titles.map((title,i)=>'<section style="--bg:'+colors[i]+'"><small>春日手记  /  0'+(i+1)+'</small><h1>'+title+'</h1><p>'+notes[i]+'</p><div class="hills"><i></i></div></section>').join('');
    await sample.setContent('<style>@page{size:4in 5in;margin:0}*{box-sizing:border-box}body,h1{margin:0}section{position:relative;overflow:hidden;background:var(--bg);height:5in;padding:32px;color:#2e4a46;break-after:page;font-family:serif}section:last-of-type{break-after:auto}small{letter-spacing:.16em}h1{font-size:48px;margin-top:32px}p{font-size:15px;letter-spacing:.1em} .hills{position:absolute;inset:51% 0 0;background:linear-gradient(170deg,transparent 54%,#38584c 54%),linear-gradient(13deg,transparent 47%,#62806c 47% 58%,transparent 58%),linear-gradient(-21deg,#839c8788 57%,transparent 57%)}i{position:absolute;top:-40px;right:46px;border-radius:50%;width:64px;height:64px;background:#fff2bd;z-index:-1}section{isolation:isolate}</style>'+pages);
    const buffer=await sample.pdf({preferCSSPageSize:true,printBackground:true,path:join(target,'sample.pdf')});
    await sample.evaluate(()=>{ document.body.innerHTML = document.body.innerHTML.repeat(3); });
    const large = await sample.pdf({preferCSSPageSize:true,printBackground:true});
    await sample.close();
    const file={name:'春日手记.pdf',mimeType:'application/pdf',buffer};
    const page=await browser.newPage({viewport:{width:1360,height:850},deviceScaleFactor:1});
    page.setDefaultTimeout(9000);
    const errors=[],outbound=[];
    page.on('pageerror',e=>{console.error('page',e.message);errors.push(e.message)});
    page.on('console',m=>{if(m.type()==='error'||m.type()==='warning') console.log(m.text().slice(0,220))});
    page.on('request',req=>{
        const local = req.url()===http.url.slice(0,-1) || req.url().startsWith(http.url);
        if(req.method()!=='GET'||!(local||req.url().startsWith('blob:')||req.url().startsWith('data:')))outbound.push(req.url());
    });
    const slashless = await page.goto(http.url.slice(0,-1));
    assert.equal(slashless.status(),200);
    assert.equal(page.url(),http.url.slice(0,-1));
    assert.equal(await page.locator('#pick').isEnabled(),true);
    assert.equal((await page.goto(http.url)).status(),200);
    const home = page.getByRole('link', {name:'返回主站'});
    const appearance = page.locator('#appearanceToggle');
    assert.equal(await home.getAttribute('href'),'/');
    for (const width of [1360,761,760,390]) {
        await page.setViewportSize({width,height:850});
        const header = await page.locator('.site-nav').boundingBox();
        assert.equal(header.height,width<=760?66:78);
        for (const control of [home,appearance]) {
            const box = await control.boundingBox();
            assert.ok(box.width>=44 && box.height===44);
            assert.equal((await control.locator('svg:visible').boundingBox()).width,18);
            await control.hover();
            assert.equal(await control.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
            assert.deepEqual(await control.boundingBox(),box);
        }
    }
    await page.mouse.move(1,1);
    await page.keyboard.press('Tab');
    assert.ok(await home.evaluate(el=>el.matches(':focus-visible')));
    await page.keyboard.press('Tab');
    assert.ok(await appearance.evaluate(el=>el.matches(':focus-visible')));
    for (const mode of ['light','dark','system']) {
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('html').getAttribute('data-color-mode'),mode);
        assert.equal(await appearance.locator('svg:visible').getAttribute('data-color-mode-icon'),mode);
    }
    async function snap(label,width,height=850){
        await page.setViewportSize({width,height});
        await page.evaluate(()=>document.fonts.ready);
        const w=await page.evaluate(()=>document.documentElement.scrollWidth);
        assert.ok(w<=width,'overflow '+label+' '+w);
        await page.screenshot({path:join(target,label+'.png'),fullPage:width>760,animations:'disabled'});
    }
    await snap('empty',1360);
    await snap('phone-empty',390,844);
    await page.setViewportSize({width:1360,height:850});
    await page.setInputFiles('#files',file);
    await page.waitForSelector('.sheet canvas');
    await page.waitForFunction(()=>document.querySelectorAll('.sheet canvas').length===6);
    await page.click('.sheet');
    assert.equal(await page.inputValue('.range-line input[type=text]'),'2-6');
    await page.click('.range-line label');
    assert.equal(await page.inputValue('.range-line input[type=text]'),'1-6');
    await page.fill('.range-line input[type=text]','1, 3-5');
    await page.locator('.range-line input[type=text]').blur();
    await snap('desktop',1360);
    await snap('phone',390,844);
    await page.click('#mobile-settings');
    assert.equal(await page.isVisible('#settings'),true);
    await snap('phone-settings',390,844);
    await page.click('#mobile-settings');
    await page.click('#appearanceToggle');
    await page.click('#appearanceToggle');
    await snap('dark',1360);
    await page.click('#appearanceToggle');
    await page.click('.caption button');
    await page.waitForSelector('#view-page canvas');
    await page.click('#next');
    await page.waitForSelector('#view-page canvas');
    assert.equal(await page.textContent('#view-number'),'2 / 6');
    async function download(action,filename) {
        const [file]=await Promise.all([page.waitForEvent('download',{timeout:20000}),action()]);
        await file.saveAs(join(target,filename));
        console.log(filename,file.suggestedFilename());
        await page.waitForSelector('#export:visible');
        return file.suggestedFilename();
    }
    assert.equal(await download(()=>page.click('#save-page'),'one.jpg'),'春日手记-002.jpg');
    await page.fill('.range-line input[type=text]','9');
    assert.equal(await page.isDisabled('#export'),true);
    await page.fill('.range-line input[type=text]','1, 3-5');
    await page.click('label:has([value=png])');
    await page.click('label:has([value="150"])');
    await page.setInputFiles('#files',file);
    await page.waitForSelector('article:nth-child(2) .sheet canvas');
    await snap('multiple',320,700);
    await download(()=>page.click('#export'),'pages.zip');
    await page.click('#clear');
    await page.setInputFiles('#files',{name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('invalid')});
    await page.waitForSelector('#input-status.error');
    await page.setInputFiles('#files',file);
    await page.waitForSelector('.sheet canvas');
    await page.click('#mobile-settings');
    await page.click('label:has([value="600"])');
    await page.click('#export');
    await page.click('#cancel');
    await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('已取消'));
    await page.fill('.range-line input[type=text]','2');
    await download(()=>page.click('#export'),'one.png');
    const png=await readFile(join(target,'one.png'));
    assert.equal(png.readUInt32BE(16),2400);
    assert.equal(png.readUInt32BE(20),3000);
    assert.equal(png.readUInt32BE(png.indexOf('pHYs')+4),23622);
    const jpg=await readFile(join(target,'one.jpg'));
    assert.equal(jpg.readUInt16BE(14),300);
    await page.click('#clear');
    await page.evaluate(bytes=>{
        const data = new DataTransfer();
        data.items.add(new File([Uint8Array.from(bytes)],'长文档.pdf',{type:'application/pdf'}));
        document.querySelector('#empty').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}));
    },Array.from(large));
    await page.waitForSelector('.sheet canvas');
    assert.equal(await page.locator('.tile').count(),12);
    await page.click('[aria-label="下一组"]');
    await page.waitForSelector('.sheet canvas');
    assert.equal(await page.locator('.tile').count(),6);
    await page.locator('.sheet').first().click();
    assert.equal(await page.inputValue('.range-line input[type=text]'),'1-12, 14-18');
    await page.locator('#modes label:has([value=split])').click();
    await page.locator('[data-page="13"] .cut-mark').click();
    await page.click('[aria-label="上一组"]');
    await page.locator('[data-page="12"] .cut-mark').click();
    assert.equal(await page.inputValue('.cut-line input'),'12, 13');
    await page.click('[aria-label="下一组"]');
    assert.equal(await page.locator('[data-page="13"] input').isChecked(),true);
    assert.equal(await page.textContent('.cut-preview'),'第 1–12、13、14–18 页');
    await page.click('.remove');
    await page.waitForSelector('#empty');
    assert.deepEqual(outbound,[]);
    assert.deepEqual(errors,[]);
    console.log('Downloads, cancellation, local requests and layouts OK');
} catch(e) {
    const p=browser.contexts().at(-1)?.pages().at(-1);
    if(p) console.error((await p.locator('body').innerText({timeout:1000}).catch(()=>'' )).slice(0,600));
    throw e;
} finally {
    await browser.close();
    http.close();
}
