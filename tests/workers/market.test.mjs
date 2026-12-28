// Tests for DATA_MODE market in workers/x402-kit: the arithmetic against an independent calculation, a whole sale, and when nothing is sold.
// Run node tests/workers/prepare.mjs first. The chain is a pretend one; the key is a made-up test key.
import assert from 'assert'; import {createHash} from 'crypto';
import * as M from './.build/x402.mjs';
let n=0;const ok=(c,m)=>{assert(c,m);n++};
const u=(x)=>((BigInt(x)%(1n<<256n)+(1n<<256n))%(1n<<256n)).toString(16).padStart(64,'0'), ad=a=>a.slice(2).toLowerCase().padStart(64,'0');
const T0=Math.floor(Date.now()/1000), H0=73501416, R=0.2; const tsOf=b=>T0-Math.round((H0-b)*R);
const ethAt=t=>1575*(1+0.01*Math.sin(t/20000)), btcAt=t=>71000*(1+0.012*Math.sin(t/25000));
const S={cross:1,archive:true,calls:0,batches:0,twap:true,swapTok:false,used:new Set(),deals:[],txs:{},down:false,registered:1};
const Q=x=>BigInt(Math.round(Math.sqrt(x)*2**60))<<36n;
const E='0xd0b53d9277642d899df5c87a3966a349a798f224',B='0xfbb6eed8e7aa03b138556eedaf5d271a5e1e43ef',X='0x70acdf2ad0bf2402c957154f944c19ef4e1cbae1',MC='0xca11bde05977b3631167028862be2a173976ca11',U='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',W='0x4200000000000000000000000000000000000006',C='0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf',K='0xfc00fdb8d2fa5632a7c1adbb341ec5ee8ecc2918',K5='0x6611f74ccc619555c7e5f1249919d30b3d3889db',V4='0x0eb23b8c8248d578b3cee7acafb5d0b0d5f4c391';
const str=s=>{const h=Buffer.from(s).toString('hex');return u(32)+u(h.length/2)+h.padEnd(64,'0')};
function one(to,data,b){const t=tsOf(b),sel=data.slice(0,10),e=ethAt(t),c=btcAt(t);
 if(to===MC&&sel==='0x0f28c97d')return u(t);
 const raw={[E]:e/1e12,[B]:100/c,[X]:(e/c)*S.cross/1e10}[to];
 if(raw!==undefined){if(sel==='0x3850c7bd')return u(Q(raw))+u(0).repeat(6);
  if(sel==='0x0dfe1681')return ad({[E]:S.swapTok?C:W,[B]:U,[X]:W}[to]); if(sel==='0xd21220a7')return ad({[E]:U,[B]:C,[X]:C}[to]);
  if(sel==='0x883bdbfd'){if(!S.twap)return null;const tick=Math.round(Math.log(raw)/Math.log(1.0001));return u(64)+u(160)+u(2)+u(-5000000)+u(-5000000+tick*1800)+u(2)+u(0)+u(0);}}
 if(to===U){if(sel==='0x70a08231')return u(905000);if(sel==='0xe94a0102')return u(S.used.has(data.slice(-64))?1:0)}
 if(to===K5)return sel==='0xfd66091e'?u(0).repeat(9):sel==='0x3bf251b9'?u(0):null; // nothing is left in v1.5
 if(to===K||to===V4){const d={...(to===K?{'0x60b48036':u(10000),'0x98f6d913':u(0),'0x34a6cdc5':u(10)}:{}),'0xffa1ad74':str(to===K?'AICMarketV3-1.6':'AICMarketV3-1.4'),'0x3e413bee':ad(U),'0x5c975abb':u(0),'0x80f323a7':u(100000),'0xd79b7e81':u(1000),'0x1a672307':u(1000000),'0x9ca4218f':u(86400),'0xcd89c3e1':u(86400),'0x3bf251b9':u(S.deals.length),'0xfd66091e':u(1)+u(100000)+u(0).repeat(7)}[sel];
  if(d)return d; if(sel==='0x03988f84'){const i=Number(BigInt('0x'+data.slice(10)));return S.deals[i]||null}}
 return null}
