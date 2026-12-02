const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch();
 try {
 const page = await browser.newPage({viewport:{width:1920,height:1000},colorScheme:'dark'});
 await page.addInitScript(()=>localStorage.setItem('flowstock-theme','dark'));
 await page.routeWebSocket(/\/socket\.io\//, ws => { ws.send('0'+JSON.stringify({sid:'layout-check',upgrades:[],pingInterval:25000,pingTimeout:20000})); ws.onMessage(message=>{if(message==='40')ws.send('40'+JSON.stringify({sid:'layout-check'}));}); });
 await page.route(/\/api\/v1\//,async route=>{
  const path=new URL(route.request().url()).pathname;
  let data={};
  if(path.endsWith('/auth/me'))data={id:9002,name:'Layout check',email:'layout@example.invalid',role:'SUPER_ADMIN',permissions:[]};
  else if(path.endsWith('/warehouses'))data={items:[{id:1,name:'Central Distribution Hub',status:'ACTIVE'}],pagination:{hasNextPage:false,totalPages:1,totalItems:1,page:1}};
  else if(path.endsWith('/notifications'))data={items:[],pagination:{totalItems:0,totalPages:1,page:1}};
  else if(path.endsWith('/reports/sales'))data={orders:[{id:1,orderNumber:'SO-2026-0001',customer:{name:'Acme Enterprises'},warehouse:{name:'Central Distribution Hub'},status:'CONFIRMED',total:1187.98}]};
  else if(path.includes('/reports/'))data={items:[]};
  await route.fulfill({json:{success:true,data}});
 });
 await page.goto('http://localhost:3000/reports');
 await page.getByRole('button',{name:'Sales',exact:true}).click();
 await page.getByRole('combobox',{name:'Report warehouse',exact:true}).selectOption('1');
 await page.getByText('SO-2026-0001',{exact:true}).waitFor();
 async function measure(width){
   await page.setViewportSize({width,height:1000});
   return page.evaluate(()=>{
    const rectangle=element=>{const r=element.getBoundingClientRect();return{top:r.top,height:r.height,width:r.width}};
    const byLabel=text=>{const label=[...document.querySelectorAll('label')].find(element=>element.textContent===text);return document.getElementById(label.htmlFor)};
    return {viewport:innerWidth,warehouse:rectangle(document.querySelector('input[aria-label="Search Report warehouse"]')),start:rectangle(byLabel('Start date')),end:rectangle(byLabel('End date (inclusive)')),overflow:document.documentElement.scrollWidth>innerWidth};
   });
 }
 const results=[];
 for(const width of [1920,1280,390])results.push(await measure(width));
 console.log(JSON.stringify(results,null,2));
 if(process.env.VERIFY_SPACING==='true'){
  for(const result of results){assert.ok(Math.abs(result.start.height-result.warehouse.height)<=2,'Start-date height differs from standard input');assert.ok(Math.abs(result.end.height-result.warehouse.height)<=2,'End-date height differs from standard input');assert.equal(result.overflow,false);if(result.viewport>=640){assert.ok(Math.abs(result.start.top-result.warehouse.top)<=1,'Start date is not top aligned');assert.ok(Math.abs(result.end.top-result.warehouse.top)<=1,'End date is not top aligned');}}
  await page.setViewportSize({width:1920,height:1000});
  await page.screenshot({path:'.verification/report-spacing.png',fullPage:true});
  console.log('Report filter spacing verified on desktop and mobile.');
 }
 } finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1)});
