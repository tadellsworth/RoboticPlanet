// node traffic.js seed minutes out : every off-road step of every land robot, rival against rival, Standard map, Medium
const fs=require('fs'),vm=require('vm');const J='/home/user/RoboticPlanet/js/';
const files=['util','defs','contingency-atlas','worldmap','ocean','ocean-subs','ocean-squid','ocean-hide','ocean-ice','ocean-ai','forest','forest-ai','geode','geode-ai','world','path','sim','titanium','plate','parts','ai','territories','skies','missions','orders','landmarks','city','walker','dam','caves','hubs','deep'];
const c={console,Math,JSON,sfx(){},performance,ST:[]};vm.createContext(c);vm.runInContext(files.map(f=>fs.readFileSync(J+f+'.js','utf8')).join('\n'),c);
const out=vm.runInContext(`(()=>{const T0=performance.now();newGame({shape:0,seed:${+process.argv[2]},size:1,rich:2,rough:0,mode:'versus',players:2,victory:'capture',difficulty:'hard',autoplay:true,humans:[],upgrades:'full',style:'balanced'});
const at=new Map(),kinds={};let end=0;
for(let k=0;k<${+process.argv[3]}*60/SIM_STEP&&S.winner<0;k++){simStep(SIM_STEP);if(performance.now()-T0>95000)break;for(const u of S.bots){if(u.dead||u.inside||u.dropping||u.under||u.owner<0)continue;const B=BOTS[u.type];if(B.air||B.craft||B.sea||B.rail||B.magpod||B.wild||u.trip&&0)continue;const t=tIdx(Math.floor(u.x),Math.floor(u.y));if(at.get(u.id)===t)continue;at.set(u.id,t);if(S.road[t]||S.bAt[t]||(S.rail&&S.rail[t]))continue;ST.push(Math.round(S.time*10),t,u.owner,u.type);kinds[u.type]=(kinds[u.type]||0)+1;}}
return {W:S.W,H:S.H,end:S.time,win:S.winner,kinds,bases:S.buildings.filter(b=>b.type==='lander').map(b=>[b.x,b.y,b.owner]),bot:S.bots.filter(u=>!u.dead).length,s:(performance.now()-T0)/1000};})()`,c);
fs.writeFileSync(process.argv[4],JSON.stringify({...out,st:c.ST}));console.log(process.argv[2],JSON.stringify(out));