function multi(data,b){const h=data.slice(10),w=p=>h.slice(p*2,p*2+64),N=x=>Number(BigInt('0x'+x));const cnt=N(w(32)),base=64;let head='',body='',off=cnt*32;
 for(let k=0;k<cnt;k++){const t=base+N(w(base+k*32)),to='0x'+w(t).slice(24),dp=t+N(w(t+64)),len=N(w(dp)),dat='0x'+h.slice((dp+32)*2,(dp+32+len)*2);const r=one(to,dat,b);const o=r??'';const tup=u(r===null?0:1)+u(64)+u(o.length/2)+o.padEnd(Math.ceil(o.length/64)*64,'0');head+=u(off);body+=tup;off+=tup.length/2}
 return '0x'+u(32)+u(cnt)+head+body}
function call({method,params}){S.calls++;if(S.down)throw Error('down');const b=x=>x==='latest'||x==='pending'?H0:Number(x);
 if(method==='eth_chainId')return'0x2105';if(method==='eth_blockNumber')return'0x'+H0.toString(16);
 if(method==='eth_getBlockByNumber'){const x=b(params[0]);return{number:'0x'+x.toString(16),timestamp:'0x'+tsOf(x).toString(16),baseFeePerGas:'0x4c4b40'}}
 if(method==='eth_getBalance')return'0x38d7ea4c68000';if(method==='eth_estimateGas'){const nn=params[0].data.slice(10).slice(0);if(S.used.size&&[...S.used].some(z=>nn.includes(z))){throw Object.assign(Error('execution reverted: FiatTokenV2: authorization is used or canceled'),{rv:1})}return'0x55730'}
 if(method==='eth_maxPriorityFeePerGas')return'0xf4240';if(method==='eth_getTransactionCount')return'0x1';if(method==='eth_getLogs')return[];
 if(method==='eth_sendRawTransaction'){S.raw=params[0];const p=S.pend;S.used.add(p.nonce);const i=params[0].indexOf('060a8d84')+8;const report=params[0].slice(i+128,i+192),terms=params[0].slice(i+64,i+128);S.report=report;S.deals.push(ad(p.from)+ad(p.seller)+u(5000)+terms+report+u(T0)+u(T0+86400)+u(T0+86400)+u(0)+u(86400)+u(604800)+u(2)+u(1));return'0x1'}
 if(method==='eth_getTransactionReceipt')return{status:'0x1',logs:[{address:K,topics:['0x3d9035c2255c241e25d0659d4eed25f8b48a620084667404eb4000b6036b4b34','0x'+u(S.deals.length-1),'0x'+ad(S.pend.from)],data:'0x'+S.pend.nonce+u(0)}]};
 if(method==='eth_call'){const bb=b(params[1]);if(!S.archive&&bb<H0-1000)throw Error('missing trie node');const{to,data}=params[0];return to.toLowerCase()===MC&&data.startsWith('0x82ad56cb')?multi(data,bb):(()=>{const r=one(to.toLowerCase(),data,bb);if(r===null)throw Error('revert');return'0x'+r})()}
 throw Error('?'+method)}
