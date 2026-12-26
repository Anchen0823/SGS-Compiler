'use strict';
(()=>{
const S=SGSC,$=id=>document.getElementById(id),el=(tag,cl,content)=>{
  const x=document.createElement(tag);if(cl)x.className=cl;if(content!==undefined)x.textContent=content;return x;
};
const examples=/*EXAMPLES*/[];
const fmt=x=>x.toLocaleString('en-US');
let program=null,state=null,history=[],busy=false,dirty=true,lastLine=-1,lastErr=-1,epoch=0,anchors=new Map(),filename='program';
const src=$('src');
/*ROOM*/
$('common').textContent=S.shared;
for(let i=0;i<examples.length;i++){
  const o=el('option','',examples[i].title);o.value=i;$('examples').append(o);
}
function sync(){
  $('gutter').scrollTop=src.scrollTop;
  $('syntax').scrollTop=src.scrollTop;$('syntax').scrollLeft=src.scrollLeft;
}
function mark(line=0,err=0,force=false){
  if(!force&&lastLine===line&&lastErr===err)return;
  lastLine=line;lastErr=err;
  const gs=document.createDocumentFragment(),ss=document.createDocumentFragment();
  const lines=src.value.split('\n');
  for(let j=0;j<lines.length;j++){
    const cl=err===j+1?'err':line===j+1?'selected':'';
    gs.append(el('div',cl,j+1));
    const row=el('div',cl);
    for(const tok of lines[j].split(/(\/\/.*|#.*|\b(?:while|if|else|return|let|var|continue|break|halt)\b|\b\d+\b)/g)){
      if(!tok)continue;
      const cls=/^(\/\/|#)/.test(tok)?'comment':/^\d+$/.test(tok)?'literal':/^(while|if|else|return|let|var|continue|break|halt)$/.test(tok)?'keyword':'';
      row.append(el('span',cls,tok));
    }
    ss.append(row);
  }
  $('gutter').replaceChildren(gs);$('syntax').replaceChildren(ss);
  if(line||err){
    const height=parseFloat(getComputedStyle(src).lineHeight);
    const y=(Math.min(lines.length,line||err)-1)*height;
    if(y<src.scrollTop||y+height+32>src.scrollTop+src.clientHeight)src.scrollTop=Math.max(0,y-src.clientHeight/3);
  }
  sync();
}
function status(text,cl=''){$('status').textContent=text;$('status').className='badge '+cl;}
function halted(){return program&&program.rows[state.pc].op==='H';}
function controls(){
  for(const k of ['vm','tableBox'])$(k).classList.toggle('stale',dirty);
  for(const k of ['back','step','stmt','reset','csv','json','trace','locate','search'])$(k).disabled=dirty||busy;
  $('back').disabled=dirty||busy||!history.length;
  for(const k of ['step','stmt'])$(k).disabled=dirty||busy||halted();
  $('run').disabled=dirty||halted();
  $('run').textContent=busy?'暂停':'运行到停机';
  $('compile').disabled=busy;$('toGame').disabled=busy;
  $('toGame').textContent=dirty?'编译并入局':'返回牌桌';
  if(match)refreshActions();
}
function stop(){busy=false;epoch++;pausePlay();clearFlight();}
function invalidate(){
  stop();dirty=true;$('error').hidden=true;status('待编译','warn');$('hint').textContent='修改后请重新编译';
  $('mode').textContent='';$('boundary').textContent='';$('vars').replaceChildren(el('span','muted','编译后显示初始标记与变量。'));
  $('live').textContent='当前显示上一次成功编译的局面。';mark(0,0,true);controls();
}
function describeBranch(row,j,pc){
  const to=row.to[j],td=el('td');if(!to){td.textContent='—';return td;}
  td.append(el('span','mono',to),el('small','',S.move(pc,to).text));return td;
}
function table(){
  if(!program)return;
  const filter=$('search').value.trim().toLowerCase();
  const frag=document.createDocumentFragment();anchors=new Map();
  const order=new Set([program.initial.pc]);
  for(const pc of order)program.rows[pc].to.forEach(t=>order.add(t));
  for(const pc of order){
    const row=program.rows[pc],label=S.desc[row.op];
    if(filter&&!(/^l\d+$/.test(filter)?'l'+row.line===filter:(pc+' '+label+' '+row.source).toLowerCase().includes(filter)))continue;
    const tr=el('tr');anchors.set(pc,tr);
    const statement=el('td');statement.append(el('small','','L'+row.line),el('code','',row.source));
    tr.append(el('td','mono',pc),statement,el('td','',label),describeBranch(row,0,pc),describeBranch(row,1,pc));frag.append(tr);
  }
  if(!anchors.size){const tr=el('tr'),td=el('td','muted','没有匹配的布局。');td.colSpan=5;tr.append(td);frag.append(tr);}
  $('rows').replaceChildren(frag);$('scroll').scrollTop=0;
  focusRow(false);
}
let lastRow=null;
function focusRow(scroll){
  if(lastRow){
    lastRow.classList.remove('now');
    for(const x of lastRow.children)x.classList.remove('chosen');
  }
  const tr=anchors.get(state.pc);lastRow=tr;
  if(!tr)return;
  tr.classList.add('now');
  const row=program.rows[state.pc];
  if(row.to.length>1)tr.children[3+S.pick(row,state)].classList.add('chosen');
  if(scroll){
    const area=$('scroll'),y=tr.getBoundingClientRect().top-area.getBoundingClientRect().top;
    if(y<38||y+tr.offsetHeight>area.clientHeight)area.scrollTop+=y-60;
  }
}
function board(to){
  const pc=state.pc, frag=document.createDocumentFragment();
  S.items.forEach((item,i)=>{
    const a=pc[i],b=to?to[i]:a;
    const tr=el('tr',a===b?'':'active');tr.append(el('td','',item));
    for(let j=1;j<=6;j++){
      const cls=a==j?(a===b?'on':'from'):b==j?'to':'';
      const td=el('td'),dot=el('span','chip '+cls);
      td.setAttribute('aria-label',S.seats[j-1]+({on:'持有',from:'移出',to:'移入'}[cls]||'空'));
      td.append(dot);tr.append(td);
    }
    frag.append(tr);
  });
  $('board').replaceChildren(frag);
}
function draw(message=''){
  const pc=state.pc,row=program.rows[pc],op=row.op,h=op==='H',j=S.pick(row,state),to=row.to[j];
  $('pc').textContent=pc;$('a').textContent=state.a.toString();$('r').textContent=state.rage.toString();
  $('ticks').textContent=fmt(state.round)+' 轮';
  const out=S.result(program,state),values=S.decode(program,state);
  $('boundary').textContent=values?(h?'最终值':'语句入口值'):'语句执行中 · 以实际标记为准';
  $('vars').replaceChildren();
  if(out!==null)$('vars').append(el('span','pill','return '+out));
  if(values)program.names.forEach((name,i)=>{
    const v=el('span','variable',name+' = ');v.append(el('strong','',String(values[i])));$('vars').append(v);
  });
  if(!values||!program.names.length&&out===null)$('vars').append(el('span','muted',values?'无声明变量':'下一语句入口会重新解码。'));
  board(to);mark(row.line);focusRow(true);
  $('act').className=h?'act done':'act';
  $('op').textContent=h?(out===null?'已停机':'返回 '+out):'下一轮 · '+S.desc[op];
  $('activeLine').textContent='L'+row.line+'  '+row.source;
  $('detail').textContent=S.rules[op];
  if(h)$('jump').textContent='终止布局 '+pc+'，共执行 '+fmt(state.round)+' 轮。';
  else{
    const m=S.move(pc,to);
    $('jump').textContent=(row.to.length>1?(j?'正数分支 · ':'零分支 · '):'')+'张郃搬'+S.items[m.slot]+'，'+S.seats[m.from-1]+' → '+S.seats[m.to-1]+'，进入 '+to;
  }
  $('live').textContent=message;
  status(h?'已停机':busy?'运行中':state.round?'已暂停':'已编译');controls();renderRoom(message);
}
function compile(){
  stop();
  try{
    const p=S.compile(src.value);program=p;state=S.initial(p);dirty=false;history=[];match=T.initial(p);fastHint='';
    const demo=examples.findIndex(x=>x.source===src.value);
    demoName=examples[demo]?.name||'custom';
    $('demos').value=demo<0?'custom':String(demo);
    $('error').hidden=true;
    $('mode').textContent=p.mode==='direct'?'直接编码':'素数指数编码';
    const st=p.stats;
    $('stats').replaceChildren();
    for(const t of [st.controls+' 个控制节点',st.edges+' 条跳转',st.layouts+' / 7,776 个布局','最长 '+st.longest+' 次搬动'])$('stats').append(el('b','',t));
    const map=p.names.map((x,i)=>x+' ↔ '+(p.mode==='direct'?['忍','暴怒 ÷ 2'][i]:p.primes[i]+' 的指数')).join('，');
    $('entry').textContent='初始布局 '+state.pc+' · 忍 '+state.a+' · 暴怒 '+state.rage+(map?'　'+map:'');
    $('hint').textContent='路径检查通过 · 每轮移动一件装备';
    $('search').value='';$('traceInfo').textContent='';table();draw();
  }catch(e){
    invalidate();$('error').textContent=e.message;$('error').hidden=false;status('编译失败','bad');
    if(e.line)mark(0,e.line,true);
  }
}
function saveState(){history.push({state,match});if(history.length>100)history.shift();}
function advance(statement){
  clearFlight();fastHint="";
  if(busy){stop();draw('已暂停，可从当前局面继续。');return;}
  if(dirty||halted())return;
  const token=++epoch;saveState();busy=true;controls();status('运行中');
  const budget=Math.min(1000000000000,Number.MAX_SAFE_INTEGER-state.round),first=state.round;
  let skipped=0;
  function chunk(){
    if(epoch!==token)return;
    try{
      const res=S.run(program,state,budget-(state.round-first),{statement,work:10000});
      match=T.seek(program,match,res.state);state=res.state;skipped+=res.skipped;
      if(match.reshaped)fastHint='长距离快进后已重配手牌，布局和标记保持精确。';
      const hit=state.round-first>=budget;
      if(res.halted||hit||statement&&program.rows[state.pc].op==='J'){
        stop();draw(hit&&!res.halted?'达到本次轮数上限，尚未停机。':skipped?'已合并等价循环，共跳过 '+fmt(skipped)+' 轮。':'');return;
      }
      draw('运行中，可以随时暂停。');setTimeout(chunk,12);
    }catch(e){stop();draw(e.message);}
  }
  setTimeout(chunk,0);
}
function download(name,body,type){
  const a=el('a');a.href=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}));a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function load(value,name){stop();filename=name;src.value=value;src.scrollTop=0;src.scrollLeft=0;mark(0,0,true);compile();}
function sample(){const e=examples[Number($('examples').value)];if(e)load(e.source,e.name);}
$('examples').onchange=sample;
src.oninput=invalidate;src.onscroll=sync;
src.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();compile();}
  if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();src.setRangeText('    ',src.selectionStart,src.selectionEnd,'end');invalidate();}
};
$('compile').onclick=compile;
$('step').onclick=()=>{saveState();match=T.step(program,match,'round');state=match.base;draw();};
$('stmt').onclick=()=>advance(true);
$('run').onclick=()=>advance(false);
$('reset').onclick=()=>{stop();history=[];state=S.initial(program);match=T.initial(program);fastHint='';draw();};
$('back').onclick=()=>{if(history.length){clearFlight();({state,match}=history.pop());fastHint='';draw();}};
$('help').onclick=()=>{$('manual').open=true;$('manual').scrollIntoView({block:'start',behavior:'smooth'});};
$('locate').onclick=()=>{$('search').value='';table();focusRow(true);};
$('search').oninput=table;
$('save').onclick=()=>download(filename+'.sgs',src.value,'text/plain');
$('csv').onclick=()=>download(filename+'.csv',S.csv(program),'text/csv');
$('trace').onclick=()=>{
  const r=S.trace(program);
  download(filename+(r.halted?'.trace':'.first-'+r.rounds)+'.csv',r.text,'text/csv');
  $('traceInfo').textContent=r.halted?'已生成全部 '+fmt(r.rounds)+' 轮记录及停机行。':'记录仅包含从开头算起的 '+fmt(r.rounds)+' 轮，达到导出上限。';
};
$('json').onclick=()=>download(filename+'.json',JSON.stringify(program,null,2),'application/json');
$('import').onclick=()=>$('upload').click();
$('upload').onchange=async()=>{
  const f=$('upload').files[0];if(!f)return;
  try{
    if(f.size>90000)throw Error('源文件过大，请选择小于 90 KB 的文本文件。');
    const v=await f.text();$('examples').selectedIndex=-1;
    load(v,f.name.replace(/\.[^.]*$/,'')||'program');
  }catch(e){$('error').textContent=e.message;$('error').hidden=false;}
  $('upload').value='';
};
initRoom();$('examples').value='0';sample();
})();
