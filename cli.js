#!/usr/bin/env node
'use strict';
const S=require('./compiler.js'),fs=require('node:fs');
const args=process.argv.slice(2);
if(!args.length||args.includes('--help')){
  console.log('node cli.js SOURCE.sgs [--json policy.json] [--csv policy.csv] [--run] [--limit 1000000] [--trace 12] [--slow]\nnode cli.js policy.json --run');
  process.exit(0);
}
try{
  const file=args.shift(),opt={};
  while(args.length){
    const flag=args.shift();
    if(['--run','--slow'].includes(flag))opt[flag]=true;
    else if(['--json','--csv','--limit','--trace'].includes(flag)&&args.length)opt[flag]=args.shift();
    else throw Error('未知参数或缺少参数值 '+flag);
  }
  const text=fs.readFileSync(file,'utf8');
  const p=file.endsWith('.json')?JSON.parse(text):S.compile(text);
  if(p.format!=='sgs-c/1')throw Error('未知文件格式。');
  const s=S.initial(p);
  console.log('入口 '+s.pc+'  忍 '+s.a+'  暴怒 '+s.rage+'  '+(p.mode==='prime'?'素数指数编码':'直接编码'));
  console.log('控制节点 '+p.stats.controls+'  跳转 '+p.stats.edges+'  布局 '+p.stats.layouts+'/7776');
  if(opt['--json'])fs.writeFileSync(opt['--json'],JSON.stringify(p,null,2)+'\n');
  if(opt['--csv'])fs.writeFileSync(opt['--csv'],S.csv(p));
  const n=Number(opt['--trace']||0);
  if(!Number.isSafeInteger(n)||n<0)throw Error('无效的 --trace。');
  let t=s;
  for(let j=0;j<n;j++){
    const row=p.rows[t.pc],next=S.step(p,t);
    console.log([t.round,t.pc,'忍 '+t.a,'暴怒 '+t.rage,'L'+row.line,S.desc[row.op],row.op==='H'?'':S.move(t.pc,next.pc).text+' → '+next.pc].join('\t'));
    if(row.op==='H')break;t=next;
  }
  if(opt['--run']){
    const r=S.run(p,s,Number(opt['--limit']??1000000),{fast:!opt['--slow']});
    console.log((r.halted?'停机':'达到轮数限额')+' · '+r.state.round+' 轮 · '+r.state.pc+'  忍 '+r.state.a+'  暴怒 '+r.state.rage);
    const v=S.decode(p,r.state);
    if(v)console.log(p.names.map((x,j)=>x+'='+v[j]).join('  '));
    const out=S.result(p,r.state);
    if(out!==null)console.log('return '+out);
    if(!r.halted)process.exitCode=2;
  }
}catch(e){console.error(e.message);process.exitCode=1;}