globalThis.fetch=async(url,o)=>{const j=JSON.parse(o.body);S.http=(S.http||0)+1;const f=q=>{try{return{jsonrpc:'2.0',id:q.id,result:call(q)}}catch(e){return{jsonrpc:'2.0',id:q.id,error:{code:e.rv?3:-32000,message:e.message}}}};if(Array.isArray(j))S.batches++;return new Response(JSON.stringify(Array.isArray(j)?j.map(f).reverse():f(j)))};
const kvs=()=>{const m=new Map();return{m,get:async(k,t)=>{const v=m.get(k);return v==null?null:t==='json'?JSON.parse(v):v},put:async(k,v)=>{m.set(k,v)}}};
const key='0x'+'11'.repeat(32);
// 1. without the binding: demo as before; explicit settings win
ok(M.config({SELLER_KEY:key}).DATA_MODE==='demo'&&M.config({SELLER_KEY:key}).ready,'demo');
ok(M.config({SELLER_KEY:key,DATA:kvs(),DATA_MODE:'demo'}).DATA_MODE==='demo','explicit');
ok(M.config({SELLER_KEY:key,DATA_MODE:'market'}).setup.length===1,'needs kv');
const env={SELLER_KEY:key,DATA:kvs()},cfg=M.config(env);ok(cfg.DATA_MODE==='market'&&cfg.ready,'market');
// 2. reading and arithmetic against an independent calculation
const r=await M.marketRead(cfg);ok(r.problem===''&&r.hours.length===24,'24h '+r.problem);
console.log('batches',S.batches,'http',S.http);
for(const h of r.hours){ok(Math.abs(h.t-h.h*3600)<=300,'hour');ok(Math.abs(h.e/ethAt(h.t)-1)<1e-6&&Math.abs(h.c/btcAt(h.t)-1)<1e-6,'hour price')}
const o=JSON.parse(await M.marketBody(cfg,{buyer:'x'},true)),[e,b]=o.markets;
const t=r.now.t,near=(a,b2,tol)=>Math.abs(a-b2)<=tol;
for(const [m,f] of [[e,ethAt],[b,btcAt]]){ok(near(m.price/f(t),1,2e-5),'price');ok(near(m.average30m/f(t),1,2e-4),'twap');
 for(const [k,h] of [['h1',1],['h4',4],['h24',24]])ok(near(m.changePct[k],(f(t)/f(t-h*3600)-1)*100,0.02),k+m.changePct[k]);
 const g=r.hours.map(h=>f(h.t));ok(near(m.averages.last24h/(g.reduce((a,x)=>a+x)/24),1,2e-5),'avg');ok(near(m.averages.last6h/(g.slice(-6).reduce((a,x)=>a+x)/6),1,2e-5),'avg6');
 ok(near(m.range24h.high/Math.max(...g,f(t)),1,2e-5)&&near(m.range24h.low/Math.min(...g,f(t)),1,2e-5),'range');
 const l=g.slice(1).map((x,i)=>Math.log(x/g[i])),mu=l.reduce((a,x)=>a+x)/23,sd=Math.sqrt(l.reduce((a,x)=>a+(x-mu)**2,0)/22)*100;ok(near(m.hourlyVolatilityPct,sd,0.001),'vol')}
