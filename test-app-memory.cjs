// Exercise the actual browser scripts through public wallpaper callbacks and DOM output.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Reports=require('./wallpaper/reports.js');
const key='alpaca-node.memory.v1';
const epoch=Date.parse('2026-10-29T00:00:00Z');

class Element {
  constructor(tag='div'){
    this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.hidden=false;this.disabled=false;this.text='';this.parentElement=null;this.listeners=new Map();
    this.offsetHeight=48;this.offsetWidth=500;this.width=420;this.height=560;
    const names=new Set();
    this.classList={toggle:(name,on)=>{if(on===undefined)on=!names.has(name);if(on)names.add(name);else names.delete(name);},remove:name=>names.delete(name)};
    this.style={setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}};
  }
  set textContent(value){this.text=String(value);this.children=[];}
  get textContent(){return this.text+this.children.map(item=>item.textContent).join('');}
  setAttribute(name,value){this[name]=String(value);}
  addEventListener(name,callback){if(!this.listeners.has(name))this.listeners.set(name,[]);this.listeners.get(name).push(callback);}
  dispatchEvent(event){for(const callback of this.listeners.get(event.type)||[])callback(event);return true;}
  click(){if(!this.disabled)this.dispatchEvent({type:'click'});}
  append(...items){for(const item of items){item.parentElement=this;this.children.push(item);}}
  prepend(item){item.parentElement=this;this.children.unshift(item);}
  replaceChildren(...items){this.children=[];this.text='';this.append(...items);}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(item=>item!==this);}
  getBoundingClientRect(){return {x:0,y:0,top:100,left:0,right:500,bottom:600,width:500,height:500};}
  getContext(){
    if(!this.context){
      this.context={canvas:this,getImageData:()=>({data:new Uint8ClampedArray(420*560*4)})};
      for(const name of ['beginPath','moveTo','lineTo','bezierCurveTo','quadraticCurveTo','closePath','stroke','fill','ellipse','setTransform','clearRect','fillRect','fillText','save','restore','translate','drawImage'])this.context[name]=()=>{};
    }
    return this.context;
  }
}

function storage(seed){
  const values=new Map(seed?[[key,JSON.stringify(seed)]]:[]);
  return {getItem:name=>values.get(name)??null,setItem:(name,value)=>values.set(name,String(value)),removeItem:name=>values.delete(name)};
}
function savedMemory(){
  const reporter=new Reports();reporter.connection(true,epoch);
  return {version:1,savedAt:epoch+120000,core:reporter.snapshot(epoch+120000),
    latest:{text:'A quiet remembered quotation.',kind:'quote',author:'Course author',source:'lesson.pdf',time:epoch+100000}};
}
async function harness({saved=savedMemory(),store=storage(saved),at=epoch+3600000,manual=false,
  pageUrl='http://localhost:8765/',tabStorage=storage(),musicFetch,ignoreAbort=false,createCanvas,random=()=>0}={}){
  const clock={now:at},elements=new Map(),selectors=new Map(),listeners=new Map(),timers=new Map(),pending=[];
  const frames=new Map();
  let timerId=0;
  const html=fs.readFileSync('wallpaper/index.html','utf8');
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))elements.set(id,new Element(id==='alpaca'||id.startsWith('ambient')?'canvas':id==='ask-alpaca'?'button':'div'));
  elements.get('vram').parentElement=new Element('strong');
  for(const selector of ['main','.report-column','.telemetry-grid .stat-row','.workspace','.telemetry-grid','.session-info','.system-events'])selectors.set(selector,new Element());
  const body=new Element('body');
  const textRects=[];
  const document={body,hidden:false,getElementById:id=>elements.get(id),querySelector:selector=>selectors.get(selector),
    createElement:tag=>tag==='canvas'&&createCanvas?createCanvas():new Element(tag),
    createTreeWalker:()=>({currentNode:{nodeValue:'test readout'},nextNode(){return !this.visited&&(this.visited=true);}}),
    createRange:()=>({selectNodeContents(){},getClientRects:()=>textRects}),
    fonts:{ready:Promise.resolve()},addEventListener:(name,callback)=>listeners.set('document:'+name,callback)};
  const location=new URL(pageUrl);
  const window={localStorage:store,location,sessionStorage:tabStorage,history:{replaceState:(_data,_title,path)=>{location.href=new URL(path,location).href;}},
    performance:{now:()=>clock.now-at},innerWidth:1920,innerHeight:1080,devicePixelRatio:1,addEventListener:(name,callback)=>listeners.set('window:'+name,callback)};
  class TestDate extends Date {constructor(...args){super(...(args.length?args:[clock.now]));}static now(){return clock.now;}}
  const math=Object.create(Math);math.random=random;
  const environment={manual,events:[],cpu:20};
  const metrics=()=>({timestamp:new Date(clock.now).toISOString(),hostname:'Test-Alpaca',cpu:environment.cpu,cores:[20,20],memory:{percent:50,total:8*1073741824,used:4*1073741824},
    gpu:{source:'test',name:'Test GPU',utilization:10,memoryUsed:1073741824,memoryTotal:4*1073741824},network:{rx:0,tx:0},disk:{read:0,write:0},uptime:7200,volumes:[],events:{available:true,items:environment.events}});
  const schedule=(callback,delay,period=0)=>{const id=++timerId;timers.set(id,{callback,at:clock.now+delay,period});return id;};
  const fetch=(url,options={})=>{
    if(new URL(url).port==='8766'){
      assert(musicFetch,'an unpaired wallpaper must never contact the music bridge');
      return musicFetch(url,options);
    }
    const signal=options.signal;
    if(!environment.manual)return Promise.resolve({ok:true,json:async()=>metrics()});
    return new Promise((resolve,reject)=>{
      const request={signal,resolve:data=>resolve({ok:true,json:async()=>data}),reject};pending.push(request);
      // Simulate a transport that can still deliver a response after cancellation.
      if(!ignoreAbort)signal?.addEventListener('abort',()=>{const index=pending.indexOf(request);if(index>=0)pending.splice(index,1);reject(new Error('aborted'));},{once:true});
    });
  };
  const scope={document,window,NodeFilter:{SHOW_TEXT:4},Date:TestDate,Math:math,console,AbortController,URLSearchParams,fetch,
    getComputedStyle:()=>({getPropertyValue:()=>''}),ResizeObserver:class{observe(){}},
    requestAnimationFrame:callback=>{frames.set(++timerId,callback);return timerId;},
    cancelAnimationFrame:id=>frames.delete(id),
    setTimeout:(callback,delay)=>schedule(callback,delay),clearTimeout:id=>timers.delete(id),
    setInterval:(callback,delay)=>schedule(callback,delay,delay),clearInterval:id=>timers.delete(id)};
  vm.createContext(scope);
  for(const [,file] of html.matchAll(/<script src="([\w.-]+\.js)"><\/script>/g)){
    vm.runInContext(fs.readFileSync('wallpaper/'+file,'utf8'),scope,{filename:file});
  }
  const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
  await flush();
  const advance=async(milliseconds)=>{
    const target=clock.now+milliseconds;
    while(true){
      const entry=[...timers.entries()].filter(([,timer])=>timer.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];
      if(!entry)break;
      const [id,timer]=entry;clock.now=timer.at;
      if(timer.period)timer.at+=timer.period;else timers.delete(id);
      timer.callback();await flush();
    }
    clock.now=target;await flush();
  };
  function frame(time=clock.now-at){
    assert.equal(frames.size,1,'only one animation loop');
    const [[id,callback]]=frames;
    frames.delete(id);
    callback(time);
  }
  return {clock,elements,environment,store,pending,advance,flush,location,listener:window.wallpaperPropertyListener,metrics,frames,frame,textRects,window,
    latest:()=>elements.get('report-stream').children[0],state:()=>JSON.parse(store.getItem(key)),
    respond:async(data=metrics())=>{assert(pending.length,'expected an in-flight telemetry request');pending.shift().resolve(data);await flush();},
    reject:async()=>{assert(pending.length,'expected an in-flight telemetry request');pending.shift().reject(new Error('offline'));await flush();},
    event:name=>listeners.get(name)?.({persisted:true})};
}

