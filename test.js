'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const S=require('./compiler.js');
let cases=0,cross=0,edges=0,cycles=0;
function graph(p){
  const seen=new Set(['12345']);
  for(const pc of seen){
    assert.match(pc,/^[1-6]{5}$/);
    const row=p.rows[pc];assert.ok(S.desc[row.op]&&S.rules[row.op]);
    assert.equal(row.to.length,row.op==='H'?0:row.op.startsWith('Z')?2:1);
    for(const to of row.to){
      assert.equal([...pc].filter((a,i)=>a!==to[i]).length,1);
      assert.ok(p.rows[to]);seen.add(to);edges++;
    }
  }
  assert.equal(seen.size,p.stats.layouts);
}
// Evaluate the source AST independently of register allocation, layouts and markers.
function reference(ast){
  const vals=ast.seed.slice();let budget=10000;
  const x=a=>a.v===undefined?a.n:vals[a.v];
  function expr(e){
    const a=x(e.a),b=e.b&&x(e.b);
    switch(e.op){case '+':return a+b;case '-':return a<b?0n:a-b;case '*':return a*b;default:return a;}
  }
  function test(c){
    const a=vals[c.v],b=BigInt(c.n);
    switch(c.op){case '>':return a>b;case '<':return a<b;case '==':return a===b;case '!=':return a!==b;case '>=':return a>=b;case '<=':return a<=b;}
  }
  function block(nodes){
    for(const u of nodes){
      if(--budget<0)throw Error('source exhausted');
      switch(u.kind){
        case 'assign':vals[u.var]=expr(u.e);break;
        case 'if':{const r=block(test(u.cond)?u.y:u.no);if(r)return r;break;}
        case 'while':while(test(u.cond)){
          if(--budget<0)throw Error('source exhausted');
          const r=block(u.y);if(r?.kind==='break')break;if(r&&r.kind!=='continue')return r;
        }break;
        case 'return':return {kind:'return',out:expr(u.e)};
        default:return {kind:u.kind};
      }
    }
  }
  return {out:block(ast.body)?.out??null,vals};
}
function one(src,expected,rounds){
  const p=JSON.parse(JSON.stringify(S.compile(src)));
  graph(p);const ref=reference(S.parse(src));
  const r=S.run(p,S.initial(p),8000000000000000,{work:200000});
  assert.ok(r.halted,src+' failed to halt within budget at '+JSON.stringify({pc:r.state.pc,round:r.state.round}));
  const out=S.result(p,r.state);
  assert.equal(out,ref.out,src);
  if(expected!==undefined)assert.equal(out,expected===null?null:BigInt(expected),src);
  if(rounds!==undefined)assert.equal(r.state.round,rounds);
  const vals=S.decode(p,r.state);
  assert.deepEqual(vals.slice(0,p.names.length),ref.vals,src);
  for(let i=p.names.length;i<vals.length;i++)if(i!==p.rows[r.state.pc].out?.v)assert.equal(vals[i],0n,src);
  const budget=Math.min(r.state.round+5,200000);
  const fast=S.run(p,undefined,budget),slow=S.run(p,undefined,budget,{fast:false});
  assert.deepEqual(fast.state,slow.state,src);cross+=slow.state.round;
  if(r.skipped)cycles++;
  cases++;
}
for(const [k,v,rounds] of [['sum',7,46],['times',18,92],['parity',1,99],['packed',3,160630]]){
  one(fs.readFileSync(__dirname+'/examples/'+k+'.sgs','utf8'),v,rounds);
}
one('let x=0; x--; return x;',0);
one('let n=4;let t=0; while(n){n--;if(n == 2){continue;} if(n == 0){break;}t+=2;}return t;',4);
one('let 甲=3; let 乙=1; while (甲){甲--;乙++;} return 乙;',4);
one('let x=0; let y=0; x++; x-=6; y++; y-=2; return y;',0);
one('let x = 3; let y = 0; while(x){while(x>=2){x-=2;y++;}break;} return y;',1);
one('let a=2;let b=1; a+=b; return a;',3);
one('let a=2;let b=1; a-=b; return a;',1);
one('a=2; b=3; a*=b; return a;',6);
one('let a=2; a=a*a; return a;',4);
one('let a=2; let b=1; b=a-b; return b;',1);
one('a=3; b=1; a=a+a; return a;',6);
one('a=3; b=1; a=a-a; return a;',0);
one('a=4; b=3; return a+b;',7);
one('a=4; b=1; return b-a;',0);
one('let a=2; let b=2; let c=a*b; return c;',4);
one('let a=1;let b=2;let c=0;c--;a--;b--;if(a){c=2;}else{c++;}return c;',1);
one('let a=1;let b=2;let c=0;while(b){b--;c++;}return b;',0);
one('let a=0;let b=0;let c=0;let d=0;let e=0;let f=0;let g=0;let h=0;h++;h--;return h;',0);
one('let z=0; halt; z++;',null);
one('return 1200000000000000000000001;',1200000000000000000000001n);
{const p=S.compile('let x = 100000000000;while(x){x--;}return x;');const f=S.run(p,undefined,1e12);assert.equal(S.result(p,f.state),0n);assert.ok(f.skipped>1e11);}
one('/*note*/\n let x=3\n // check\n x *= 2\n x--;\n return x',5);
one('let a=0;\n# noop\n',null);
for(let a=0;a<8;a++)for(let b=0;b<6;b++)for(const op of ['==','!=','>','<','>=','<=']){
  one('let a='+a+';let y=0;if(a '+op+' '+b+'){y+=2;}else{y++;}return y;');
}
for(let n=0;n<25;n++)one('let a='+n+';let b=0;while(a>0){a--;b+=3;}return b;',n*3);
for(const src of ['let a=1;while(a){}','let x=2;while(x){x++;}','let a=0;let b=2;while(b){a++;b++;}', 'let x=1;let y=2;let z=1;while(x){y++;}']){
  const p=S.compile(src);
  for(const budget of [0,1,7,158,849,4601,40879,110010]){
    const f=S.run(p,undefined,budget),r=S.run(p,undefined,budget,{fast:false});
    assert.equal(f.halted,false);assert.deepEqual(f.state,r.state);cross+=budget;
  }
}
for(const src of ['','//x','let x = 1\nwhile(x){','let x=2; let x=1;', 'if (u > 0) {}','let a=2; a=*4;','let x=-1;','let y=1;if (y>33){}','break;','continue;','let a=1; while(a){let x=2;}','return 1 / 2;', 'let x=60;x+=270;','return alert();','let x=1; y++;']){
  assert.throws(()=>S.compile(src),/第 \d+ 行/);
}
console.log({cases,edges,cycles,cross,nonhaltingBudgetTests:32,errors:15});
