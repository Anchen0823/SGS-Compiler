'use strict';
const assert=require('node:assert/strict'),T=require('./tabletop'),S=require('./compiler');
assert.equal(T.virtual,161);
assert.deepEqual(T.gear.map(id=>T.cards[id].name),S.items);
const seen=new Set(),input=['sum','times','parity','packed'];
let events=0,transfers=0,rounds=0;
for(const name of input){
 const p=require('./examples/compiled/'+name+'.json');
 const initial=T.initial(p);
 let t=initial;
 const expected=S.run(p).state;
 const n=Math.min(expected.round,300);
 for(let i=0;i<n;i++){
  const before=t,ref=S.step(p,t.base),op=p.rows[t.pc].op;
  seen.add(op);
  const phases=new Set();
  do{
   t=T.step(p,t,'event');T.check(t);events++;
   const {who,kind,phase,card}=t.last;
   if(card!==undefined)transfers++;
   phases.add(who*6+phase);
   if(kind==='duel')assert.equal(card,T.virtual);
   if(kind==='hurt')assert.equal(t.hp[4],4);
   if(kind==='heal')assert.equal(t.hp[4],5);
   if(kind==='gear')assert.equal(t.pc,ref.pc);
  }while(t.index);
  assert.equal(phases.size,36);
  assert.deepEqual(t.base,ref);
  assert.deepEqual(t.hands.map(h=>h.length),p.hands);
  assert.deepEqual(t.hp,T.hp0);
  if(i<8){
   for(const [unit,count] of [['phase',36],['turn',6],['round',1]]){
    let other=before;
    for(let j=0;j<count;j++)other=T.step(p,other,unit);
    assert.deepEqual(other,t);
   }
   const mid=T.step(p,before,'card');
   assert.deepEqual(T.seek(p,mid,ref),t);
  }
  rounds++;
 }
 const fast=T.seek(p,initial,t.base);
 for(const key of ['deck','discard','seed','hands','hp','pc','a','rage','washes'])assert.deepEqual(fast[key],t[key]);
 const end=T.seek(p,initial,expected);
 assert.equal(T.check(end),true);assert.equal(T.halted(p,end),true);assert.equal(end.reshaped,false);
 assert.deepEqual(T.initial(p),initial);
 if(name==='sum'){
  let a=initial;
  const first=T.step(p,a,'card');
  assert.equal(first.last.skill,'突袭');assert.equal(first.last.card,first.hands[0][4]);
  assert.deepEqual(first.hands.map(h=>h.length),[5,1,3,3,5,4]);
  while(!T.halted(p,a)){
   const b=T.step(p,a,'card');
   assert(b.last.card!==undefined||T.halted(p,b));
   T.check(b);a=b;
  }
  assert.deepEqual(a,t);
 }
}
for(const op of ['ZA','A+','A-','R+','B-','ZB','J','T'])assert(seen.has(op));
const p=S.compile('let x=1;while(x){}');
const beyond=T.seek(p,T.initial(p),S.run(p,undefined,1e12).state);
assert.equal(beyond.reshaped,true);T.check(T.step(p,beyond,'round'));
console.log({events,transfers,rounds,opcodes:[...seen]});