async function checkRefresh(){
  // Give the outline a sparse mask on the renderer's sampling grid. Blank masks
  // would let a broken animation pass without moving a single digit.
  const cached=[];
  function createCanvas(){
    const canvas=new Element('canvas'),ctx=canvas.getContext();
    const blank=ctx.getImageData;
    ctx.bezierCurveTo=()=>{ctx.outline=true;};
    ctx.getImageData=()=>{
      const image=blank();
      if(ctx.outline){
        for(let y=45;y<=525;y+=24)for(const x of [69,129,289,349])image.data[(y*420+x)*4+3]=255;
      }
      return image;
    };
    ctx.fillText=(bit,x,y)=>cached.push({bit,x,y});
    return canvas;
  }
  let jitter=0;
  const app=await harness({saved:null,manual:true,createCanvas,random:()=>jitter,
    pageUrl:'http://localhost:8765/#music='+'music-test-fixture-'.repeat(2),
    musicFetch:async(url,{method})=>({ok:true,json:async()=>({state:method==='POST'?'playing':'idle'})})});
  const alpaca=app.elements.get('alpaca'),ctx=alpaca.getContext();
  app.listener.applyUserProperties({ambient:{value:false}});
  let marks,origin;
  ctx.fillText=(bit,x,y)=>{
    if(ctx.fillStyle==='#9BE9C2'&&ctx.globalAlpha>0)marks.bits.push({bit,x,y});
  };
  ctx.fillRect=(x,y,width)=>{
    if(ctx.fillStyle==='#9BE9C2'&&Math.abs(width)>1)marks.slices++;
  };
  // Sample relative to the first rendered frame of each action. The existing
  // fake clock drives telemetry, while RAF also needs a monotonic timestamp.
  async function at(ms){
    if(ms===0)origin=app.clock.now+100;
    await app.advance(origin+ms-app.clock.now);
    marks={bits:[],slices:0};
    app.frame();
    return marks;
  }
  const quiet={bits:[],slices:0};
  const displaced=(frame,axis)=>frame.bits.some(p=>cached.every(q=>Math.abs(p[axis]-q[axis])>1));
  const sliced=frame=>frame.slices>0&&displaced(frame,'x');
  const gathered=frame=>!frame.slices&&displaced(frame,'y');
  await at(0);
  const base=cached.length;
  assert(base>0);
  assert(gathered(await at(1150)),'startup assembles the outline');
  assert.deepEqual(await at(2700),quiet);
  app.environment.manual=false;await app.respond();
  await at(2800);
  assert.deepEqual(await at(3400),quiet,'first connection is not a reconnect or speech effect');
  app.elements.get('music-main').click();await app.flush();
  assert.equal(app.elements.get('music-actions').dataset.playing,'true');
  await at(3500);
  assert.deepEqual(await at(4300),quiet,'starting music only triggers a glance');
  assert.deepEqual(await at(11900),quiet);
  await at(12000);
  assert(sliced(await at(12900)),'first daily refresh slices the outline');
  assert.deepEqual(await at(14000),quiet);
  await at(24000);
  const second=await at(25150);
  assert(gathered(second),'second daily refresh gathers the digits');
  app.listener.setPaused(true);
  assert.equal(app.frames.size,0);
  await app.advance(60000);
  app.listener.setPaused(false);await app.flush();
  assert.deepEqual(await at(0),second,'paused time does not advance or restart the current effect');
  assert.deepEqual(await at(1800),quiet);
  app.elements.get('ask-alpaca').click();
  await at(0);
  const left=await at(450),right=await at(1100);
  const meanX=frame=>frame.bits.reduce((sum,p)=>sum+p.x,0)/frame.bits.length;
  assert(meanX(left)<250&&meanX(right)>250,'speech moves the highlight left to right');
  await at(9000);
  assert.deepEqual(await at(9900),quiet,'speech postpones the next daily refresh');
  await at(12000);
  assert(sliced(await at(12900)),'speech preserves the next daily effect');

  app.environment.manual=true;
  await app.advance(2000);await app.reject();
  await app.advance(2000);app.environment.manual=false;await app.respond();
  await at(0);
  assert(sliced(await at(540)),'a real reconnection starts with slices');
  assert(gathered(await at(2230)),'reconnection ends with assembly');
  assert.deepEqual(await at(3900),quiet);
  assert.equal(cached.length,base,'refreshes and connectivity reuse the cached body');
  await at(12000);
  assert(gathered(await at(13150)),'reconnection preserves the daily rotation');
  jitter=0.9999;
  app.listener.applyUserProperties({motion:{value:false}});
  assert.deepEqual(await at(13250),quiet,'disabling animation clears the current effect');
  assert.equal(app.elements.get('ask-alpaca').disabled,false);
  app.elements.get('ask-alpaca').click();
  await at(13350);
  app.listener.applyUserProperties({motion:{value:true}});
  await at(0);
  assert.deepEqual(await at(750),quiet,'re-enabling does not replay speech from static mode');
  await at(12000);
  assert.deepEqual(await at(12900),quiet,'re-enabling starts a fresh randomized wait');
  await at(16000);
  assert(sliced(await at(16900)),'daily effects resume at the upper end of the wait');
  assert.equal(cached.length,base);
  alpaca.getBoundingClientRect=()=>({left:0,top:100,width:600,height:500});
  await at(18200);
  assert.equal(cached.length,base*2,'a real resize rebuilds the body once');
  console.log('PASS: initial assembly, alternating refreshes, speech, reconnect, suspension, motion toggle and character cache.');
}

