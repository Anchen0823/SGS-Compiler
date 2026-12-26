// Offline unit tests for the bundled user interface, with lightweight control
// doubles. This does not render pixels and requires no browser.
'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||__dirname+'/docs/index.html','utf8');
const ids=new Map(), timers=[],files=[],blobs=[];
class Widget{
  constructor(tag){
    this.tag=tag;this.style={setProperty:()=>{}};this.open=false; this.children=[];this.value='';this.className='';
    this.scrollTop=0;this.scrollLeft=0;this.clientHeight=280;this.offsetHeight=40;
    this.classList={toggle:()=>{},add:()=>{},remove:()=>{}};
  }
  set textContent(x){this.children=[];this.txt=String(x)}
  get textContent(){return (this.txt||'')+this.children.map(x=>x.textContent).join('')}
  setAttribute(k,v){this[k]=v}
  append(...items){for(const y of items)this.children.push(...(y.tag==='fragment'?y.children:[y]))}
  replaceChildren(...items){this.txt='';this.children=[];this.append(...items)}
  getBoundingClientRect(){return {top:0}}
  click(){if(this.download){files.push(this.download);return}assert.ok(!this.disabled);this.onclick?.()}
  showModal(){this.open=true}
  close(){this.open=false}
  remove(){}
  scrollIntoView(){}
}
for(const m of html.matchAll(/<(\w+)[^>]*? id="(\w+)"/g)){
  assert(!ids.has(m[2]));ids.set(m[2],new Widget(m[1]));
}
const $=id=>{assert(ids.has(id),'missing element '+id);return ids.get(id)};
const context=vm.createContext({document:{body:new Widget('body'),createElement:x=>new Widget(x),createDocumentFragment:()=>new Widget('fragment'),getElementById:$},
 clearTimeout:()=>{},getComputedStyle:()=>({lineHeight:'26px'}),setTimeout:f=>timers.push(f),
 Blob,URL:{createObjectURL:b=>{blobs.push(b);return 'unit-test'},revokeObjectURL:()=>{}}});
function flush(){let n=0;while(timers.length){assert(++n<500);timers.shift()();}}
const code=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];assert.equal(code.length,2);
for(const m of code)vm.runInContext(m[1],context);
const tap=id=>{$(id).click();flush()};
function src(s){$('src').value=s;$('src').oninput();assert($('step').disabled);tap('compile');}
async function main(){
 assert.equal($('status').textContent,'已编译');
 assert.equal($('pc').textContent,'12345');
 assert.equal($('board').children.length,5);
 assert.equal($('rows').children.length,12);
 assert.equal($('rack').children.length,4);assert.equal($('sgPC').textContent,'12345');
 const focus=()=>$('focusArea').textContent;
 const mast=html.slice(html.indexOf('<div class="mast">'),html.indexOf('<div class="hall">'));
 assert.match(mast,/忍标记 = 寄存器 A[\s\S]*暴怒标记 ÷ 2 = 寄存器 B/);
 assert.equal(focus(),'');
 assert.equal($('sgFeed').textContent,'');
 tap('sgHelp');assert.match($('popContent').textContent,/空格/);tap('closePop');
 for(let i=0;i<11;i++)tap('byRound');
 assert.equal($('sgA').textContent,'3');assert.equal($('sgB').textContent,'8');
 assert.match(focus(),/巧变/);tap('sgReset');
 tap('byCard');assert.equal($('rack').children.length,5);assert.match($('focusArea').textContent,/突袭/);
 const hand=$('rack').textContent;tap('sgBack');assert.equal($('rack').children.length,4);
 tap('byCard');assert.equal($('rack').textContent,hand);
 tap('byTurn');assert.equal($('currentHero').textContent,'神司马懿');
 tap('byPhase');assert.match($('sgStage').textContent,/判定/);
 tap('byRound');assert.equal($('sgPC').textContent,'42345');
 tap('sgLog');assert($('sgDialog').open);tap('closePop');
 tap('stock');assert($('sgDialog').open);tap('closePop');
 tap('waste');tap('closePop');tap('sgReset');tap('byEvent');
 tap('gotoLab');assert($('arena').hidden);tap('toGame');assert(!$('arena').hidden);
 tap('sgReset');$('auto').click();$('auto').click();flush();assert.equal($('auto').textContent,'▶ 自动');
 tap('sgFast');assert.equal(focus(),'返回 7');
 assert.equal($('sgPC').textContent,'42245');assert.equal($('sgB').textContent,'14');
 for(const [i,result] of [[1,18],[2,1],[3,3]]){
   $('demos').value=String(i);$('demos').onchange();
   assert.equal(focus(),'');tap('sgFast');assert.equal(focus(),'返回 '+result);
 }
 $('demos').value='0';$('demos').onchange();tap('sgFast');
 tap('sgBack');tap('sgReset');tap('gotoLab');
 tap('step');assert.equal($('pc').textContent,'42345');
 tap('back');assert.equal($('pc').textContent,'12345');
 tap('stmt');assert.equal($('pc').textContent,'42315');
 tap('stmt');assert.equal($('a').textContent,'3');
 tap('run');assert.equal($('op').textContent,'返回 7');
 assert.equal($('ticks').textContent,'46 轮');
 tap('reset');assert.equal($('r').textContent,'6');
 $('search').value='L5';$('search').oninput();assert.equal($('rows').children.length,4);
 tap('locate');assert.equal($('rows').children.length,12);
 tap('csv');tap('json');tap('save');tap('trace');
 assert.deepEqual(files,['sum.csv','sum.json','sum.sgs','sum.trace.csv']);
 const rows=(await blobs[3].text()).trim().split('\r\n');
 assert.equal(rows.length,48);
 assert.match(rows[1],/青釭剑 1 → 4/);
 assert.match(rows.at(-1),/"42245","0","14","7"$/);
 assert.match(await blobs[0].text(),/青釭剑/);assert.equal(JSON.parse(await blobs[1].text()).stats.controls,9);
 assert.match(await blobs[2].text(),/while/);
 for(const [i,n] of [7,18,1,3].entries()){
   $('examples').value=String(i);$('examples').onchange();tap('run');assert.equal($('op').textContent,'返回 '+n);
 }
 src('let v=0;\nwhile(v){v--');assert.match($('error').textContent,/第 2 行/);assert($('run').disabled);
 src('let n = 9;\nwhile(n) {n--;}\nreturn n;');
 $('run').click();assert.equal($('run').textContent,'暂停');tap('run');assert.equal($('ticks').textContent,'0 轮');
 tap('run');assert.equal($('op').textContent,'返回 0');
 src('let 数 = 2;\n数 += 10;\nreturn 数;');tap('run');assert.equal($('op').textContent,'返回 12');
 tap('toGame');assert.equal(focus(),'返回 12');tap('gotoLab');
 src('let x=1; while(x){}');tap('run');assert.match($('live').textContent,/上限/);
 console.log('Offline UI logic: examples, editor, errors, navigation, filters, pause, limits, downloads passed');
}
main().catch(e=>{console.error(e);process.exitCode=1});
