// how far inside firm ground and open brine each point is, 8 samples a tile: field.bin (firm then eye), float32, 385 x 577
const fs=require('fs'),vm=require('vm');const c={console,Math};vm.createContext(c);
vm.runInContext(['util','defs'].map(f=>fs.readFileSync(__dirname+'/wt/js/'+f+'.js','utf8')).join('\n')+';'+fs.readFileSync(__dirname+'/wt/js/geode.js','utf8')+';'+fs.readFileSync(__dirname+'/wt/js/salt.js','utf8'),c);
const a=JSON.parse(vm.runInContext(`(()=>{const a=[],b=[];for(let j=0;j<=576;j++)for(let i=0;i<=384;i++){a.push(+saltFirm(i/8,j/8,5).toFixed(3));b.push(+saltEye(i/8,j/8,5).toFixed(3));}return JSON.stringify([a,b]);})()`,c));
fs.writeFileSync(__dirname+'/field.bin',Buffer.from(new Float32Array([...a[0],...a[1]]).buffer));