async function checkDashboardRefresh(){
  const app=await harness({manual:true});
  const el=id=>app.elements.get(id),host=el('device-name'),state=el('entity-state');
  const flags=()=>[host.dataset.refresh,state.dataset.refresh];
  const joins=()=>['cpu','memory','io'].map(kind=>el('top-'+kind).children
    .map(row=>row.children[1]?.children[0]).filter(span=>span?.dataset.refresh==='join').map(span=>span.textContent));
  const none=[[],[],[]],quiet=[undefined,undefined];
  const step=async ms=>{await app.advance(ms);app.frame();};
  async function movingEcho(label,axis){
    const layer=label.children[0].children[0],before=layer.style.transform,original=label.textContent;
    assert(before.startsWith('translate'+axis));
    assert.equal(layer['aria-hidden'],'true');
    await step(120);
    assert.notEqual(layer.style.transform,before);
    assert.match(layer.dataset.glyph,/^[01]$/);
    assert.equal(label.textContent,original,'binary traces leave the real label intact');
  }
  const rows=names=>names.map((name,i)=>({name,count:i+2,cpu:12.5,memory:1048576,io:1024}));
  async function sample(names,{cpu=20,hostname='Test-Alpaca',memory=['Viewer'],io=['Agent']}={}){
    if(!app.pending.length)await app.advance(2000);
    await app.respond({...app.metrics(),cpu,hostname,processes:{available:true,cpu:rows(names),memory:rows(memory),io:rows(io)}});
    await step(100);
  }
  await step(100);
  assert.equal(state.textContent,'DORMANT');
  assert.deepEqual(flags(),quiet,'initial placeholders never animate');
  await sample(['Editor','Shell','Agent','Timer','Viewer']);
  assert.deepEqual(flags(),['decode','slice']);
  assert.equal(host.textContent,'Test-Alpaca');
  assert.deepEqual(joins(),none,'first lists establish per-ranking baselines');
  await movingEcho(host,'Y');
  assert.equal(state.children[0].dataset.glyph,'GRAZING');
  assert(Number(state.children[0].style.opacity)>0);
  await step(720);
  assert.deepEqual(flags(),['decode',undefined],'state slices end before the hostname finishes');
  await step(360);
  assert.deepEqual(flags(),quiet);
  assert.equal(host.children.length+state.children.length,0);
  await sample(['shell','Editor','Agent','Viewer'],{memory:['Editor'],io:['AGENT']});
  assert.deepEqual(flags(),quiet,'same host and load band stay quiet');
  assert.deepEqual(joins(),[['Viewer'],['Editor'],[]],'only names entering each visible top four animate');
  const [rank,name,value]=el('top-cpu').children[3].children;
  assert.equal(name.children[0].textContent,'Viewer');
  assert.equal(name.children[1].textContent,'×5');
  assert([rank,name,name.children[1],value].every(node=>!node.dataset.refresh));
  await movingEcho(name.children[0],'X');
  assert.equal(value.textContent,'12.5%');
  await step(1100);
  assert.deepEqual(joins(),none);
  assert.equal(name.children[0].children.length,0);
  await sample([],{io:['Shell']});
  assert.deepEqual(joins(),[[],['Viewer'],['Shell']],'a missing CPU list does not reset the other rankings');
  await sample(['Browser'],{hostname:'New-Host',cpu:82});
  assert.deepEqual(joins(),[[],[],['Agent']],'the first valid CPU list after a gap is a new baseline');
  assert.deepEqual(flags(),['decode','slice']);
  assert.deepEqual([host.textContent,state.textContent,el('cpu').textContent],['New-Host','BUSY','82']);
  app.listener.applyUserProperties({motion:{value:false}});
  assert.deepEqual(flags(),quiet);assert.deepEqual(joins(),none);
  await sample(['Other']);
  assert.deepEqual(flags(),quiet);assert.deepEqual(joins(),none);
  app.listener.applyUserProperties({motion:{value:true}});
  await sample(['Shell'],{cpu:30,hostname:'Renamed'});
  assert.deepEqual(flags(),['decode','slice']);
  app.listener.setPaused(true);
  assert.deepEqual(flags(),quiet);assert.deepEqual(joins(),none);
  app.listener.setPaused(false);
  await sample(['Player'],{memory:['Browser'],io:['Editor']});
  assert.deepEqual(joins(),none,'resume discards pre-pause rankings');
  await app.advance(2000);await app.reject();await step(100);
  assert.equal(state.textContent,'DORMANT');assert.equal(el('cpu').textContent,'--');
  await sample(['Terminal']);
  assert.deepEqual(joins(),none,'reconnect does not animate the whole list');
  app.listener.applyGeneralProperties({fps:1});
  await sample(['Slow'],{cpu:84,hostname:'Other-Host'});
  assert.deepEqual(flags(),quiet);assert.deepEqual(joins(),none);
  assert.equal(host.textContent,'Other-Host','a low FPS limit cannot leave names half decoded');
  app.listener.applyGeneralProperties({fps:15});
  const longName='Archive'.repeat(30)+'测试';
  await sample([longName]);
  const longLabel=el('top-cpu').children[0].children[1];
  assert.equal(longLabel.title,longName);
  assert.equal(longLabel.children[0].textContent,longName);
  assert(longLabel.children[0].children.length<=65,'bound the number of animated glyphs');
  await step(1000);
  assert.equal(longLabel.textContent,longName+'×2');

  const periodic=await harness(),title=periodic.elements.get('device-name');
  for(const ms of [100,1200,57800]){await periodic.advance(ms);periodic.frame();}
  assert.equal(title.dataset.refresh,undefined);
  await periodic.advance(1000);periodic.frame();
  assert.equal(title.dataset.refresh,'decode','an unchanged hostname refreshes after one minute at minimum jitter');
  assert.equal(title.textContent,'Test-Alpaca');
  console.log('PASS: hostname decoding, state transitions, per-list entrants, preserved readings and animation cleanup.');
}

