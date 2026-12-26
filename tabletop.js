/* Six-seat execution trace for SGS·C. Card order and choices are deterministic.
   A compiled edge is committed only when all six turns have finished. */
'use strict';
const Tabletop=(()=>{
const S=typeof SGSC!=='undefined'?SGSC:require('./compiler.js');
const names=['张辽','神司马懿','貂蝉','华佗','神吕布','张郃'];
const phases=['准备','判定','摸牌','出牌','弃牌','结束'];
const hp0=[5,3,3,3,5,4];
const cards=[], gear=[], suit='♠♣♥♦', rank=' A23456789TJQK';
function add(name,pips,art,type='基本'){
 for(const [i,list] of pips.split('/').entries())for(const value of list){
  const id=cards.length;
  const c={id,name,suit:suit[i],rank:value==='T'?'10':value,red:i>=2,art,type};
  if(!suit[i]||rank.indexOf(value)<1)throw Error('无效花色点数');
  cards.push(c);
  if(S.items.includes(name))gear[S.items.indexOf(name)]=id;
 }
}
// Rank lists in spade/club/heart/diamond order. Standard + EX + 军争 + 木牛流马.
add('杀','78899TT/2345678899TTJJ/TTJ/6789TK',0);
add('火杀','//47T/45',0);add('雷杀','45678/5678',0);
add('闪','//2289JQK/223456677889TTJJJ',1);add('桃','//34566789Q/23Q',2);add('酒','39/39//9',3);
for(const [name,v,a] of [
 ['过河拆桥','34Q/34/Q',5],['顺手牵羊','34J///34',6],['决斗','A/A//A',4],
 ['借刀杀人','/QK',0],['无中生有','//789J',6],['无懈可击','JK/QK/AK/Q',7],
 ['铁索连环','JQ/TJQK',6],['火攻','//23/Q',5],['万箭齐发','//A',5],
 ['南蛮入侵','7K/7',4],['桃园结义','//A',2],['五谷丰登','//34',6],
 ['闪电','A//Q',5],['乐不思蜀','6/6/6',7],['兵粮寸断','T/4',11]
])add(name,v,a,'锦囊');
for(const [name,v,a] of [
 ['诸葛连弩','/A//A',5],['青釭剑','6',8],['雌雄双股剑','2',8],['寒冰剑','2',8],
 ['古锭刀','A',0],['贯石斧','///5',4],['青龙偃月刀','5',0],['丈八蛇矛','Q',4],
 ['方天画戟','///Q',4],['朱雀羽扇','///A',7],['麒麟弓','//5',5],
 ['八卦阵','2/2',9],['仁王盾','/2',9],['藤甲','2/2',9],['白银狮子','/A',9],
 ['绝影','5',10],['爪黄飞电','//K',10],['骅骝','///K',10],['的卢','/5',10],
 ['大宛','K',10],['赤兔','//5',10],['紫骍','///K',10],['木牛流马','///5',11]
])add(name,v,a,'装备');
const virtual=cards.length;
cards.push({id:virtual,name:'决斗',art:4,suit:'',rank:'虚',type:'视为'});
const pool=cards.slice(0,virtual).map(c=>c.id).filter(id=>!gear.includes(id));
const label=id=>cards[id].suit+cards[id].rank+'【'+cards[id].name+'】';
function requireThat(ok,why){if(!ok)throw Error(why)}
function random(t,n){
 t.seed=(Math.imul(t.seed,1664525)+1013904223)>>>0;
 return Math.floor(t.seed*n/4294967296);
}
function shuffle(t){
 for(let i=t.deck.length-1;i>0;i--){
  const j=random(t,i+1);[t.deck[i],t.deck[j]]=[t.deck[j],t.deck[i]];
 }
}
function initial(p,s=S.initial(p),seed=740){
 const t={base:s,a:s.a,rage:s.rage,pc:s.pc,index:0,deck:pool.slice(),discard:[],hands:[],hp:hp0.slice(),
   seed,washes:0,log:[],last:null,reshaped:false};
 shuffle(t);
 for(const count of p.hands)t.hands.push(t.deck.splice(-count));
 return t;
}
function copy(t){
 return {...t,hands:t.hands.map(x=>x.slice()),hp:t.hp.slice(),deck:t.deck.slice(),
  discard:t.discard.slice(),log:t.log.slice()};
}
const halted=(p,t)=>p.rows[t.base.pc].op==='H';
function plan(p,base){
 const row=p.rows[base.pc],op=row.op;
 if(op==='H')return [];
 const events=[];
 for(let who=0;who<6;who++)for(let phase=0;phase<6;phase++){
  const push=(kind,msg,arg,skill)=>events.push({kind,msg,arg,skill,who,phase});
  const cost=skill=>push('discard','弃置',0,skill);
  if(phase===0)push('pass',names[who]+'开始回合');
  if(phase===1)push('pass','判定区为空');
  if(phase===2){
   if(who===0&&op!=='A+')push('take','放弃摸牌，获得神司马懿的',1,'突袭');
   else if(who===5){
    cost('巧变');
    push('take','跳过摸牌，获得张辽的',0,'巧变');
    push('take','获得神司马懿的',1,'巧变');
   }else{push('draw','摸到',1);push('draw','摸到',2);}
  }
  if(phase===3){
   if(who===1&&op==='A-')push('minus','消耗一忍，本回合获得完杀',null,'极略');
   else if(who===2&&op==='R+'){
    cost('离间');
    push('duel','张辽视为对神吕布使用决斗',null,'离间');
    push('hurt','神吕布不打出杀，受到 1 点伤害');
    push('rage','神吕布获得一枚暴怒',null,'狂暴');
   }else if(who===3&&op==='R+'){
    cost('青囊');push('heal','神吕布回复 1 点体力',null,'青囊');
   }else if(who===4&&op==='B-')push('wu','消耗两暴怒，对张辽发动无前',null,'无前');
   else if(who===5){
    cost('巧变');
    const b=S.pick(row,base);
    if(row.to.length>1)push('test',(op==='ZA'?'忍':'暴怒')+(b?'为正，走正数分支':'为零，走零分支'));
    const dest=row.to[b],m=S.move(base.pc,dest);
    push('gear','跳过出牌，'+S.items[m.slot]+'　'+names[m.from-1]+' → '+names[m.to-1],{...m,dest},'巧变');
   }else push('pass','不出牌');
  }
  if(phase===4){
   const count=[op==='A+'?1:0,op==='A+'?1:0,op==='R+'?1:2,op==='R+'?1:2,2,0][who];
   if(!count)push('pass','手牌未超限');
   for(let i=0;i<count;i++)push('discard','弃置',i+1);
   if(who===1&&op==='A+')push('plus','弃牌阶段弃置一张牌，获得一忍',null,'忍戒');
  }
  if(phase===5)push('pass',who===2?'不发动闭月，回合结束':names[who]+'结束回合');
 }
 return events;
}
function perform(t,e,quiet){
 const {kind:k,who:i,arg}=e;
 const hand=t.hands[i];let card,from,to,washed=false;
 switch(k){
  case 'draw':
   if(!t.deck.length){
    requireThat(t.discard.length,'牌堆耗尽');
    t.deck=t.discard;t.discard=[];shuffle(t);t.washes++;washed=true;
   }
   card=t.deck.pop();hand.push(card);from='deck';to=i;break;
  case 'take':{
   const src=t.hands[arg];requireThat(src.length>0,'目标没有手牌');
   card=src.splice(random(t,src.length),1)[0];hand.push(card);from=arg;to=i;break;
  }
  case 'discard':
   requireThat(hand.length>0,'没有可弃的手牌');
   card=hand.shift();t.discard.push(card);from=i;to='discard';break;
  case 'plus': t.a++;break;
  case 'minus': requireThat(t.a>0n,'忍不足');t.a--;break;
  case 'wu': requireThat(t.rage>=2n&&t.rage%2n===0n,'暴怒不足或处于半步');t.rage-=2n;break;
  case 'rage':t.rage++;break;
  case 'duel':card=virtual;from=0;to=4;break;
  case 'hurt':t.hp[4]--;break;
  case 'heal':t.hp[4]++;break;
  case 'gear':
   requireThat(Number(t.pc[arg.slot])===arg.from,'装备位置错误');
   t.pc=arg.dest;card=gear[arg.slot];from=arg.from-1;to=arg.to-1;break;
 }
 t.index++;
 if(quiet)return;
 const msg=(washed?'重洗弃牌堆。':'')+e.msg+
  (['take','draw','discard'].includes(k)?label(card):'');
 t.last={...e,round:t.base.round+1,card,from,to,msg,washed};
 t.log.push(t.last);if(t.log.length>180)t.log.shift();
}
function finish(p,t){
 const s=S.step(p,t.base);
 requireThat(s.pc===t.pc&&s.a===t.a&&s.rage===t.rage,'牌局与目标指令不一致');
 requireThat(t.hands.every((h,i)=>h.length===p.hands[i]&&t.hp[i]===hp0[i]),'手牌或体力未复原');
 t.base=s;t.index=0;
}
function step(p,old,unit='card'){
 if(halted(p,old))return old;
 const t=copy(old);let events=plan(p,t.base);
 for(;;){
  const e=events[t.index];perform(t,e,false);
  if(t.index===events.length){
   finish(p,t);
   if(unit==='card'&&t.last.card===undefined&&!halted(p,t)){
    events=plan(p,t.base);continue;
   }
   break;
  }
  const next=events[t.index];
  if(unit==='event'||unit==='card'&&t.last.card!==undefined||
     unit==='phase'&&(next.who!==e.who||next.phase!==e.phase)||
     unit==='turn'&&next.who!==e.who)break;
 }
 return t;
}
// For an accelerated jump, replay the actual card movements whenever practical.
// The optimized register machine does not depend on card identities.
function seek(p,old,target){
 if(target.round===old.base.round)return old;
 if(target.round-old.base.round>200000){
  const t=initial(p,target,old.seed);t.reshaped=true;return t;
 }
 const t=copy(old),cache=new Map();
 if(target.round-t.base.round>2)t.log=[];
 while(t.base.round<target.round){
  const row=p.rows[t.base.pc],key=t.base.pc+':'+S.pick(row,t.base);
  requireThat(row.op!=='H','不能越过停机点');
  if(!cache.has(key))cache.set(key,plan(p,t.base));
  const events=cache.get(key),quiet=target.round-t.base.round>2;
  while(t.index<events.length)perform(t,events[t.index],quiet);
  finish(p,t);
 }
 requireThat(t.pc===target.pc&&t.a===target.a&&t.rage===target.rage,'快进结果错误');
 return t;
}
function check(t){
 const all=t.hands.flat().concat(t.deck,t.discard,gear);
 requireThat(all.length===virtual&&new Set(all).size===virtual&&all.every(x=>x>=0&&x<virtual),'卡牌不守恒');
 return true;
}
return {names,phases,hp0,initial,plan,step,seek,cards,gear,virtual,check,halted,label};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Tabletop;
