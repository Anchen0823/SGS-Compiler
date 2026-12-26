/* SGS-C · a tiny natural-number language targeting public Sanguosha layouts.
   All source is parsed as data. No eval, external packages or network calls. */
'use strict';
const SGSC = (function(){
const seats = ['标张辽','神司马懿','标貂蝉','标华佗','神吕布','张郃'];
const items = ['青釭剑','仁王盾','绝影','赤兔','木牛流马'];
const primes = [2,3,5,7,11,13,17,19];
const desc = {N:'合流',J:'语句入口', T:'移动装备', H:'停机', ZA:'测试忍',ZB:'测试暴怒','A+':'忍 +1','A-':'忍 −1','R+':'暴怒 +1','B-':'暴怒 −2'};
const rules = { N:'保持标记，合并跳转路径。',
  'A+':'张辽正常摸牌。神司马懿摸到四张，弃一张得一忍。',
  'A-':'神司马懿用极略取得完杀，消耗一忍。',
  'R+':'貂蝉离间，张辽对神吕布决斗。吕布不出杀，受伤得一暴怒，华佗青囊补回。',
  'B-':'神吕布对张辽发动一次无前，消耗两枚暴怒。',
  J:'保持标记，进入本条语句的执行步骤。',
  T:'保持标记，沿装备路径前进一格。',
  ZA:'张郃查看忍标记是否为零。测试不消耗标记。',
  ZB:'张郃查看暴怒标记是否为零。测试不消耗标记。',
  H:'保持布局并读出结果。停机行不再消耗轮数。'
};
const shared = '六人按座次行动，初始满血，神司马懿已觉醒。每轮开始手牌为 4、2、3、3、5、4。除忍加一外，张辽均突袭取神司马懿一张。其余行动按表，所有人放弃无关行动，只弃手牌。张郃末位发动两次巧变，先跳过摸牌，取张辽和神司马懿各一张，再跳过出牌，移动指定装备。停机时停止执行。';
function check(ok,msg){if(!ok)throw new Error(msg);}
function issue(t,msg){
  const err=new Error('第 '+t.line+' 行，第 '+t.col+' 列 · '+msg);
  err.line=t.line; err.col=t.col; throw err;
}
const words=new Set(['let','var','if','else','while','return','break','continue','halt']);
function parse(source){
  check(typeof source==='string'&&source.length<=20000,'源码须在 20,000 个字符以内。');
  const toks=[]; let line=1,col=1;
  const re=/\s+|\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|[\p{L}_][\p{L}\p{N}_]*|\d+|\+\+|--|\+=|-=|\*=|==|!=|<=|>=|[+*\-(){};=<>]|./gu;
  for(const m of source.matchAll(re)){
    const s=m[0];
    if(!/^(?:\s|\/\/|#|\/\*)/.test(s))toks.push({s,line,col,pos:m.index});
    const ls=s.split('\n'); line+=ls.length-1; col=ls.length===1?col+s.length:ls.at(-1).length+1;
  }
  toks.push({s:'',line,col,pos:source.length});
  let k=0,declared=[],seed=[],names=new Map(),loading=true,sid=0;
  const cur=()=>toks[k], at=s=>cur().s===s, eat=s=>at(s)?(k++,true):false;
  function need(s){if(!eat(s))issue(cur(),'这里需要 '+s+'。');}
  function id(){
    const t=cur();
    if(!/^[\p{L}_]/u.test(t.s)||words.has(t.s))issue(t,'请写变量名。');
    k++;return t;
  }
  function num(){
    const t=cur();if(!/^\d+$/.test(t.s))issue(t,'这里需要非负整数。');
    if(t.s.length>60)issue(t,'整数字面量最多 60 位。');
    k++;return BigInt(t.s);
  }
  function ref(t){if(!names.has(t.s))issue(t,'变量 '+t.s+' 尚未声明，请先用 let 声明。');return names.get(t.s);}
  function atom(){return /^\d/.test(cur().s)?{n:num()}:{v:ref(id())};}
  function expr(){
    const a=atom();
    if(['+','-','*'].includes(cur().s)){const op=toks[k++].s;return {a,op,b:atom()};}
    return {a};
  }
  function condition(){
    const par=eat('('),v=ref(id()); let op='!=',n=0n;
    if(['!=','==','>=','<=','>','<'].includes(cur().s)){op=toks[k++].s;n=num();}
    if(n>32n)issue(toks[k-1],'条件比较常量最多为 32。');
    if(par)need(')');
    return {v,op,n:Number(n)};
  }
  function end(){
    if(eat(';')||at('}')||at('')||cur().line>toks[k-1].line)return;
    issue(cur(),'请用分号或换行结束语句。表达式最多含一个二元运算。');
  }
  function block(depth,loops){
    if(depth>30)issue(cur(),'嵌套过深。');
    const out=[];
    if(depth)need('{');
    while(!at('')&&!at('}')){
      if(eat(';'))continue;
      const t=cur(),node={line:t.line,col:t.col,id:++sid};
      if(sid>360)issue(t,'语句过多，请拆小程序。');
      if(at('if')||at('while')){
        loading=false;node.kind=toks[k++].s;node.cond=condition();
        node.text=source.slice(t.pos,toks[k-1].pos+toks[k-1].s.length).trim();
        node.y=block(depth+1,loops+(node.kind==='while'?1:0));node.no=[];
        if(node.kind==='if'&&eat('else'))node.no=block(depth+1,loops);
      }else{
        if(at('break')||at('continue')){
          if(!loops)issue(t,'只能在循环内使用 '+t.s+'。');
          node.kind=toks[k++].s;
        }else if(eat('return')){
          node.kind='return'; node.e=expr();
        }else if(eat('halt'))node.kind='halt';
        else{
          let dec=eat('let')||eat('var');
          const name=id();
          if(!dec&&!depth&&!names.has(name.s)&&at('='))dec=true;
          if(dec){
            if(depth)issue(name,'请在最外层声明变量。');
            if(names.has(name.s))issue(name,'重复声明 '+name.s+'。');
            node.kind='assign';node.e=eat('=')?expr():{a:{n:0n}};
            node.var=declared.length;names.set(name.s,node.var); declared.push(name.s);seed.push(0n);
            if(declared.length>primes.length)issue(t,'最多 8 个变量，含编译器临时变量。');
            if(loading&&!node.e.op&&node.e.a.n!==undefined){
              seed[node.var]=node.e.a.n;end();continue;
            }
          }else{
            node.var=ref(name); node.kind='assign';
            const op=cur().s;
            if(eat('++')||eat('--'))node.e={a:{v:node.var},op:op[0],b:{n:1n}};
            else if(eat('+=')||eat('-=')||eat('*='))node.e={a:{v:node.var},op:op[0],b:atom()};
            else if(eat('='))node.e=expr();
            else issue(cur(),'需要赋值或自增、自减运算。');
          }
        }
        end();node.text=source.slice(t.pos,toks[k-1].pos+toks[k-1].s.length).trim();
        loading=false;
      }
      out.push(node);
    }
    if(depth)need('}');
    return out;
  }
  const body=block(0,0);
  if(!at(''))issue(cur(),'多余的右花括号。');
  if(!sid)issue(cur(),'请输入程序。');
  return {body,declared,seed,line};
}

// Register graph. A node is one increment, saturating decrement, test, or label.
// Compile continuations first so break, continue and backward arcs are explicit.
function lower(ast){
  const nodes=[],n=ast.declared.length;
  let count=n,owner={line:ast.line,text:'程序结束',id:0,col:1};
  function put(op,i,to,out){
    if(nodes.length>=2500)issue(owner,'展开后的程序过大。试试用循环替代大常量。');
    nodes.push({op,i,to,out,owner});return nodes.length-1;
  }
  function tmp(k){count=Math.max(count,n+k+1); if(count>8)issue(owner,'含临时量超过 8 个寄存器。');return n+k;}
  const inc=(i,to)=>put('+',i,[to]), dec=(i,to)=>put('-',i,[to]);
  function rep(i,op,num,to){
    if(num>256n)issue(owner,'执行期常量最多为 256。较大的输入可写在开头的 let 中。');
    for(let j=0;j<Number(num);j++)to=op==='+'?inc(i,to):dec(i,to);
    return to;
  }
  // Consume x, executing the supplied unit operation once per decrement.
  function drain(x,unit,to){
    const head=put('?',x,[to,0]);nodes[head].to[1]=dec(x,unit(head));return head;
  }
  const clear=(x,to)=>drain(x,z=>z,to);
  const move=(x,y,to)=>drain(x,z=>inc(y,z),to);
  // Copy while preserving x. The scratch register starts and ends at zero.
  function walk(x,unit,temp,to){
    return drain(x,z=>inc(temp,unit(z)),move(temp,x,to));
  }
  function addAtom(dst,u,sign,slot,to){
    if(u.n!==undefined)return rep(dst,sign,u.n,to);
    return walk(u.v,z=>sign==='+'?inc(dst,z):dec(dst,z),tmp(slot),to);
  }
  function fresh(dst,e,slot,to){
    const {a,op,b}=e;
    if(!op)return addAtom(dst,a,'+',slot,to);
    if(op==='+'||op==='-')return addAtom(dst,a,'+',slot,addAtom(dst,b,op,slot,to));
    if(a.n!==undefined&&b.n!==undefined)return rep(dst,'+',a.n*b.n,to);
    if(a.n!==undefined||b.n!==undefined){
      const x=a.n===undefined?a:b, c=a.n===undefined?b.n:a.n;
      return walk(x.v,z=>rep(dst,'+',c,z),tmp(slot),to);
    }
    // x*x needs a distinct stable copy for the inner loop.
    if(a.v===b.v){
      const cp=tmp(slot);
      const body=walk(cp,z=>addAtom(dst,b,'+',slot+2,z),tmp(slot+1),clear(cp,to));
      return addAtom(cp,a,'+',slot+1,body);
    }
    return walk(a.v,z=>addAtom(dst,b,'+',slot+1,z),tmp(slot),to);
  }
  function assign(dst,e,to){
    let {a,b,op}=e;
    if(!op&&a.v===dst)return to;
    if(op==='+'&&b.v===dst)[a,b]=[b,a];
    if(a.v===dst&&(op==='+'||op==='-')&&b.v!==dst)return addAtom(dst,b,op,0,to);
    if(op==='-'&&a.v===dst&&b.v===dst)return clear(dst,to);
    if(op==='*'&&b.v===dst)[a,b]=[b,a];
    if(a.v===dst&&op==='*'&&b.n!==undefined){
      const t=tmp(0);
      return drain(dst,z=>rep(t,'+',b.n,z),move(t,dst,to));
    }
    if(a.v===dst||b?.v===dst){
      const t=tmp(0); return fresh(t,e,1,clear(dst,move(t,dst,to)));
    }
    return clear(dst,fresh(dst,e,0,to));
  }
  function compare(c,y,no){
    const {v,op,n}=c;
    const ok=x=>({'==':x===n,'!=':x!==n,'>':x>n,'<':x<n,'>=':x>=n,'<=':x<=n})[op];
    // At level j, exactly j units have been borrowed. Restore them on both exits.
    const yes=[y],neg=[no];
    for(let k=1;k<=n;k++){yes.push(inc(v,yes[k-1]));neg.push(inc(v,neg[k-1]));}
    const exit=(x,j)=>(ok(x)?yes:neg)[j];
    let next=exit(n+1,n);
    for(let j=n;j>=0;j--)next=put('?',v,[exit(j,j),j===n?next:dec(v,next)]);
    return next;
  }
  function seq(body,next,ctx){
    for(let k=body.length-1;k>=0;k--){
      const s=body[k];owner=s;
      if(s.kind==='halt'||s.kind==='return'){
        const e=s.e;
        if(!e||!e.op){next=put('H',0,[],e?.a);continue;}
        const dst=tmp(0);
        next=fresh(dst,e,1,put('H',0,[],{v:dst}));
      }else if(s.kind==='assign')next=assign(s.var,s.e,next);
      else if(s.kind==='break')next=ctx.exit;
      else if(s.kind==='continue')next=ctx.head;
      else if(s.kind==='while'){
        const head=put('J',0,[0]),yes=seq(s.y,head,{head,exit:next});
        owner=s;nodes[head].to=[compare(s.cond,yes,next)];next=head;continue;
      }else{
        const yes=seq(s.y,next,ctx),no=seq(s.no,next,ctx);
        owner=s;next=compare(s.cond,yes,no);
      }
      next=put('J',0,[next]);
    }
    return next;
  }
  const entry=seq(ast.body,put('H',0,[]),null);
  return {nodes,entry,count};
}
// Expand to the only arithmetic that the six seats can realize. A test never
// consumes a token. Reading B is legal only after both R+ rounds finish.
function micro(ir){
  const g=Array(ir.nodes.length);let owner;
  function set(k,op,...to){g[k]={op,to,owner};return k;}
  function emit(op,...to){return set(g.length,op,...to);}
  function times(k,to){while(k--)to=emit('A+',to);return to;}
  function restore(p,end){
    const head=emit('ZB');
    return set(head,'ZB',end,emit('B-',times(p,head)));
  }
  function reachable(graph,entry){
    const seen=new Set([entry]);
    for(const v of seen)for(const w of graph[v].to)seen.add(w);
    return [...seen];
  }
  const order=reachable(ir.nodes,ir.entry);
  for(const k of order){
    const node=ir.nodes[k],{op,i,to}=node;owner=node.owner;
    if(op==='J'||op==='H'){
      set(k,op,...to);
      if(node.out)g[k].out=node.out.v!==undefined?{v:node.out.v}:{n:String(node.out.n)};
    }else if(ir.count<=2){
      const z=i?'ZB':'ZA';
      if(op==='?')set(k,z,...to);
      if(op==='+')i?set(k,'R+',emit('R+',to[0])):set(k,'A+',to[0]);
      if(op==='-')set(k,z,to[0],emit(i?'B-':'A-',to[0]));
    }else{
      const p=primes[i];
      const carry=emit('R+',emit('R+',k));
      if(op==='+'){
        set(k,'ZA',restore(p,to[0]),emit('A-',carry));
      }else{
        // At a test with residue j the original N equals A + p*B + j.
        // If j!=0, the exponent was zero; saturated subtraction restores N.
        const exact=op==='?'?restore(p,to[1]):restore(1,to[0]);
        const other=restore(p,to[0]),rem=[other];
        for(let j=1;j<p;j++)rem.push(emit('A+',rem[j-1]));
        let next=carry;
        for(let j=p-1;j>=0;j--){
          const d=emit('A-',next);
          next=j===0?set(k,'ZA',exact,d):emit('ZA',rem[j],d);
        }
      }
    }
    if(g.length-ir.nodes.length>5000)issue(owner,'素数展开后程序过大，请减少变量或简化表达式。');
  }
  // A bounded incoming degree prevents a shared exit exhausting its 25 neighbors.
  const byTarget=new Map();
  for(const k of reachable(g,ir.entry))g[k].to.forEach((v,j)=>{
    if(!byTarget.has(v))byTarget.set(v,[]);
    byTarget.get(v).push([k,j]);
  });
  for(let [target,links] of byTarget){
    owner=g[target].owner;
    while(links.length>8){
      const group=[];
      for(let i=0;i<links.length;i+=8){
        const hub=emit('N',target);
        for(const [k,j] of links.slice(i,i+8))g[k].to[j]=hub;
        group.push([hub,0]);
      }
      links=group;
    }
  }
  const seq=reachable(g,ir.entry),idx=new Map(seq.map((v,i)=>[v,i]));
  check(seq.length<=3000,'控制节点超过 3,000 个，请减少常量展开或临时变量。');
  return seq.map(v=>({...g[v],to:g[v].to.map(w=>idx.get(w))}));
}
const P=[1296,216,36,6,1],CAP=7776;
const layoutID=x=>P.map(p=>Math.floor(x/p)%6+1).join('');
const start=0*1296+1*216+2*36+3*6+4;
function near(v,f){
  for(const p of P){
    const digit=Math.floor(v/p)%6;
    for(let a=1;a<6;a++)if(f(v+((digit+a)%6-digit)*p))return true;
  }
  return false;
}
function move(a,b){
  let k=-1;
  for(let j=0;j<5;j++)if(a[j]!==b[j]){check(k<0,'一次移动改变了多件装备。');k=j;}
  check(k>=0,'装备没有移动。');
  return {slot:k,from:Number(a[k]),to:Number(b[k]),text:items[k]+' '+a[k]+' → '+b[k]};
}
function route(g){
  const edges=[];const indeg=new Uint16Array(g.length);
  g.forEach((n,v)=>n.to.forEach((w,j)=>{edges.push([v,j,w]);indeg[w]++;}));
  edges.sort((a,b)=>indeg[b[2]]-indeg[a[2]]);
  let work=0;
  for(let attempt=0;attempt<10;attempt++){
    const used=new Uint8Array(CAP),where=[start];used[start]=1;
    let seed=2371+attempt;
    const rand=m=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%m;};
    // Make instructions near a predecessor so that straight line code needs few moves.
    g.forEach((n,v)=>{for(const w of n.to)if(where[w]===undefined){
      const opts=[];
      near(where[v],k=>{if(!used[k])opts.push(k);});
      let c=opts[rand(opts.length)];
      if(c===undefined){c=rand(CAP);while(used[c])c=(c+1)%CAP;}
      used[c]=1;where[w]=c;
    }});
    const rows={}, names=where.map(layoutID);
    function row(op,to,owner,out){
      return {op,to,line:owner.line,source:owner.text,statement:owner.id,...(out?{out}:{})};
    }
    g.forEach((n,v)=>{rows[names[v]]=row(n.op,[],n.owner,n.out);});
    let ok=true, longest=0;
    const prev=new Int16Array(CAP),q=new Int16Array(CAP);
    for(const [v,j,w] of edges){
      const a=where[v],b=where[w];let path=[];
      if(a===b){
        near(a,k=>{if(!used[k]){path=[k];return true;}});
        if(!path.length){ok=false;break;}
      }else{
        prev.fill(-1);prev[a]=a;q[0]=a;
        let l=0,r=1;
        while(l<r&&prev[b]===-1){
          const x=q[l++];
          check(++work<8500000,'装备布局搜索达到计算限额，请用更短的程序。');
          near(x,y=>{
            if(y===b){prev[b]=x;return true;}
            if(!used[y]&&prev[y]===-1){prev[y]=x;q[r++]=y;}
            return false;
          });
        }
        if(prev[b]===-1){ok=false;break;}
        for(let x=prev[b];x!==a;x=prev[x])path.unshift(x);
      }
      longest=Math.max(longest,path.length+1);
      let target=names[w];
      for(let m=path.length-1;m>=0;m--){
        const x=path[m],pc=layoutID(x);used[x]=1;
        rows[pc]=row('T',[target],g[v].owner);
        target=pc;
      }
      rows[names[v]].to[j]=target;
    }
    if(!ok)continue;
    // Independent contraction of all inserted paths.
    const seen=new Set(names);
    for(const [v,j,w] of edges){
      let x=names[v],t=rows[x].to[j];move(x,t);
      while(rows[t].op==='T'){
        check(!seen.has(t),'中间布局重复。');seen.add(t);
        x=t;t=rows[t].to[0];move(x,t);
      }
      check(t===names[w],'装备路径终点错误。');
    }
    check(seen.size===Object.keys(rows).length,'检测到未使用的布局。');
    return {rows,stats:{controls:g.length,edges:edges.length,layouts:seen.size,longest}};
  }
  throw Error('当前程序未能放进 7,776 种布局，请减少展开的指令。');
}
function compile(source){
  source=source.replace(/\r\n?/g,'\n');
  const ast=parse(source), ir=lower(ast), g=micro(ir), packed=ir.count>2;
  const init=ast.seed;
  let a=init[0]||0n,r=2n*(init[1]||0n);
  if(packed){
    check(init.every(x=>x<=4096n),'多寄存器初值指数上限为 4096。请减小初值或用两个寄存器。');
    a=init.reduce((z,n,i)=>z*BigInt(primes[i])**n,1n);r=0n;
  }
  const link=route(g);
  const program={format:'sgs-c/1',mode:packed?'prime':'direct',source,
    names:ast.declared,registers:ir.count,primes:packed?primes.slice(0,ir.count):[],
    seats,items,hands:[4,2,3,3,5,4],initial:{pc:'12345',a:String(a),rage:String(r)},
    ...link,operations:desc,rule:shared,actions:rules};
  return program;
}
function initial(p){return {pc:p.initial.pc,a:BigInt(p.initial.a),rage:BigInt(p.initial.rage),round:0};}
function pick(row,s){return row.op==='ZA'?Number(s.a!==0n):row.op==='ZB'?Number(s.rage!==0n):0;}
function step(p,s){
  const row=p.rows[s.pc],op=row.op;
  if(op==='H')return s;
  let {a,rage}=s;
  if(op==='A+')a++;if(op==='A-')a--;
  if(op==='R+')rage++;if(op==='B-')rage-=2n;
  check(a>=0n&&rage>=0n,'标记不足。');
  if(op==='ZB'||op==='B-')check(rage%2n===0n,'不能在半步时读取暴怒。');
  return {pc:row.to[pick(row,s)],a,rage,round:s.round+1};
}
function decode(p,s){
  const row=p.rows[s.pc];
  if(!['J','H'].includes(row.op))return null;
  check(s.rage%2n===0n,'语句边界暴怒应为偶数。');
  if(p.mode==='direct')return [s.a,s.rage/2n].slice(0,p.registers);
  check(s.a>0n&&!s.rage,'指数编码边界不合法。');
  let n=s.a;
  const values=p.primes.map(x=>{let k=0n,b=BigInt(x);while(n%b===0n){n/=b;k++;}return k;});
  check(n===1n,'发现未知质因子。');return values;
}
function result(p,s){
  const row=p.rows[s.pc];
  if(row.op!=='H'||!row.out)return null;
  return row.out.n!==undefined?BigInt(row.out.n):decode(p,s)[row.out.v];
}
// Exact repetition of a path: if the drift in a counter is nonzero, all its
// sampled values must stay strictly positive. Thus every zero test is unchanged.
// This is optional. step() is always the single-round reference implementation.
function run(p,from=initial(p),budget=1000000,opt={}){
  check(Number.isSafeInteger(budget)&&budget>=0&&Number.isSafeInteger(from.round+budget),'轮数须是安全范围内的非负整数。');
  let s=from,skipped=0,work=0;
  const end=from.round+budget, seen=new Map(),path=[];
  while(s.round<end&&p.rows[s.pc].op!=='H'){
    if(work>=(opt.work||Infinity))break;
    if(opt.fast!==false){
      const j=seen.get(s.pc);
      if(j!==undefined){
        const base=path[j],da=s.a-base.a,dr=s.rage-base.rage,len=s.round-base.round;
        let n=BigInt(end-s.round)/BigInt(len);
        if(dr%2n)n=0n;
        // Include the end of the translated segment in the bound.
        for(let i=j;i<=path.length&&n>0n;i++){
          const x=i===path.length?s:path[i];
          if(da!==0n&&x.a===0n||dr!==0n&&x.rage===0n){n=0n;break;}
          if(da<0n){const t=(x.a-1n)/(-da);if(t<n)n=t;}
          if(dr<0n){const t=(x.rage-1n)/(-dr);if(t<n)n=t;}
        }
        if(n>0n){
          const jump=Number(n)*len;
          s={pc:s.pc,a:s.a+da*n,rage:s.rage+dr*n,round:s.round+jump};
          skipped+=jump;seen.clear();path.length=0;
          if(s.round>=end)break;
        }
      }
      if(path.length>1536){seen.clear();path.length=0;}
      seen.set(s.pc,path.length);path.push(s);
    }
    s=step(p,s);work++;
    if(opt.statement&&['J','H'].includes(p.rows[s.pc].op))break;
  }
  return {state:s,halted:p.rows[s.pc].op==='H',skipped,work};
}
const quote=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
const csvLine=r=>r.map(quote).join(',')+'\r\n';
function csv(p){
  const out=[['装备布局','动作','固定或零时去向','装备移动','正数时去向','装备移动','源码行','源码','说明','读出']];
  const order=new Set([p.initial.pc]);
  for(const pc of order){
    const row=p.rows[pc];row.to.forEach(t=>order.add(t));
    const [a,b]=row.to,show=v=>v?move(pc,v).text:'';
    const outval=row.out?.n??(row.out?p.names[row.out.v]||'R'+row.out.v:'');
    out.push([pc,desc[row.op],a,show(a),b,show(b),row.line,row.source,rules[row.op],outval]);
  }
  return '\uFEFF'+out.map(csvLine).join('');
}
// Replay from the compiled input. Never advance or otherwise change the debugger.
function trace(p,limit=10000,maxChars=4000000){
  const lines=['\uFEFF'+csvLine(['轮次','源码行','源码','轮前布局','轮前忍','轮前暴怒','动作','本轮说明','装备移动','轮后布局','轮后忍','轮后暴怒','返回值'])];
  let s=initial(p),size=0;
  for(;;){
    const r=p.rows[s.pc],halt=r.op==='H';
    if(!halt&&(s.round>=limit||size>=maxChars))return {text:lines.join(''),rounds:s.round,halted:false};
    const t=step(p,s);
    const line=csvLine([halt?'停机':s.round+1,r.line,r.source,s.pc,s.a,s.rage,desc[r.op],
      rules[r.op],halt?'':move(s.pc,t.pc).text,t.pc,t.a,t.rage,halt?result(p,t):'']);
    lines.push(line);size+=line.length;
    if(halt)return {text:lines.join(''),rounds:s.round,halted:true};
    s=t;
  }
}
return {compile,parse,lower,step,run,decode,initial,result,move,pick,csv,trace,desc,rules,items,seats,shared};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=SGSC;
