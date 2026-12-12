const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT);
const root=process.cwd(), target='docs/auditoria-astra';
const m={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
const s=http.createServer((q,r)=>{
  try {
    const url=new URL(q.url,'http://localhost');
    const before = url.pathname.startsWith('/antes/') && process.env.BEFORE_ROOT;
    const prefix = before ? path.resolve(process.env.BEFORE_ROOT) : root;
    let f=path.resolve(prefix,'.'+(before ? url.pathname.slice(6) : url.pathname));
    if(f!==prefix&&!f.startsWith(prefix+'/')) return r.writeHead(404).end();
    if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');
    r.setHeader('Content-Type',m[path.extname(f)]||'application/octet-stream');
    r.end(fs.readFileSync(f));
  }catch{r.writeHead(404).end();}
});
(async()=>{
  let b;
  try{
    await new Promise(r=>s.listen(0,'127.0.0.1',r));
    const origin='http://127.0.0.1:'+s.address().port;
    b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
    for(const [label,width,height] of [['desktop',1440,900],['movil',390,844]]){
      for(const js of [false,true]){
        const ctx=await b.newContext({javaScriptEnabled:js,viewport:{width,height},locale:'es-AR',reducedMotion:'reduce'});
        await ctx.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
        const p=await ctx.newPage();
        if(js&&process.env.BEFORE_ROOT&&!process.env.SKIP_CAPTURE){
          await p.goto(origin+'/antes/');
          await p.locator('h1 [data-lang="es"]').waitFor();
          await p.waitForLoadState('networkidle');
          await p.screenshot({path:target+'/antes-'+label+'.jpg',quality:62});
        }
        await p.goto(origin+(js?'/?lang=en':'/'));
        await p.waitForLoadState('networkidle');
        assert.match(await p.locator('h1').innerText(),js?/Ideas to\s+explore/:/Ideas para\s+explorar/);
        assert.equal(await p.locator('html').getAttribute('lang'),js?'en-GB':'es-AR');
        assert.equal(await p.locator('h1 [data-lang="en"]').isVisible(),js);
          await p.waitForLoadState('networkidle');
        assert.equal(await p.locator('h1 [data-lang="es"]').isVisible(),!js);
          await p.waitForLoadState('networkidle');
        assert(!await p.locator('.hero-actions [data-ai-open]').count());
        const order=await p.locator('main section').evaluateAll(nodes=>nodes.map(n=>n.id||n.className));
        assert(order.indexOf('trabajo')<order.indexOf('section intelligence-section'));
        if(js){
          assert.match(await p.title(),/Creative product lab/);
          await p.getByRole('button',{name:'ES',exact:true}).click();
          assert.match(await p.title(),/Laboratorio creativo/);
          assert.equal(await p.locator('html').getAttribute('lang'),'es-AR');
          assert.equal(new URL(p.url()).searchParams.has('lang'),false);
          assert.equal(await p.locator('h1 [data-lang="en"]').isVisible(),false);
          await p.waitForLoadState('networkidle');
          if(!process.env.SKIP_CAPTURE) await p.screenshot({path:target+'/despues-'+label+'.jpg',quality:62});
          await p.getByRole('button',{name:'EN',exact:true}).click();
          assert.equal(new URL(p.url()).searchParams.get('lang'),'en');
          assert.equal(await p.locator('h1 [data-lang="en"]').isVisible(),true);
          await p.waitForLoadState('networkidle');
        }else{
          assert.equal(await p.locator('.language-switch').isVisible(),false);
          assert.equal(await p.locator('.main-nav').isVisible(),true);
          assert.equal(await p.locator('#ingenieria-reciente .reveal').first().evaluate(el=>getComputedStyle(el).opacity),'1');
          assert.equal(await p.locator('[data-contact-form]').isVisible(),false);
          assert.equal(await p.getByRole('link',{name:'LinkedIn',exact:false}).first().isVisible(),true);
        }
        console.log(label,js?'selector ES/EN y ?lang=en OK':'sin JS: español, navegación y proyectos visibles');
        await ctx.close();
      }
    }
  } finally { await b?.close();s.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
