// In the same scope as the editor: state always denotes a committed round.
// match stores the partial round, the actual card zones and the undoable log.
const T=Tabletop, heroes=['zhangliao','simayi','diaochan','huatuo','lvbu','zhanghe'],
  weapons=['qinggang','renwang','jueying','chitu','muniu'],
  skills=['突袭','忍戒 · 极略','离间 · 闭月','青囊 · 急救','狂暴 · 无前','巧变'],
  kinds=['武器','防具','坐骑 +1','坐骑 −1','宝物'],
  controlsByUnit={event:'byEvent',card:'byCard',phase:'byPhase',turn:'byTurn',round:'byRound'},
  unitNames={event:'动作',card:'单牌',phase:'阶段',turn:'回合',round:'整轮'},
  seatInfo=['主公。除增加忍的指令外，摸牌阶段用突袭获得神司马懿的一张手牌。','已觉醒。弃牌阶段弃置一张牌获得一忍。用极略取得完杀消耗一忍。','增加暴怒时，弃一张牌发动离间。张辽视为对神吕布使用决斗。结束阶段不发动闭月。','神吕布受伤后，在出牌阶段弃一张手牌发动青囊，为其回复一点体力。','受到一点伤害后获得一枚暴怒。发动无前消耗两枚暴怒。','两次发动巧变，分别跳过摸牌与出牌。先取两张手牌，再移动一件装备。'];
