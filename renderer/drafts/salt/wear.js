const fs=require('fs');const WT={worker:1,agribot:1,hauler:1,skirmisher:1,torch:2,warbot:2,arccaster:2,railgunner:3,bulwark:5};
const G=[11,12,13,14].map(s=>JSON.parse(fs.readFileSync(__dirname+'/tr'+s+'.json')));
for(const R of [9,11]) for(const [cap,heal] of [[12,.05],[16,.05],[20,.05],[20,.1],[24,.05],[24,.1],[30,.1],[30,.15],[40,.15]]){let row=[];for(const g of G){const w=new Map(),last=new Map(),brk=[],by={army:0,work:0};const firm=(t)=>g.bases.some(([x,y])=>Math.hypot(t%g.W-x,(t/g.W|0)-y)<R);
 for(let i=0;i<g.st.length;i+=4){const tm=g.st[i]/10,t=g.st[i+1],k=g.st[i+3];if(firm(t))continue;let v=Math.max(0,(w.get(t)||0)-(tm-(last.get(t)||0))*heal)+(WT[k]||2);last.set(t,tm);if(v>=cap){brk.push([tm,t,k]);by[k==='worker'||k==='agribot'||k==='hauler'?'work':'army']++;v=-1e9;w.set(t,v);continue;}w.set(t,v);}
 row.push(`${brk.length} (army ${by.army}, work ${by.work})`);}
console.log(`firm ${R}, holds ${cap}, heals ${heal}/s:`,row.join(' | '));}
