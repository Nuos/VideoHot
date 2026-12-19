const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const account={id:'a',name:'人物故事测试',platform:'channels',category:'人物故事',count:3};
  const commerce={status:'suspected',source:'transcript',suspected:true,product:'当归黑豆',reason:'结尾引导购买',model:'deepseek-v4-flash',reasons:['购买入口','价格促销'],excerpts:['小黄车','就29.9块']};
  const items=[{id:'1',title:'已提取的故事',has_transcript:true,commerce},{id:'2',title:'尚未提取的故事'},{id:'3',title:'已有分析',has_analysis:true},{id:'4',title:'只写过归档笔记',note:'C:/vault/old.md'}];
  await page.route('**/api/library/accounts',r=>r.fulfill({json:{items:[account]}}));
  await page.route('**/api/library/jobs',r=>r.fulfill({json:{items:[]}}));
  await page.route('**/api/library/accounts/a/seen',r=>r.fulfill({json:{ok:true}}));
  await page.route(/\/api\/library\/(?:accounts\/a\/)?works\?/,r=>r.fulfill({json:{account,total:4,items}}));
  await page.route('**/api/library/accounts/a/works/1/content',r=>r.fulfill({json:{title:'已提取的故事',account:account.name,platform:'channels',transcript:'小黄车',commerce,content:'# 标题\n\n## 原始发布文案\n\n小黄车\n\n## 口播逐字稿\n\n来源：测试\n\n她活到了112岁。链接在小黄车里，一罐就29.9块。<script>禁止执行</script>\n\n## 分析\n\n引用小黄车。'}}));
  await page.goto(process.env.WORKSPACE_TEST_URL||'http://127.0.0.1:7801');
  await page.locator('[data-split-account="a"]').click();await page.locator('tbody tr').first().waitFor();
  assert.equal(await page.locator('[data-read-work="1"]').count(),1);
  assert.equal(await page.locator('[data-read-work="2"]').count(),0);
  assert.equal(await page.locator('[data-read-work="3"]').count(),1);
  assert.equal(await page.locator('[data-read-work="4"]').count(),1);
  assert.equal(await page.locator('.badge-commerce').count(),1);
  await page.screenshot({path:'logs/commerce-desktop.png'});
  await page.locator('[data-read-work="1"]').click();await page.locator('mark.commerce-highlight').first().waitFor();
  assert.deepEqual(await page.locator('mark.commerce-highlight').allTextContents(),['小黄车','就29.9块']);
  assert.equal(await page.locator('#archiveContent script').count(),0);
  assert.match(await page.locator('#archiveContent').innerText(),/她活到了112岁/);
  await page.screenshot({path:'logs/commerce-reader.png'});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'logs/commerce-mobile.png'});
  assert.equal(await page.locator('#archiveContent').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await page.locator('#archiveDialog .archive-close').click();
  await page.evaluate(()=>showSettings());
  await page.locator('#model').waitFor();
  assert.equal(await page.locator('#model').inputValue(),'deepseek-v4-flash');
  assert.equal(await page.locator('#baseUrl').inputValue(),'https://api.deepseek.com');
  assert.equal(await page.locator('#key').inputValue(),'');
  assert.equal(await page.locator('#saveModelConfig').count(),1);
  let testRequest, savedConfigs=[];
  await page.route('**/api/config', async r=>{
    if(r.request().method()==='POST'){
      const body=r.request().postDataJSON();
      savedConfigs.push(body);
    }
    await r.continue();
  });
  await page.route('**/api/test_llm',r=>{
    testRequest=r.request().postDataJSON();
    if(testRequest.api_key==='bad-only-key'){
      return r.fulfill({json:{ok:false,msg:'API Key 无效'}});
    }
    return r.fulfill({json:{ok:true,msg:'连接成功'}});
  });
  // Failed test must NOT auto-save or clear the input.
  await page.locator('#key').fill('bad-only-key');
  await page.getByRole('button',{name:'测试模型连接',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#modelConnectionResult').textContent.includes('API Key 无效'));
  assert.equal(savedConfigs.length,0);
  assert.equal(await page.locator('#key').inputValue(),'bad-only-key');
  // Successful test auto-saves, clears #key, updates placeholder & refreshes top health card to ok.
  await page.locator('#key').fill('test-only-key');
  await page.getByRole('button',{name:'测试模型连接',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#modelConnectionResult').textContent.includes('连接成功') && document.querySelector('#modelConnectionResult').textContent.includes('自动保存'));
  assert.equal(testRequest.model,'deepseek-v4-flash');assert.equal(testRequest.api_key,'test-only-key');
  assert.equal(savedConfigs.length,1);assert.equal(savedConfigs[0].api_key,'test-only-key');
  assert.equal(await page.locator('#key').inputValue(),'');
  assert.equal(await page.locator('#key').getAttribute('placeholder'),'已保存，留空不修改');
  assert.match(await page.locator('#modelConfigStatus').innerText(),/已保存到本机/);
  await page.waitForFunction(()=>document.querySelector('#healthList li[data-health-key="llm"]')?.classList.contains('health-ok'));
  // Direct inline save button works for model updates too.
  await page.locator('#model').fill('deepseek-chat');
  assert.match(await page.locator('#modelConfigStatus').innerText(),/尚未保存/);
  await page.locator('#saveModelConfig').click();
  await page.waitForFunction(()=>document.querySelector('#modelConfigStatus').textContent.includes('已保存到本机'));
  assert.equal(savedConfigs.length,2);assert.equal(savedConfigs[1].model,'deepseek-chat');
  assert.deepEqual(errors,[]);
  console.log('PASS: saved-only buttons, sales badge, exact transcript-only highlights, escaped HTML, mobile fit, model save + auto-save on test');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