const http=S.http;await M.marketRead(cfg);ok(S.http-http<=4,'warm read is cheap '+(S.http-http));
// 3. refusals
S.cross=1.03;ok(/disagree/.test((await M.marketRead(cfg)).problem),'cross');S.cross=1;
S.twap=false;ok(JSON.parse(await M.marketBody(cfg,{},true)).markets[0].average30m===null,'no twap');S.twap=true;
S.swapTok=true;await assert.rejects(M.marketRead(cfg));n++;S.swapTok=false;
// 4. a whole sale over HTTP with fresh KV
const env2={SELLER_KEY:key,DATA:kvs()},W0=(M).default,get=(p,h={})=>W0.fetch(new Request('https://aic-x402.x.workers.dev'+p,{headers:h}),env2,{waitUntil(){}});
let q=await get('/api/signals');ok(q.status===402,'402');const pr=JSON.parse(Buffer.from(q.headers.get('PAYMENT-REQUIRED'),'base64'));const a=pr.accepts[0];
ok(a.extra.aic.acceptance.observe==='markets[].pair'&&a.amount==='5000'&&/Uniswap/.test(pr.resource.description),'offer');
const buyer='0x23c228668b10624a8ad95d9ea3020179cd43d5d0',pay=(nonce)=>Buffer.from(JSON.stringify({x402Version:2,accepted:a,payload:{signature:'0x'+'22'.repeat(65),authorization:{from:buyer,to:a.payTo,value:'5000',validAfter:'0',validBefore:String(T0+300),nonce:'0x'+nonce}}})).toString('base64');
const inf=await(await get('/aic/info')).json(),N1='ab'.repeat(32);S.pend={nonce:N1,from:buyer,seller:inf.sale.seller};
const s0=S.http;q=await get('/api/signals',{'PAYMENT-SIGNATURE':pay(N1)});const body=await q.text();ok(q.status===200,'sale '+body.slice(0,300));console.log('http requests in a cold sale',S.http-s0);
const hash=createHash('sha256').update(body).digest('hex');ok(hash===S.report,'hash on chain');
ok(M.observedAt(body,'markets[].pair').join()==='ETH/USDC,BTC/USDC','acceptance');
q=await get('/api/signals',{'PAYMENT-SIGNATURE':pay(N1)});ok(q.status===200&&(await q.text())===body&&S.deals.length===1,'same payment, same bytes, one charge');
S.cross=1.05;const N2='cd'.repeat(32);S.pend={nonce:N2,from:buyer,seller:inf.sale.seller};q=await get('/api/signals',{'PAYMENT-SIGNATURE':pay(N2)});ok(q.status===502&&/not taken/.test(await q.text())&&S.deals.length===1&&!S.used.has(N2),'bad data: no sale');S.cross=1;
// 5. pages and status
for(const p of ['/','/buy','/buyer','/seller','/llms.txt','/openapi.json','/aic/info','/aic/health','/.well-known/x402.json','/aic/market-status']){const x=await get(p),y=await x.text();ok(x.status===200,p);if(p==='/buyer')ok(!/डेमो ट्रेडिंग/.test(y),'text');if(p==='/seller')ok(!/डेमो सिग्नल/.test(y),'text2');if(/market-status/.test(p)){ok(JSON.parse(y).ok,'status')}}
for(const p of ['/.well-known/x402']){const m=await(await get(p)).json();ok(m.resources.length===1&&m.resources[0].url.endsWith('/api/signals')&&m.resources[0].accepts[0].amount==='5000','manifest')}
{const o=await(await get('/openapi.json')).json();const g=o.paths['/api/signals'].get;ok(g['x-payment-info'].price.amount==='0.005000'&&g['x-payment-info'].protocols[0].x402&&g.responses[402]&&o.info['x-guidance'],'openapi');ok(Object.values(o.paths).filter(x=>x.get&&x.get['x-payment-info']).length===1,'one paid');const b=await(await get('/api/signals')).json();ok(Array.isArray(b.accepts)&&b.accepts.length,'accepts in body')}
// 6. no archive: not enough hours, nothing sold
S.archive=false;const c3=M.config({SELLER_KEY:key,DATA:kvs()});let bad='';try{await M.marketBody(c3,{},true)}catch(x){bad=x.message}ok(/not taken/.test(bad),'archive '+bad);console.log(bad);S.archive=true;
// 7. cron
const c4={SELLER_KEY:key,DATA:kvs()};let job;await W0.scheduled({},c4,{waitUntil(p){job=p}});await job;ok(Object.keys(JSON.parse(c4.DATA.m.get('market:hours:v1'))).length===24,'cron fills');
console.log(n,'checks pass');
// 7. v1.5.0: only Harawal AI is for sale while its code is in KV
{const kv=kvs(),env5={SELLER_KEY:key,DATA:kv},go=(p,h={},e=env5)=>W0.fetch(new Request('https://aic-x402.x.workers.dev'+p,{headers:h}),e,{waitUntil(){}});
 const code='// a made-up agent\n// ==== HARAWAL AI : end ====';
 // a sale of the data that was finished before the change: the buyer still gets the same bytes
 let x=await go('/api/signals');const old=JSON.parse(Buffer.from(x.headers.get('PAYMENT-REQUIRED'),'base64')).accepts[0],N='ef'.repeat(32),payOf=(acc,nn)=>Buffer.from(JSON.stringify({x402Version:2,accepted:acc,payload:{signature:'0x'+'22'.repeat(65),authorization:{from:buyer,to:acc.payTo,value:'5000',validAfter:'0',validBefore:String(T0+300),nonce:'0x'+nn}}})).toString('base64');
 S.pend={nonce:N,from:buyer,seller:inf.sale.seller};x=await go('/api/signals',{'PAYMENT-SIGNATURE':payOf(old,N)});const bytes=await x.text();ok(x.status===200,'sold before');const count=S.deals.length;
 kv.m.set('product:harawal-ai',code);const clock=Date.now;Date.now=()=>clock()+61000; // the code is read at most once a minute
 let m=await(await go('/aic/market')).json();ok(m.items.length===1&&m.items[0].id==='harawal-ai'&&!/ETH|BTC/.test(JSON.stringify(m.items)),'only Harawal AI in the market');
 ok((await go('/aic/market/offer?id=own')).status===404&&(await go('/aic/market/offer?id=harawal-ai')).status===200,'offers');
 x=await go('/api/signals');ok(x.status===410&&/harawal-ai/.test(await x.text()),'the data is closed');
 x=await go('/api/signals',{'PAYMENT-SIGNATURE':payOf(old,N)});ok(x.status===200&&(await x.text())===bytes&&S.deals.length===count,'the earlier buyer gets the same bytes, no new deal');
 const N3='12'.repeat(32);x=await go('/api/signals',{'PAYMENT-SIGNATURE':payOf(old,N3)});ok(x.status===410&&S.deals.length===count&&!S.used.has(N3),'a new payment for the data is not taken');
 for(const p of ['/buy','/buyer']){x=await go(p+'?deal=3');ok(x.status===302&&x.headers.get('Location')==='/market?deal=3',p)}
 for(const p of ['/','/llms.txt','/openapi.json','/aic/info','/aic/health','/.well-known/x402.json','/market','/seller','/aic/market-status']){x=await go(p);const y=await x.text();ok(x.status===200,p);if(['/','/openapi.json','/aic/info','/.well-known/x402.json'].includes(p))ok(/api\/harawal-ai/.test(y)&&!/api\/signals|AIC market brief/.test(y),'text of '+p);if(p==='/llms.txt')ok(!/api\/signals|AIC market brief/.test(y),'guide')}
 const rpc=async(name)=>(await(await W0.fetch(new Request('https://aic-x402.x.workers.dev/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{}}})}),env5,{waitUntil(){}})).json()).result;
 ok(/Harawal/.test((await rpc('aic_offer')).content[0].text)&&(await rpc('aic_market')).structuredContent.items.length===1,'mcp');
 // Harawal AI itself is still sold
 x=await go('/api/harawal-ai');ok(x.status===402,'402 for the agent');const a5=JSON.parse(Buffer.from(x.headers.get('PAYMENT-REQUIRED'),'base64')).accepts[0],N4='34'.repeat(32);S.pend={nonce:N4,from:buyer,seller:inf.sale.seller};x=await go('/api/harawal-ai',{'PAYMENT-SIGNATURE':payOf(a5,N4)});ok(x.status===200&&(await x.text())===code,'the agent is sold');
 // back again with one setting
 m=await(await go('/aic/market',{},{...env5,SELL_DATA:'on'})).json();ok(m.items.length===2&&(await go('/api/signals',{},{...env5,SELL_DATA:'on'})).status===402,'SELL_DATA = on');Date.now=clock;}
console.log('with v1.5.0 pass',n);