let match=null,unit='card',playing=false,timer=null,sourceCache=null,flight=null,fastHint='',demoName='custom';
const watch=0;
const paint=(id,v)=>$(id).textContent=String(v);
const pic=name=>'art/'+name+'.webp';
function goldCard(id){
 const c=T.cards[id],g=T.gear.indexOf(id),card=el('button','paper');
 card.setAttribute('aria-label',T.label(id));card.title=T.label(id);
 if(g!==-1){
  const img=el('img','printed');img.src=pic(weapons[g]);img.alt=c.name;card.append(img);
 }else{
  const inner=el('span','face'),symbol=el('span','symbol'+(c.red?' red':''));
  symbol.append(el('span','',c.rank),el('span','',c.suit));
  const caption=el('span','cardName'+(c.name.length===1?' one':c.name.length>3?' long':'')+(['桃','火杀','闪'].includes(c.name)?' red':''),c.name);
  const fig=el('span','fig');
  fig.style.backgroundPosition=((c.art%4)*100/3)+'% '+(Math.floor(c.art/4)*50)+'%';
  inner.append(fig,symbol,caption,el('span','stamp',c.type));card.append(inner);
 }
 card.onclick=()=>showCard(id);
 return card;
}
function stackOf(ids){
 const div=el('div','collection');
 for(const id of ids)div.append(goldCard(id));
 return div;
}
function pausePlay(){
 playing=false;
 if(timer!==null){clearTimeout(timer);timer=null;}
 if(match)refreshActions();
}
function popup(title,...nodes){
 pausePlay();
 paint('popTitle',title);$('popContent').replaceChildren(...nodes);
 const box=$('sgDialog');
 if(!box.open)box.showModal();
 box.scrollTop=0;
}
function showCard(id){
 const box=el('div','solo'),c=T.cards[id];const card=goldCard(id);card.disabled=false;card.onclick=null;
 box.append(card);
 const g=T.gear.indexOf(id),owner=match.hands.findIndex(h=>h.includes(id));
 const where=g>=0?T.names[+match.pc[g]-1]+' · '+kinds[g]:
   id===T.virtual?'技能产生的虚拟牌，不进入牌堆':owner!==-1?T.names[owner]+' · 手牌':match.discard.includes(id)?'弃牌堆':'摸牌堆';
 popup(T.label(id),box,el('p','',where+(id===T.virtual?'':'　实体牌 #'+(id+1))));
}
function showSeat(i){
 const h=match.hands[i],head=el('div','popHero'),img=el('img','heroZoom'),text=el('div');
 img.src=pic(heroes[i]);img.alt=T.names[i];
 text.append(el('b','',skills[i]),el('p','',seatInfo[i]),el('p','','体力 '+match.hp[i]+' / '+T.hp0[i]));
 if(i===1||i===4)text.append(el('p','',i===1?'忍 '+match.a:'暴怒 '+match.rage));
 const eq=T.gear.filter((x,j)=>Number(match.pc[j])===i+1);
 head.append(img,text);
 popup((i+1)+' 号位 · '+T.names[i],head,el('b','','手牌 · '+h.length),stackOf(h),el('b','','装备 · '+eq.length),stackOf(eq));
}
const introductions={
 sum:'从 3 开始，每消耗一枚忍就加 1，直到 4 枚忍用完。',
 times:'每用掉一枚忍，结果就加 3。重复 6 次，算出 6 × 3。',
 parity:'从 9 枚忍开始，每次拿走 2 枚。剩 1 枚是奇数，剩 0 枚是偶数。',
 packed:'保留 a 和 b，把 2 + 1 的和存入 c。三个数分别藏在忍的因数 2、3、5 的指数里。'
};
function showHelp(){
 const overview=[
  '这六名武将在执行程序。技能改变标记的数量，张郃移动装备，决定接下来执行哪一步。',
  introductions[demoName]||(program.mode==='direct'?'第一个变量看忍的数量，第二个变量看暴怒数量的一半。':'多个变量分别存放在忍的质因数分解的指数中。')
 ];
 if(demoName==='sum')overview.push(
  '看神司马懿的「忍」就知道还要加几次（x）。看神吕布的「暴怒」就知道当前的数（y），两枚算 1，所以开局的 6 枚代表 3。',
  '点「演示加 1」走完一次循环。极略消耗一枚忍（x--），离间让吕布受伤两次，狂暴共增加两枚暴怒（y++）。中间华佗会给吕布回血。',
  '一次加 1 要用 11 轮。四次共 44 轮，再用 2 轮确认忍已用完。最后的 return y 就是读出 14 ÷ 2 = 7。');
 overview.push('点「一张牌」看每张牌怎么出，点「快进」直接查看结果。点武将能看技能和手牌。');
 const help=[
 '所有手牌对调试者可见。点卡牌放大，点顶部牌堆查看剩余顺序。',
 '每按一次底部按钮就向前推进。动作走一次结算，包含伤害、治疗、标记和空阶段。一张牌停在下次摸牌、移交、弃牌、虚拟决斗或移装备，若此轮已无牌可移动则跨到下一轮或停机。',
 '阶段完成当前阶段。回合走完一名武将。整轮走到张郃结束。金色阶段条标记接下来要执行的位置，中间显示刚才的动作。战报保留最近 180 个事件。',
 '自动按选中的粒度播放，倍率可以随时调整。空格播放或暂停，方向键左右回退和前进。快进直接执行到停机或计算上限。一次跳过超过 20 万轮时会按对应布局与标记重新配手牌。',
 '点编辑程序可以修改源码、导出编译结果。轮中进入编辑器会看到本轮开始时的寄存器快照。尚未修改源码时可以原样返回。编译会创建新局面。',
 'SGS·C 2.1 · 使用身份局 161 张牌的演示牌序，固定种子洗牌。五件装备记录位置，忍和暴怒记录数值。模拟范围限于本程序对应的技能和选牌策略。'
 ];
 const more=el('details');
 more.append(el('summary','','操作、快捷键与模拟范围'),...help.map(s=>el('p','',s)));
 popup('这局怎么算？',...overview.map(s=>el('p','',s)),more);
}
function listLine(e){
 const row=el('div','record');
 row.append(el('small','','第 '+fmt(e.round)+' 轮 · '+T.phases[e.phase]+'阶段'),
     el('b','',T.names[e.who]+' '));
 if(e.skill)row.append(el('i','','〖'+e.skill+'〗 '));
 row.append(el('span','',e.msg));return row;
}
function equipButton(g,slot=false){
 const card=T.cards[T.gear[g]],b=el('button',slot?'':'namegear');
 const thumb=el('span','eqpic');
 thumb.style.backgroundImage='url("'+pic(weapons[g])+'")';
 b.append(thumb);
 if(slot||match.pc.split('').filter(x=>x===match.pc[g]).length<2)b.append(el('span','',card.name));
 b.title=card.name+' · '+kinds[g];b.setAttribute('aria-label',b.title);
 if(slot)b.append(el('span','',card.suit+card.rank));
 b.onclick=()=>showCard(card.id);return b;
}
function renderHero(i,active){
 const t=match,seat=$('pos'+i);
 const box=el('div','seatbox'+(active===i?' acting':''));
 const portrait=el('button','portrait');portrait.title='查看'+T.names[i]+'的手牌和装备';
 portrait.setAttribute('aria-label',T.names[i]+' · 手牌 '+t.hands[i].length+' · 体力 '+t.hp[i]);
 portrait.onclick=()=>showSeat(i);
 const img=el('img');img.src=pic(heroes[i]);img.alt=T.names[i];
 const camp='魏神群群神魏'[i],hp=el('span','gems');
 for(let h=0;h<T.hp0[i];h++)hp.append(el('i',h<t.hp[i]?'':'lost'));
 const band=el('span','skillband');band.append(el('i',i?'':'lord',i?String(i+1):'主'),el('span','',skills[i]));
 portrait.append(img,el('span','camp '+(camp==='神'?'god':camp==='群'?'gray':''),camp),
   el('span','vname'+(i===1?' long':''),T.names[i]),hp,el('span','handcount',t.hands[i].length),band);
 if(i===1||i===4)portrait.append(el('span','marktoken'+(i===4?' fire':''),i===1?'忍 '+t.a:'怒 '+t.rage));
 box.append(portrait);
 const list=T.gear.map((x,g)=>g).filter(g=>Number(t.pc[g])===i+1);
 if(i&&list.length){
  const bar=el('div','equipline'+(list.length>1?' multi':''));
  for(const g of list)bar.append(equipButton(g));box.append(bar);
 }
 seat.replaceChildren(box);
}
function renderHand(){
 const t=match,h=t.hands[watch],rack=$('rack');
 const cards=h.map(x=>goldCard(x));
 const size=Math.max(1,h.length);rack.style.setProperty('--count',size);
 if(size>=5)cards.forEach(c=>c.classList.add('packed'));
 rack.replaceChildren(...cards);
 $('slots').replaceChildren(...kinds.map((kind,i)=>{
   if(Number(t.pc[i])===watch+1)return equipButton(i,true);
   const b=el('button','',kind);b.disabled=true;return b;
 }));
}
// Stop only at the while condition or return. Run the normal table rules so
// switching to single-card play preserves the deck, hands and undo history.
function teachStep(){
 if(demoName!=='sum'||busy||dirty||playing||halted()||match.index||state.pc!==program.initial.pc)return;
 clearFlight();fastHint='';saveState();
 do{
  match=T.step(program,match,'round');state=match.base;
 }while(!halted()&&state.pc!==program.initial.pc);
 draw();
}
function sumLesson(p,t,done){
 const start=BigInt(p.initial.rage)/2n,now=t.rage/2n,added=now-start;
 const spot=el('div','spot lesson');
 const heading=done?'返回 '+S.result(p,t.base):added?(now-1n)+' + 1 = '+now:'用武将算 '+t.a+' + '+start;
 spot.append(el('div','eventTitle',heading));
 if(done){
  const route=Array.from({length:Number(added)+1},(_,i)=>start+BigInt(i)).join(' → ');
  spot.append(el('div','trail',route),
   el('div','lessonLine','用完 '+added+' 枚忍，从 '+start+' 开始加了 '+added+' 次 1'),
   el('div','lessonLine','return y 读出暴怒的一半，'+t.rage+' ÷ 2 = '+now));
 }else{
  const first=added?(t.a?'用掉 1 枚忍，还要加 '+t.a+' 次':'忍已用完，循环结束'):'司马懿有 '+t.a+' 枚忍，要加 '+t.a+' 次 1';
  const second=added?'暴怒增加 2 枚，'+t.rage+' ÷ 2 = '+now:'吕布的暴怒两枚算 1，'+t.rage+' ÷ 2 = '+start;
  spot.append(el('div','lessonLine',first),el('div','lessonLine',second));
  if(!playing){
   const go=el('button','learnNext',!t.a?'读出结果':added?'再加 1':'演示加 1');
   go.onclick=teachStep;go.disabled=busy||dirty;spot.append(go);
  }
 }
 return spot;
}
function explainReturn(p,t,answer){
 const out=p.rows[t.base.pc].out;
 if(!out)return '已执行 '+fmt(t.base.round)+' 轮 · 布局 '+t.pc;
 if(demoName==='times')return '从 0 开始，连续加了 6 次 3。暴怒 '+t.rage+' ÷ 2 = '+answer;
 if(demoName==='parity')return '9 每次减 2，最后还剩 '+t.a+'。返回 1 表示奇数。';
 if(demoName==='packed')return 'c = 2 + 1。忍 '+t.a+' = 2² × 3 × 5³，5 的指数就是 c。';
 if(out.n!==undefined)return '执行到第 '+p.rows[t.base.pc].line+' 行，直接返回常数 '+answer;
 const name=p.names[out.v];
 const where=p.mode!=='direct'?'忍中因子 '+p.primes[out.v]+' 的指数':out.v?'暴怒 '+t.rage+' ÷ 2':'忍的数量';
 return 'return '+name+' 读出'+where+'，得到 '+answer;
}
function focusEvent(p,t){
 const center=$('focusArea'),current=p.rows[t.base.pc],done=T.halted(p,t);
 const n=done?null:T.plan(p,t.base)[t.index],prev=t.last;
 let title='',detail='',next='',card;
 if(done){
   const answer=S.result(p,t.base);
   title=answer===null?'推演结束':'返回 '+answer;
   detail=explainReturn(p,t,answer);
   if(answer!==null)next='已执行 '+fmt(t.base.round)+' 轮 · 布局 '+t.pc;
 }else{
   next='接下来 · '+T.names[n.who]+' · '+T.phases[n.phase]+'阶段';
   if(!t.base.round&&!t.index&&introductions[demoName]){
    title=examples.find(e=>e.name===demoName).title;detail=introductions[demoName];
    next='点「一张牌」看过程，或「快进」看结果';
   }else if(!prev){
    title=t.base.round?'继续推演':'张辽先行';
    detail=(t.base.round?'已完成 '+fmt(t.base.round)+' 轮':'点「一张牌」看突袭，或自动播放');
    if(current.op==='A+'&&!t.base.round)detail='点「一张牌」摸牌，或自动播放';
   }else{
    title=prev.skill||({gear:'巧变',draw:'摸牌',discard:'弃牌',hurt:'受伤',heal:'回复',test:'判零'}[prev.kind])||T.phases[prev.phase]+'阶段';
    detail=T.names[prev.who]+' · '+prev.msg;
    card=prev.card;
    if(prev.phase===5&&prev.who===5){
     const move=t.log.slice().reverse().find(x=>x.kind==='gear'&&x.round===prev.round);
     if(move){title='巧变';detail=move.msg;card=move.card;}
    }
   }
 }
 if(demoName==='sum'&&(done||(!t.index&&t.base.pc===p.initial.pc))){
  center.className='center';center.replaceChildren(sumLesson(p,t,done));
 }else{
  center.className='center'+(card===undefined?'':' hasCard');
  const spot=el('div','spot');spot.append(el('div','eventTitle',title),el('div','eventText',detail),el('div','nextAction',next));
  if(card===undefined)center.replaceChildren(spot);else center.replaceChildren(goldCard(card),spot);
 }
 paint('currentHero',done?'已停机':T.names[n.who]);
 $('phases').replaceChildren(...T.phases.map((name,i)=>el('span',n&&n.phase===i?'this':'',name)));
 return n;
}
function refreshActions(){
 const locked=dirty||busy,done=match&&T.halted(program,match);
 for(const [key,id] of Object.entries(controlsByUnit)){
  const btn=$(id);btn.disabled=locked||done;
  btn.className=key===unit?'picked':'';btn.setAttribute('aria-pressed',String(key===unit));
 }
 $('sgBack').disabled=locked||!history.length;
 $('sgReset').disabled=locked;
 $('sgStmt').disabled=locked||done;
 $('sgFast').disabled=dirty||done;
 $('auto').disabled=locked||done;
 $('gotoLab').disabled=busy;
 $('demos').disabled=busy;
 paint('auto',playing?'Ⅱ 暂停':'▶ 自动');
 $('auto').title='自动 · '+unitNames[unit];
 paint('sgFast',busy?'停止':'快进');
}
function renderRoom(notice=''){
 if(!match||$('arena').hidden)return;
 const t=match,p=program,r=p.rows[t.base.pc],done=T.halted(p,t);
 const n=focusEvent(p,t);
 for(let i=0;i<6;i++)renderHero(i,n?n.who:-1);
 renderHand();
 paint('leftDeck',t.deck.length);paint('leftWaste',t.discard.length);
 paint('wash','洗牌 '+t.washes+' 次 · 已过 '+fmt(t.base.round)+' 轮');
 paint('sgRound',fmt(t.base.round+(done?0:1)));paint('sgPC',t.pc);paint('sgA',t.a);paint('sgB',t.rage);
 paint('sgLine','L'+r.line+' · '+S.desc[r.op]);
 if(sourceCache!==p){
  sourceCache=p;const rows=p.source.split('\n').map((code,i)=>{
   const row=el('div','sourceRow');row.append(el('em','',i+1),el('span','',code));
   return row;
  });
  $('snippet').replaceChildren(...rows);
 }
 const snippets=$('snippet');
 let j=0;for(const node of snippets.children){j++;node.className='sourceRow'+(j===r.line?' hit':'');}
 const target=snippets.children[r.line-1];
 if(target)snippets.scrollTop=Math.max(0,(r.line-1)*target.offsetHeight-snippets.clientHeight/2+12);
 const vals=t.index?null:S.decode(p,t.base),ans=S.result(p,t.base);
 if(demoName==='sum'){
  const amount=t.rage%2n?'暴怒 '+t.rage+'，再得 1 枚才加 1':'y = '+t.rage+' ÷ 2 = '+t.rage/2n;
  paint('sgVars','x = 忍 = '+t.a+'　'+amount);
 }else paint('sgVars',vals?[...p.names.map((x,i)=>x+' = '+vals[i]),...(ans!==null?['return '+ans]:[])].join('　')||'无变量':'L'+r.line+' 执行中 · '+S.desc[r.op]+' · '+t.pc);
 const entries=t.log.filter(e=>e.kind!=='pass'||e===t.last||e.phase===0).slice(-26);
 const intro=demoName==='sum'?['六名武将按程序行动。忍是还要加几次，暴怒的一半是当前的数。','一次循环用掉 1 枚忍，增加 2 枚暴怒。点「演示加 1」试试，或点「一张牌」细看。']:[done?'已停机':'牌局就绪 · 轮到张辽。点击武将可查手牌和装备。',S.rules[r.op]];
 $('sgFeed').replaceChildren(...(entries.length?entries.map(listLine):intro.map(s=>el('div','record',s))));
 const feed=$('sgFeed');feed.scrollTop=feed.scrollHeight;
 paint('sgStage',n?T.names[n.who]+' · '+T.phases[n.phase]:'终止布局');
 const recap=done&&demoName==='sum'?'每次加 1 用 11 轮，最后用 2 轮判断退出。共 '+t.base.round+' 轮。':'';
 paint('sgNote',fastHint||recap||notice||(t.reshaped?'长距离快进后已重配手牌。':done?'推演结束。可回退或重置。':(playing?'播放中 · ':'步进 · ')+unitNames[unit]+'　'+(r.to.length?'本轮目标 '+r.to[S.pick(r,t.base)]:'')+'　'+(n?'下一动作：'+(n.skill||n.msg):'')));
 refreshActions();
}
function clearFlight(){if(flight){flight.remove();flight=null;}}
function fly(e){
 if(e){
  const pulse={hurt:[4,'−1'],heal:[4,'+1'],rage:[4,'怒 +1'],plus:[1,'忍 +1'],minus:[1,'忍 −1'],wu:[4,'怒 −2']}[e.kind];
  if(pulse)$('pos'+pulse[0]).append(el('span','noticeFloat '+e.kind,pulse[1]));
 }
 if(!e||e.card===undefined||!document.body.animate||typeof matchMedia!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const xy=j=>{
  const q=$(j==='deck'?'stock':j==='discard'?'waste':'pos'+j).getBoundingClientRect();
  return [q.left+q.width/2-33,q.top+q.height/2-44];
 };
 const a=xy(e.from),b=xy(e.to),node=goldCard(e.card);node.classList.add('flight');
 node.tabIndex=-1;node.onclick=null;$('flightLayer').append(node);flight=node;
 const at=(x,y,r,s)=>'translate('+x+'px,'+y+'px) rotate('+r+'deg) scale('+s+')';
 const anim=node.animate([{transform:at(...a,-9,.6),opacity:.25},
  {transform:at((a[0]+b[0])/2,(a[1]+b[1])/2-27,5,1.14),opacity:1,offset:.48},
  {transform:at(...b,0,.6),opacity:.1}],{duration:playing?Math.min(470,Number($('speed').value)*.83):450,easing:'ease-in-out'});
 anim.onfinish=anim.oncancel=()=>{node.remove();if(flight===node)flight=null;};
}
function stepRoom(key){
 if(busy||dirty||halted())return;
 clearFlight();unit=key;fastHint='';saveState();
 match=T.step(program,match,key);
 state=match.base;
 if(halted())pausePlay();
 renderRoom();fly(match.last);
}
function playToggle(){
 if(playing){pausePlay();renderRoom();return;}
 if(busy||dirty||halted())return;
 playing=true;
 const tick=()=>{
  if(!playing)return;
  stepRoom(unit);
  if(playing)timer=setTimeout(tick,Number($('speed').value));
 };
 tick();
}
function initRoom(){
 for(const [key,id] of Object.entries(controlsByUnit))$(id).onclick=()=>{pausePlay();stepRoom(key);};
 $('speed').value='1000';$('auto').onclick=playToggle;
 $('sgBack').onclick=()=>{pausePlay();$('back').onclick();};
 $('sgReset').onclick=()=>{pausePlay();$('reset').onclick();};
 $('sgStmt').onclick=()=>{pausePlay();advance(true);};
 $('sgFast').onclick=()=>{pausePlay();advance(false);};
 $('sgLog').onclick=()=>{
  const r=match.last?.round,events=match.log.filter(e=>e.round===r);
  popup('第 '+(r||1)+' 轮 · 逐动作记录',...(events.length?events.map(listLine):[el('p','','尚无记录。')]));
 };
 $('sgHelp').onclick=showHelp;
 $('stock').onclick=()=>popup('牌堆 · '+match.deck.length,el('p','','从上到下显示，第一张是下一张摸到的牌。'),stackOf([...match.deck].reverse()));
 $('waste').onclick=()=>popup('弃牌堆 · '+match.discard.length,el('p','','最近弃置的牌排在前面。'),stackOf([...match.discard].reverse()));
 $('closePop').onclick=()=>$('sgDialog').close();
 $('sgDialog').onclick=e=>{if(e.target===$('sgDialog'))$('sgDialog').close();};
 for(let i=0;i<examples.length;i++){
  const o=el('option','',examples[i].title);o.value=i;$('demos').append(o);
 }
 const own=el('option','','自定义程序');own.value='custom';own.disabled=true;$('demos').append(own);
 $('demos').onchange=()=>{pausePlay();$('examples').value=$('demos').value;sample();};
 $('gotoLab').onclick=()=>{
  pausePlay();clearFlight();$('arena').hidden=true;$('lab').hidden=false;
  draw(match.index?'牌桌已暂停。下方展示本轮开始时的状态，返回可继续逐张执行。':'');
  if(typeof window!=='undefined')window.scrollTo(0,0);
 };
 $('toGame').onclick=()=>{
  if(busy)return;
  if(dirty)compile();
  if(dirty)return;
  $('lab').hidden=true;$('arena').hidden=false;renderRoom();
  if(typeof window!=='undefined')window.scrollTo(0,0);
 };
 if(document.addEventListener)document.addEventListener('keydown',e=>{
  if($('arena').hidden||$('sgDialog').open||e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='SELECT')return;
  if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();playToggle();}
  else if(e.key==='ArrowRight'){e.preventDefault();pausePlay();stepRoom(unit);}
  else if(e.key==='ArrowLeft'){e.preventDefault();if(!$('sgBack').disabled)$('sgBack').click();}
 });
}
