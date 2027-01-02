const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1360,height:850},reducedMotion:'reduce'});
    page.setDefaultTimeout(9000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,300))});
    const landingUrl=process.env.VAULT_LANDING_TEST_URL || pathToFileURL(path.resolve(__dirname,'index.html')).href;
    const navigation={waitUntil:'domcontentloaded',timeout:45_000};
    await page.goto(landingUrl,navigation);
    const app=page.frameLocator('iframe');
    const shot=name=>page.screenshot({path:path.join(__dirname,'../.preview/'+name+'.png')});
    const pressed=()=>page.textContent('[data-tab][aria-pressed=true]');

    // Build output is ignored by Git, so every download must point to a published release.
    for (const link of await page.locator('a.btn[href^=http]').all())
      assert.match(await link.getAttribute('href'),/^https:\/\/github\.com\/FYI88\/my-vault\/releases\/download\//);

    // The page has no colour of its own.
    const tinted=await page.evaluate(()=>[...document.querySelectorAll('*')].flatMap(el=>{
      const s=getComputedStyle(el);
      return [s.color,s.backgroundColor,s.borderTopColor].filter(c=>{const [r,g,b]=c.match(/[\d.]+/g);return r!==g||g!==b});
    }));
    assert.deepEqual(tinted,[]);

    // Text is not selectable, except where you type.
    assert.deepEqual(await page.evaluate(()=>['h1','#plain'].map(s=>getComputedStyle(document.querySelector(s)).userSelect)),['none','text']);

    // Dark mode reaches the page, the ASCII ink and the sample vault, and is remembered.
    const ink=()=>page.evaluate(()=>{
      const c=document.getElementById('day'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let sum=0,n=0;
      for(let i=0;i<d.length;i+=4)if(d[i+3]>200){sum+=d[i];n++}
      return n?sum/n:-1;
    });
    const look=()=>page.evaluate(()=>getComputedStyle(document.documentElement).backgroundColor);
    await app.locator('.vault-photo-cell').first().waitFor();
    await page.waitForFunction(()=>{const c=document.getElementById('day');return c.width>300&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v>0)});
    const lightInk=await ink();
    assert.equal(await look(),'rgb(250, 250, 250)');
    await page.click('#theme');
    await app.locator('html.dark').waitFor();
    assert.equal(await look(),'rgb(12, 12, 12)');
    assert.ok(lightInk<110&&await ink()>150,'ASCII ink must flip: '+lightInk+' to '+await ink());
    await page.reload(navigation);
    await app.locator('.vault-photo-cell').first().waitFor();
    assert.equal(await look(),'rgb(12, 12, 12)');
    await app.locator('html.dark').waitFor();
    await shot('landing-dark');
    await page.click('#theme');
    await app.locator('html:not(.dark)').waitFor();

    // Reduced motion starts paused; the scene control still works.
    assert.equal(await page.textContent('#motion'),'Play');
    await page.click('#scene');
    assert.match(await page.textContent('#scene'),/Tide/);
    await page.click('#motion');
    assert.equal(await page.textContent('#motion'),'Pause');
    await page.click('#motion');

    // Scroll story: three steps, each with something drawn, and stars behind the page.
    const drawn=id=>page.evaluate(i=>{const c=document.getElementById(i);return c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((v,k)=>k%4===3&&v>0).length},id);
    assert.ok(await drawn('sky')>200);
    const seenFrames=[];
    for(const [at,step] of [[.05,'1'],[.5,'2'],[.98,'3']]){
      await page.evaluate(t=>{const s=document.getElementById('story');scrollTo({top:s.offsetTop+(s.offsetHeight-innerHeight)*t,behavior:'instant'})},at);
      await page.locator('#story[data-step="'+step+'"]').waitFor();
      await page.waitForTimeout(150);
      seenFrames.push(await drawn('seal'));
    }
    assert.ok(seenFrames.every(n=>n>5000)&&new Set(seenFrames).size===3,'story frames: '+seenFrames);

    const screenshots=page.locator('#windows img');
    assert.equal(await screenshots.count(),3);
    for (const screenshot of await screenshots.all()) {
      await screenshot.scrollIntoViewIfNeeded();
      await page.waitForFunction(img=>img.complete&&img.naturalWidth>0,await screenshot.elementHandle());
    }

    // Photo wall: built on approach, and the page still scrolls over it.
    await page.locator('#wall').scrollIntoViewIfNeeded();
    await page.locator('#photos canvas').waitFor();
    await page.waitForTimeout(1500);
    await shot('landing-wall');
    const top=await page.evaluate(()=>scrollY);
    await page.mouse.move(680,400);
    await page.mouse.wheel(0,300);
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(()=>scrollY)>top,'wall must not trap scrolling');

    // The sample fills the screen, and every photo is in view without scrolling.
    await page.evaluate(()=>document.getElementById('sample').scrollIntoView({behavior:'instant'}));
    await app.locator('.vault-photo-cell').nth(8).waitFor();
    await page.waitForTimeout(700);
    const size=await page.locator('#sample').boundingBox();
    assert.ok(size.width>1360*.95&&size.height>850*.93,'sample size '+JSON.stringify(size));
    assert.ok(Math.abs(size.y-(850-size.height)/2)<4,'the jump link must show the whole window: '+JSON.stringify(size));
    const last=await app.locator('.vault-photo-cell').nth(8).boundingBox();
    assert.ok(last.y+last.height<=850,'last photo ends at '+(last.y+last.height));

    // Sample vault: search, viewer, every tab, reset.
    await app.locator('.vault-photo-cell').first().waitFor();
    await app.locator('#searchInput').fill('fuji');
    await page.waitForTimeout(400);
    assert.equal(await app.locator('.vault-photo-cell').count(),1);
    await app.locator('.vault-photo-cell').first().click();
    await app.locator('#itemImg').waitFor();
    await app.locator('#itemBackBtn').click();
    await page.click('[data-tab=gallery]');
    await app.locator('#phantomGallery').waitFor();
    await page.click('[data-tab=journal]');
    await app.locator('#journalEntry').waitFor();
    assert.equal(await pressed(),'Journal');
    // A to-do can be ticked, writing saves itself, and search covers every year.
    await app.getByRole('button',{name:'Mark done: Send Mika the jetty photo'}).click();
    await app.getByRole('button',{name:'Mark done: Send Mika the jetty photo'}).waitFor({state:'detached'});
    assert.match(await app.locator('#journalEntry').inputValue(),/\[x\] Send Mika/);
    await app.locator('#journalEntry').fill('A new line about cedar trees');
    await app.locator('#journalSaveBtn').getByText('Saved',{exact:true}).waitFor();
    await app.locator('#journalSearchInput').fill('fuji');
    await page.waitForTimeout(400);
    assert.equal(await app.locator('.jr-row').count(),1);
    await app.locator('.jr-row').click();
    assert.match(await app.locator('#journalEntry').inputValue(),/go and see Fuji/);
    await shot('landing-journal');
    await page.click('[data-tab=secrets]');
    await app.locator('#secretsList').getByText('Rail pass').first().click();
    await app.locator('#secretsDetail').getByText('Hotel bookings uses this same password').waitFor();
    await app.locator('#secretsList').getByText('Airline account').click();
    await page.waitForTimeout(600);
    assert.match(await app.locator('.sv-code').textContent(),/^\d{3} \d{3}$/);
    assert.equal((await app.locator('#secretsDetail').textContent()).includes('Kite-Lantern'),false);
    await shot('landing-secrets');
    await page.click('#reset');
    await app.locator('.vault-photo-cell').first().waitFor();
    assert.equal(await pressed(),'Files');

    // Encryption: output changes on every keystroke, is 16 bytes longer, and hides the text.
    const dump=()=>page.textContent('#dump');
    const before=await dump();
    await page.fill('#plain','hello');
    await page.waitForFunction(()=>document.getElementById('count').textContent.startsWith('5 bytes in, 21 bytes out'));
    const first=await dump();
    assert.notEqual(first,before);
    await page.fill('#plain','');
    await page.fill('#plain','hello');
    await page.waitForFunction(old=>document.getElementById('dump').textContent!==old&&document.getElementById('count').textContent.startsWith('5'),first);
    assert.equal((await dump()).includes('hello'),false);
    await page.fill('#plain','<img src=x onerror=alert(1)>');
    assert.equal(await page.locator('#dump img').count(),0);

    await page.locator('#whole').scrollIntoViewIfNeeded();
    await page.locator('#whole.whole').waitFor();

    for (const width of [320,390,768,1024]) {
      await page.setViewportSize({width,height:844});
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,'overflow at '+width);
    }
    await page.setViewportSize({width:390,height:844});
    await page.reload(navigation);
    await app.locator('.vault-photo-cell').first().waitFor();
    await page.waitForTimeout(800);
    await shot('mobile');
    await page.click('[data-tab=secrets]');
    await app.locator('#secretsList').getByText('Travel card').click();
    await app.locator('#secretsDetail').getByText('Expires 09/29').waitFor();
    await app.locator('.sv-back').click();
    await app.locator('#secretsList').getByText('Bike lock').waitFor();
    assert.deepEqual(errors,[]);
    console.log('Desktop and mobile checks passed.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exit(1)});