(async()=>{
  const seed=savedMemory(),running=await harness({saved:seed});
  assert.equal(running.latest().children.find(item=>item.tagName==='P').textContent,'“'+seed.latest.text+'”','the first heartbeat preserves the saved latest quotation');
  const originalTime=running.latest().children.find(item=>item.tagName==='TIME').textContent;
  assert.equal(running.elements.get('connection').textContent,'TELEMETRY CONNECTED');
  running.listener.applyUserProperties({personality:{value:'standard'},quotes:{value:true},smalltalk:{value:true},memory:{value:true}});
  assert.equal(running.state().core.chatterRemainingMs,60000,'initial standard properties do not reset the saved one-minute wait');
  assert.equal(running.state().latest.time,seed.latest.time,'a restored report retains its actual timestamp');
  const reloaded=await harness({store:running.store,at:running.clock.now+20000});
  assert.equal(reloaded.latest().children.find(item=>item.tagName==='TIME').textContent,originalTime,'reloading keeps the visible timestamp');
  assert.equal(reloaded.latest().children.find(item=>item.tagName==='P').textContent,'“'+seed.latest.text+'”');

  reloaded.listener.applyUserProperties({personality:{value:'quiet'},quotes:{value:false},smalltalk:{value:false}});
  assert.deepEqual(reloaded.state().core.settings,{personality:'quiet',quotesEnabled:false,smallTalkEnabled:false},'public Wallpaper Engine properties map to core settings');
  assert.equal(reloaded.state().core.chatterRemainingMs,null);
  reloaded.listener.applyUserProperties({memory:{value:false}});
  assert.equal(reloaded.store.getItem(key),null,'disabling memory clears its only localStorage key');
  reloaded.environment.events=[{key:'integration:event',timestamp:new Date(reloaded.clock.now+2000).toISOString(),message:'Network disconnected'}];
  await reloaded.advance(6000);
  assert.match(reloaded.latest().textContent,/connection just dropped/,'real reports continue when idle speech and persistence are disabled');
  assert.equal(reloaded.store.getItem(key),null,'subsequent heartbeats and save intervals cannot recreate disabled memory');
  reloaded.listener.applyUserProperties({memory:{value:true},personality:{value:'chatty'},quotes:{value:true}});
  assert.deepEqual(reloaded.state().core.settings,{personality:'chatty',quotesEnabled:true,smallTalkEnabled:false});
  assert.equal(reloaded.state().core.chatterRemainingMs,60000);

  const paused=await harness();await paused.advance(20000);
  paused.listener.setPaused(true);
  const beforePause=paused.state();assert.equal(beforePause.core.chatterRemainingMs,40000);
  await paused.advance(600000);
  assert.equal(paused.state().core.chatterRemainingMs,40000,'a long Wallpaper Engine pause does not consume idle time');
  paused.listener.setPaused(false);await paused.flush();
  paused.listener.applyUserProperties({personality:{value:'standard'}});
  assert.equal(paused.state().core.chatterRemainingMs,40000,'resume keeps the remaining forty seconds rather than waiting three minutes again');
  await paused.advance(38000);assert.equal(paused.latest().children.find(item=>item.tagName==='P').textContent,'“'+seed.latest.text+'”');
  await paused.advance(2000);assert.notEqual(paused.latest().children.find(item=>item.tagName==='P').textContent,'“'+seed.latest.text+'”','idle speech resumes when its preserved wait expires');

  const held=await harness({manual:true,ignoreAbort:true});held.listener.setPaused(true);
  const heldMemory=held.store.getItem(key),heldText=held.latest().textContent;
  await held.advance(1000);held.environment.cpu=95;await held.respond();
  assert.equal(held.latest().textContent,heldText,'an in-flight success cannot speak after pause');
  assert.equal(held.store.getItem(key),heldMemory,'an in-flight success cannot replace the paused snapshot');
  assert.notEqual(held.elements.get('cpu').textContent,'95','paused telemetry results are not applied to the display');
  held.environment.manual=false;held.listener.setPaused(false);await held.flush();
  assert.equal(held.elements.get('connection').textContent,'TELEMETRY CONNECTED');

  const rejected=await harness({ignoreAbort:true});rejected.environment.manual=true;await rejected.advance(2000);
  rejected.listener.setPaused(true);const textBeforeRejection=rejected.latest().textContent;
  await rejected.reject();
  assert.equal(rejected.latest().textContent,textBeforeRejection,'an in-flight failure cannot replace a paused latest report with a false link-loss message');

  const hidden=await harness({manual:true,ignoreAbort:true});hidden.event('window:pagehide');
  const hiddenMemory=hidden.store.getItem(key),hiddenText=hidden.latest().textContent;
  await hidden.respond();
  assert.equal(hidden.store.getItem(key),hiddenMemory,'a suspended page keeps the frozen lifecycle snapshot');
  assert.equal(hidden.latest().textContent,hiddenText,'a pagehide in-flight result cannot replace its saved report');
  hidden.environment.manual=false;hidden.event('window:pageshow');await hidden.flush();
  hidden.listener.applyUserProperties({personality:{value:'standard'}});
  assert.equal(hidden.state().core.chatterRemainingMs,60000,'a restored page resumes its stored remaining wait');
  console.log('PASS: actual app memory reload, heartbeat and timestamp retention, property mapping, persistence switch, paused countdowns and in-flight request isolation.');

  for(const pause of ['host','page'])for(const success of [true,false])for(const freshFirst of [true,false]){
    const t=await harness({ignoreAbort:true});
    t.environment.manual=true;
    await t.advance(2000);
    const old=t.pending.shift(),stale={...t.metrics(),cpu:95};
    if(pause==='host')t.listener.setPaused(true);else t.event('window:pagehide');
    await t.advance(1000);
    if(pause==='host')t.listener.setPaused(false);else t.event('window:pageshow');
    await t.flush();
    assert.equal(t.pending.length,1,'resume starts a fresh request even while the old one is unresolved');
    assert.equal(old.signal.aborted,true);
    t.environment.cpu=32;
    if(freshFirst)await t.respond();
    const before=t.store.getItem(key);
    await t.advance(500);
    if(success)old.resolve(stale);else old.reject(new Error('late error'));
    await t.flush();
    assert.equal(t.elements.get('cpu').textContent,freshFirst?'32':'20');
    assert.equal(t.elements.get('connection').textContent,'TELEMETRY CONNECTED');
    assert.equal(t.store.getItem(key),before,'old responses cannot modify remembered reports');
    if(!freshFirst)await t.respond();
    assert.equal(t.elements.get('cpu').textContent,'32');
    await t.advance(freshFirst?1500:2000);
    assert.equal(t.pending.length,1,'only the new request determines the next poll time');
    await t.advance(1000);
    assert.equal(t.pending.length,1,'a late completion never creates a second poll loop');
  }
  const overlap=await harness({manual:true});
  overlap.listener.setPaused(true);
  overlap.event('window:pagehide');
  overlap.listener.setPaused(false);
  await overlap.advance(14000);
  assert.equal(overlap.pending.length,0,'host resume alone cannot undo page suspension');
  overlap.event('window:pageshow');
  overlap.listener.setPaused(false);
  assert.equal(overlap.pending.length,1);
  await overlap.respond();
  await overlap.advance(14000);
  assert.equal(overlap.elements.get('connection').textContent,'TELEMETRY OFFLINE','a real timeout still disconnects');
  await overlap.advance(2000);
  await overlap.respond();
  assert.equal(overlap.elements.get('connection').textContent,'TELEMETRY CONNECTED');
  console.log('PASS: stale successes and failures across pause and pagehide, overlapping suspensions, timeout and recovery.');

  const screen=await harness({manual:true});
  const read=id=>screen.elements.get(id).textContent;
  const sample=screen.metrics();
  sample.network={rx:null,tx:0};
  sample.gpu={source:'Windows WDDM',utilization:0,memoryUsed:512,memoryTotal:512,sharedUsed:0,sharedTotal:2**30};
  sample.cpuHistory=[{timestamp:sample.timestamp,value:20}];
  sample.processes={available:true,cpu:Array(5).fill({name:'Editor',count:2,cpu:12.5})};
  await screen.respond(sample);
  assert.equal(read('cpu-trend'),'·'.repeat(29)+'▂');
  assert.equal(read('download'),'-- KB/s');
  assert.equal(read('upload'),'0.0 KB/s');
  assert.equal(read('gpu'),'0');
  assert.equal(read('gpu-temp'),'-- °C');
  assert.equal(read('vram'),'100');
  assert.equal(read('gpu-shared'),'SHARED 0.0 / 1.0 GiB');
  assert.equal(screen.elements.get('gpu-shared').hidden,false);
  assert.equal(screen.elements.get('top-cpu').children.length,4);
  assert.match(read('top-cpu'),/Editor×212.5%/);
  for(const [cpu,band] of [[24,'GRAZING'],[25,'WATCHFUL'],[79,'WATCHFUL'],[80,'BUSY']]){
    await screen.advance(2000);
    await screen.respond({...screen.metrics(),cpu});
    assert.equal(read('entity-state'),band);
  }
  await screen.advance(2000);
  await screen.respond({...screen.metrics(),cpu:null});
  assert.equal(read('entity-state'),'DORMANT');
  assert.equal(read('cpu'),'--');
  assert.equal(read('top-cpu'),'Collector offline');
  assert.equal(screen.elements.get('gpu-shared').hidden,true);

  let draws=0,backgrounds=0;
  screen.elements.get('alpaca').getContext().drawImage=()=>draws++;
  const rain=['ambient-far','ambient'].map(id=>screen.elements.get(id));
  const mask=screen.elements.get('ambient-mask');
  const bits=[],covered=[];
  mask.getContext().fillRect=(x,y,w,h)=>covered.push({x,y,w,h});
  screen.textRects.push({left:650,right:1000,top:140,bottom:360,width:350,height:220});
  for(const layer of [...rain,mask]){
    layer.getBoundingClientRect=()=>({width:screen.window.innerWidth,height:parseFloat(layer.style.height)||screen.window.innerHeight});
    const ctx=layer.getContext();
    ctx.clearRect=()=>backgrounds++;
    ctx.fillText=(bit,x,y)=>bits.push({layer,bit,x,y,alpha:ctx.globalAlpha});
  }
  const offset=layer=>Number(layer.style.transform.match(/, ([-.\d]+)px,/)[1]);
  const screenY=p=>p.y+offset(p.layer);
  const masked=(x,y)=>covered.some(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);
  const {frame}=screen;
  screen.listener.applyGeneralProperties({fps:120});
  frame(100);
  const start=rain.map(offset);
  frame(150);frame(170);
  assert.equal(draws,2,'the host cannot raise the 15 FPS limit');
  assert.equal(mask.width,960);
  assert.equal(mask.height,540);
  assert(rain.every((layer,i)=>layer.width===960&&layer.height===Math.round((1080-start[i])/2)),'half resolution with extra rows above the screen');
  assert.equal(backgrounds,3,'two rain layers and a stationary mask');
  assert(bits.length>0&&bits.every(p=>/^[01]$/.test(p.bit)&&p.alpha<=0.25));
  const visible=bits.filter(p=>screenY(p)>0&&screenY(p)<1080&&!masked(p.x,screenY(p)));
  assert(visible.some(p=>screenY(p)<100)&&visible.some(p=>p.x>1300)&&visible.some(p=>screenY(p)>900),'rain reaches header, telemetry and rankings');
  assert(masked(650,140)&&masked(1000,360)&&!masked(1100,250),'protect readings without blocking an entire column');
  assert(masked(250,340)&&masked(250,550)&&masked(180,180),'keep the hollow alpaca and ears clear');
  frame(1100);
  const speed=rain.map((layer,i)=>offset(layer)-start[i]);
  assert(speed[0]>15&&speed[1]>speed[0],'both layers travel down at distinct speeds within one second');
  assert(!mask.style.transform,'the mask stays aligned to text');
  frame(3000);
  assert.equal(backgrounds,3,'no redraw between three-second refreshes');
  const tracked=rain.map(layer=>{
    const p=bits.find(p=>p.layer===layer&&p.x>1200&&screenY(p)>200&&screenY(p)<700);
    return {...p,top:screenY(p)};
  });
  bits.length=0;
  frame(3100);
  assert.equal(backgrounds,6);
  tracked.forEach((p,i)=>{
    assert(bits.some(q=>q.layer===p.layer&&q.x===p.x&&q.bit===p.bit&&q.alpha===p.alpha&&
      Math.abs(screenY(q)-p.top-speed[i]*0.1)<0.001),'same digit continues downward across the cache boundary');
  });
  screen.listener.applyUserProperties({motion:{value:false},ambient:{value:false}});
  frame(3200);frame(3300);
  assert([...rain,mask].every(layer=>layer.width===1&&layer.height===1));
  assert.equal(draws,6,'static mode draws once');
  screen.listener.applyUserProperties({ambient:{value:true}});
  frame(3400);
  assert.equal(backgrounds,9,'reenabling immediately rebuilds both layers and mask');
  screen.window.innerWidth=1280;screen.window.innerHeight=720;
  frame(3500);
  assert(rain.every(layer=>layer.width===640&&layer.height>360)&&mask.height===360,'resize within a rain interval');
  assert.equal(draws,6,'rain changes do not invalidate the static alpaca');
  const pausedRain=rain.map(offset);
  screen.listener.setPaused(true);
  screen.event('window:pagehide');
  screen.event('window:pageshow');
  assert.equal(screen.frames.size,0,'restoring the page cannot override a host pause');
  screen.listener.setPaused(false);
  screen.listener.setPaused(false);
  frame(16100);
  assert.deepEqual(rain.map(offset),pausedRain,'no jump after a long pause');
  frame(16200);
  assert(rain.every((layer,i)=>offset(layer)>pausedRain[i]),'rain resumes even with a static alpaca');
  assert.equal(backgrounds,15,'one refresh on resume without replaying the gap');
  console.log('PASS: sensor gaps, load bands, rankings, GPU memory, frame cap, background cache and animation suspension.');
  await checkRefresh();
  await checkDashboardRefresh();

  const requested=await harness(),ask=requested.elements.get('ask-alpaca');
  assert.equal(ask.disabled,false,'an explicit request need not wait for the automatic idle deadline');
  ask.click();
  assert.equal(requested.latest().dataset.kind,'quote','clicking the actual action button displays a quotation');
  const firstRequested=requested.state().latest;
  assert.equal(firstRequested.time,requested.clock.now,'manual speech is persisted immediately with its actual time');
  assert.equal(requested.state().core.recentQuotes.at(-1),firstRequested.text,'manual speech shares the existing repetition memory');
  assert.equal(requested.state().core.chatterRemainingMs,180000,'a manual request schedules the next automatic idle interval');
  assert.equal(ask.disabled,true);assert.equal(requested.elements.get('ask-status').dataset.state,'cooldown');
  const requestedMemory=requested.store.getItem(key),requestedArticle=requested.latest();
  ask.click();ask.dispatchEvent({type:'click'});
  assert.equal(requested.latest(),requestedArticle,'both native and dispatched repeat clicks cannot add another report during cooldown');
  assert.equal(requested.store.getItem(key),requestedMemory,'blocked clicks do not alter stored speech or idle timing');
  await requested.advance(7999);assert.equal(ask.disabled,true,'cooldown lasts the full eight seconds');
  await requested.advance(1);assert.equal(ask.disabled,false,'the existing UI timer makes the action available again');
  ask.click();
  assert.notEqual(requested.state().latest.text,firstRequested.text,'the next explicit request avoids the recently requested quotation');
  const secondRequested=requested.latest();
  requested.listener.applyUserProperties({quotes:{value:false},smalltalk:{value:false}});
  assert.equal(ask.disabled,true);assert.equal(requested.elements.get('ask-status').dataset.state,'disabled');
  ask.dispatchEvent({type:'click'});
  assert.equal(requested.latest(),secondRequested,'disabling both content types also blocks explicitly dispatched clicks');
  await requested.advance(8000);
  requested.listener.applyUserProperties({smalltalk:{value:true}});ask.click();
  assert.equal(requested.latest().dataset.kind,'chatter','the action follows a small-talk-only property selection');

  const eventAfterRequest=await harness();
  eventAfterRequest.elements.get('ask-alpaca').click();
  eventAfterRequest.environment.events=[{key:'request:event',timestamp:new Date(eventAfterRequest.clock.now+2000).toISOString(),message:'Network disconnected'}];
  await eventAfterRequest.advance(2000);
  assert.equal(eventAfterRequest.latest().dataset.kind,'event','a new real event can replace manual speech at the next heartbeat');
  assert.match(eventAfterRequest.latest().textContent,/connection just dropped/);
  assert.equal(eventAfterRequest.elements.get('ask-status').dataset.state,'priority','the real report protects its reading time from manual clicks');

  const pausedAction=await harness();pausedAction.listener.setPaused(true);
  const pausedActionMemory=pausedAction.store.getItem(key),pausedActionText=pausedAction.latest().textContent;
  pausedAction.elements.get('ask-alpaca').dispatchEvent({type:'click'});
  assert.equal(pausedAction.store.getItem(key),pausedActionMemory,'a click cannot alter the frozen pause snapshot');
  assert.equal(pausedAction.latest().textContent,pausedActionText);
  assert.equal(pausedAction.elements.get('ask-alpaca').disabled,true);
  pausedAction.listener.setPaused(false);await pausedAction.flush();
  assert.equal(pausedAction.elements.get('ask-alpaca').disabled,false);
  pausedAction.elements.get('ask-alpaca').click();assert.equal(pausedAction.latest().dataset.kind,'quote');

  const hiddenAction=await harness();hiddenAction.event('window:pagehide');
  const hiddenActionMemory=hiddenAction.store.getItem(key),hiddenActionText=hiddenAction.latest().textContent;
  hiddenAction.elements.get('ask-alpaca').dispatchEvent({type:'click'});
  assert.equal(hiddenAction.store.getItem(key),hiddenActionMemory,'a click after pagehide cannot replace suspended memory');
  assert.equal(hiddenAction.latest().textContent,hiddenActionText);
  await hiddenAction.advance(500);assert.equal(hiddenAction.elements.get('ask-alpaca').disabled,true);
  hiddenAction.event('window:pageshow');await hiddenAction.advance(500);
  assert.equal(hiddenAction.elements.get('ask-alpaca').disabled,false,'the action returns after pageshow restores the report core');
  hiddenAction.elements.get('ask-alpaca').click();assert.equal(hiddenAction.latest().dataset.kind,'quote');

  const offlineAction=await harness({manual:true});await offlineAction.respond();
  await offlineAction.advance(2000);await offlineAction.reject();
  const lostLink=offlineAction.latest();
  assert.equal(lostLink.dataset.kind,'link');assert.equal(offlineAction.elements.get('ask-alpaca').disabled,true);
  offlineAction.elements.get('ask-alpaca').dispatchEvent({type:'click'});
  assert.equal(offlineAction.latest(),lostLink,'the newly reported telemetry outage keeps its eight-second reading window');
  await offlineAction.advance(8000);
  assert.equal(offlineAction.elements.get('ask-alpaca').disabled,false,'built-in manual speech is available without the collector');
  offlineAction.elements.get('ask-alpaca').click();
  assert.equal(offlineAction.latest().dataset.kind,'quote');
  assert.equal(offlineAction.state().core.chatterRemainingMs,null,'manual offline speech does not enable automatic idle speech');
  const offlineQuote=offlineAction.latest();
  await offlineAction.advance(190000);
  assert.equal(offlineAction.latest(),offlineQuote,'remaining offline never generates automatic speech after a manual request');
  console.log('PASS: manual action DOM clicks, immediate memory, repetition/cooldown, content switches, real-event priority, pause/page lifecycle and offline behavior.');

  const calls=[];
  const fakePair='music-test-fixture-'.repeat(2);
  let currentMusic={state:'idle'};
  let heldRead;
  let holdNextRead=false;
  const musicFetch=async(url,{method,headers})=>{
    const path=new URL(url).pathname;
    assert.equal(headers.Authorization,'Bearer '+fakePair);
    calls.push({path,method});
    if(path==='/state' && holdNextRead){
      holdNextRead=false;
      return new Promise(resolve=>{heldRead=(oldView)=>resolve({ok:true,json:async()=>oldView});});
    }
    let view=currentMusic;
    if(path==='/action/open' && currentMusic.state==='other') view={state:'other',confirmToken:'test-grant'};
    else if(['/action/open','/action/resume','/action/switch'].includes(path)){
      if(path==='/action/switch')assert.equal(headers['X-Music-Confirm'],'test-grant');
      view=currentMusic={state:'playing',title:'A song'};
    } else if(path==='/action/pause') view=currentMusic={state:'paused',title:currentMusic.title};
    return {ok:true,json:async()=>view};
  };
  const tabStorage=storage();
  const paired=await harness({musicFetch,tabStorage,pageUrl:'http://localhost:8765/#music='+fakePair});
  const musicMain=paired.elements.get('music-main');
  assert.equal(paired.location.hash,'','the paired preview removes its token from the address bar');
  assert.equal(musicMain.textContent,'Play music.');
  holdNextRead=true;
  await paired.advance(2500);
  musicMain.click();musicMain.click();await paired.flush();
  assert.deepEqual(calls.filter(call=>call.method==='POST').map(call=>call.path),['/action/open']);
  heldRead({state:'idle'});await paired.flush();
  assert.equal(paired.elements.get('music-title').textContent,'A song','late idle status cannot replace a confirmed action');
  currentMusic={state:'paused',title:'A song'}; // User pauses directly in PotPlayer.
  await paired.advance(2500);assert.equal(musicMain.textContent,'Resume music.');
  const prior=calls.length;
  paired.listener.setPaused(true);paired.event('window:pagehide');
  musicMain.dispatchEvent({type:'click'});await paired.advance(15000);
  assert.equal(calls.length,prior,'suspended wallpaper neither polls nor controls the player');
  paired.event('window:pageshow');paired.listener.setPaused(false);await paired.flush();
  assert.equal(musicMain.textContent,'Resume music.');
  assert.deepEqual(calls.slice(prior),[{method:'GET',path:'/state'}],'resume only observes the player');
  const reloadedMusic=await harness({musicFetch,tabStorage});
  assert.equal(reloadedMusic.elements.get('music-main').textContent,'Resume music.','reload recovers live playback without restarting it');
  reloadedMusic.elements.get('music-main').click();await reloadedMusic.flush();
  assert.equal(calls.at(-1).path,'/action/resume');
  currentMusic={state:'other'};
  await paired.advance(2500);musicMain.click();await paired.flush();
  assert.equal(musicMain.textContent,'Switch to music?');
  paired.elements.get('music-cancel').click();
  assert.equal(musicMain.textContent,'Play music.');
  assert(!calls.some(call=>call.path==='/action/switch'),'cancel preserves another open file');
  musicMain.click();await paired.flush();
  await paired.advance(2500); // Polling a movie preserves the pending confirmation.
  assert.equal(musicMain.textContent,'Switch to music?');musicMain.click();await paired.flush();
  assert.equal(calls.at(-1).path,'/action/switch');
  assert.equal(paired.elements.get('music-title').textContent,'A song');
  assert(!paired.store.getItem(key).includes(fakePair),'music credentials are excluded from character memory');
  console.log('PASS: paired controls, stale reads, switch confirmation, manual player pause, wallpaper rotation and reload.');
})().catch(error=>{console.error(error);process.exitCode=1;});
