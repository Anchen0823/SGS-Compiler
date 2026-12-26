'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=x=>fs.readFileSync(path.join(__dirname,x),'utf8');
const demos=[['sum','加法 · 4 + 3'],['times','乘法 · 6 × 3'],['parity','条件 · 奇偶判断'],['packed','三变量 · 保存副本']];
const examples=demos.map(([name,title])=>({name,title,source:read('examples/'+name+'.sgs')}));
const app=read('app.js').replace('/*ROOM*/',()=>read('arena.js')).replace('/*EXAMPLES*/[]',()=>JSON.stringify(examples).replace(/</g,'\\u003c'));
let html=read('screen.html').replace('/*TABLECSS*/',()=>read('arena.css')).replace('<!--TABLE-->',()=>read('arena.html'))
 .replace('/*COMPILER*/',()=>read('compiler.js')+'\n'+read('tabletop.js')).replace('/*APP*/',()=>app);
if(process.argv[2]){
  const dir=path.join(__dirname,'docs','art');
  const embedded={};
  for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.webp'))){
    const url='data:image/webp;base64,'+fs.readFileSync(path.join(dir,file)).toString('base64');
    if(file==='ink.webp'||file==='river.webp')html=html.replace('art/'+file,url);
    else embedded[file.slice(0,-5)]=url;
  }
  html=html.replace("const pic=name=>'art/'+name+'.webp';",()=> 'const embedded='+JSON.stringify(embedded)+';const pic=name=>embedded[name];');
}
const target=process.argv[2]||path.join(__dirname,'docs','index.html');
fs.mkdirSync(path.dirname(target),{recursive:true});
fs.writeFileSync(target,html);
