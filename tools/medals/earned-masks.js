// The earned medals' emblems and frames as height masks (white high, black the field), for earned.py.
const { chromium } = require('playwright'); const W='#fff',K='#000',G='#b0b0b0';
const p=(d,x='')=>`<path d="${d}" fill="${W}" ${x}/>`, l=(d,w=16,c=K)=>`<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const c=(x,y,r,f=W)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`, r=(x,y,w,h,q=0,f=W)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}"/>`;
const mir=(s)=>s+`<g transform="translate(1000 0) scale(-1 1)">${s}</g>`, rot=(a,s,x=500,y=500)=>`<g transform="rotate(${a} ${x} ${y})">${s}</g>`;
const star=(x,y,R,n=5,k=.42,a0=-90)=>{let s='';for(let i=0;i<n*2;i++){const a=(a0+i*180/n)*Math.PI/180,q=i%2?R*k:R;s+=`${(x+q*Math.cos(a)).toFixed(1)},${(y+q*Math.sin(a)).toFixed(1)} `}return `<polygon points="${s}" fill="${W}"/>`};
const chev=(y)=>p(`M250 ${y+120}L500 ${y}L750 ${y+120}V${y+200}L500 ${y+80}L250 ${y+200}Z`);
const ear=(x,y,a,z)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${z})"><path d="M0 0C24 -20 26 -62 0 -92C-26 -62 -24 -20 0 0Z" fill="${W}" stroke="${K}" stroke-width="6"/><path d="M0 -8V-78" stroke="${G}" stroke-width="5"/></g>`;
const wreath=()=>{let s='';for(let i=0;i<13;i++){const a=(172-i*11.4)*Math.PI/180,x=500+410*Math.sin(a),y=500-410*Math.cos(a),t=a*180/Math.PI-90;s+=ear(x,y,t+34,1.15)+ear(x,y,t-34,1.15)}return mir(s)};
const sword=(a)=>rot(a,p('M500 0L540 70V760H460V70Z')+l('M500 80V740',9)+p('M380 760H620L640 806H360Z')+p('M480 806H520V910H480Z')+c(500,935,34));
const gear=(x,y,R,n)=>{let s='';for(let i=0;i<n;i++){const a=i/n*2*Math.PI,t=Math.PI/n;for(const [q,d] of [[R*.8,-.62],[R,-.42],[R,.42],[R*.8,.62]])s+=`${(x+q*Math.cos(a+d*t)).toFixed(1)},${(y+q*Math.sin(a+d*t)).toFixed(1)} `}return `<polygon points="${s}" fill="${W}"/>`+c(x,y,R*.4,K)};
// the Murmur's hand: at x,y, turned a, z times as large, pointing up (side -1: the other hand). Bones with a knuckle at each joint; (bone: one finger, lengths in L)
const bone = (x, y, a, L, w) => { let s = '', v = 0; L.forEach((n, i) => { const q = w * (1 - i * 0.13), e = i === L.length - 1; s += `<path fill="#fff" d="M${-q * 0.62} ${v}L${-q * (e ? 0.12 : 0.5)} ${v - n}H${q * (e ? 0.12 : 0.5)}L${q * 0.62} ${v}Z"/><circle cx="0" cy="${v}" r="${q * 0.92}" fill="#fff"/>`; v -= n; }); return `<g transform="translate(${x} ${y}) rotate(${a})">${s}</g>`; };
const hand = (x, y, a, z, side = 1) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${z * side} ${z})"><path fill="#fff" d="M-20 62L-26 26L-52 -12C-52 -34 -36 -44 -20 -46L40 -40C54 -34 54 -14 46 0L26 30L22 62Z"/><path stroke="#777" stroke-width="5" stroke-linecap="round" d="M-24 -26L-10 24M0 -30L0 24M24 -26L10 24"/>${bone(-42, 0, -58, [44, 42, 34], 13)}${bone(-34, -40, -17, [58, 46, 40], 13)}${bone(-9, -46, -4, [64, 52, 44], 13)}${bone(17, -44, 9, [60, 48, 40], 13)}${bone(41, -34, 24, [46, 38, 34], 12)}</g>`;
const E={
 wreath: wreath(), swords: sword(45)+sword(-45),
 // missions, a chapter each
 steps: p('M190 760C300 640 700 640 810 760C740 850 260 850 190 760Z')+r(410,190,34,500,12)+p('M452 210C540 170 610 270 740 215L690 330L740 440C610 490 540 390 452 430Z'),
 grow: r(478,470,44,330,14)+p('M490 520C300 520 220 400 230 250C400 250 500 340 490 520Z')+p('M510 440C510 270 620 190 790 190C790 360 690 450 510 440Z')+l('M280 300C370 350 430 420 470 490M740 235C640 290 570 350 530 410',13)+p('M260 800H740L700 860H300Z'),
 roads: p('M430 170H570L800 850H200Z')+`<path d="M492 210H508L511 300H489ZM487 360H513L518 490H482ZM479 560H521L530 780H470Z" fill="${K}"/>`+p('M230 420L330 250H390L340 420ZM770 420L670 250H610L660 420Z'),
 industry: p('M180 830V520L340 420V520L500 420V520L640 420V830Z')+p('M670 830L690 240H790L812 830Z')+`<path d="M240 610H310V690H240ZM370 610H440V690H370ZM500 610H570V690H500Z" fill="${K}"/>`+c(700,185,42)+c(610,155,54)+c(500,150,40),
 seasky: c(500,250,62)+c(500,250,28,K)+r(472,300,56,500,10)+r(370,370,260,52,20)+p('M500 860C330 850 210 740 190 580L290 640C320 720 400 770 500 780C600 770 680 720 710 640L810 580C790 740 670 850 500 860Z')+mir(p('M640 470C720 450 830 380 880 270C780 300 690 330 620 400Z')),
 void: rot(-35,r(410,360,180,270,24)+r(130,410,230,170,8)+r(640,410,230,170,8)+r(360,480,280,30)+l('M207 410V580M284 410V580M716 410V580M793 410V580M130 495H360M640 495H870',11)+p('M440 360L410 270H590L560 360Z')+l('M430 450H570M430 520H570',12)+r(480,630,40,90))+star(760,250,60,4,.3)+star(250,760,46,4,.3),
 contact: hand(508,622,0,2.7)+p('M456 770H562L578 850H440Z'),
 war: p('M330 400L390 300H610L670 400L640 470H360Z')+r(476,160,48,150,8)+r(462,140,76,50,8)+p('M250 480H750L790 640H210Z')+r(170,560,150,270,30)+r(680,560,150,270,30)+r(340,650,320,90,8)+l('M170 630H320M170 700H320M170 770H320M680 630H830M680 700H830M680 770H830',14)+c(500,390,26,K),
 every: star(500,440,330)+l('M500 440V130M500 440L795 344M500 440L682 691M500 440L318 691M500 440L205 344',7,G)+p('M250 760H750L710 850H290Z')+l('M330 805H670',14),
 // achievements
 warlord: p('M500 235L680 300L735 480L700 690L590 830H410L300 690L265 480L320 300Z')+`<path d="M318 455L470 505H530L682 455L664 580L550 612H450L336 580Z" fill="${K}"/>`+p('M372 500L462 528V570L382 552ZM628 500L538 528V570L618 552Z')+l('M425 685H575M437 738H563M455 788H545',19)+p('M262 440C170 400 130 300 165 170C205 270 260 310 325 322ZM738 440C830 400 870 300 835 170C795 270 740 310 675 322Z'),
 sovereign: p('M240 700L190 320L345 480L500 230L655 480L810 320L760 700Z')+r(240,730,520,80,14)+c(190,300,34)+c(500,205,38)+c(810,300,34)+`<path d="M520 200L455 420L540 520L450 640L520 830L560 830L500 640L590 520L505 420L560 210Z" fill="${K}"/>`,
 doctrines: [0,1,2,3,4].map((i)=>rot(i*72,p('M500 420L440 330H474V150H526V330H560Z'))).join('')+c(500,500,64),
 maps: c(500,500,330)+l('M500 170V830M170 500H830M215 330H785M215 670H785',15)+`<ellipse cx="500" cy="500" rx="165" ry="330" fill="none" stroke="${K}" stroke-width="15"/>`,
 maw: `<circle cx="500" cy="500" r="178" fill="${W}"/><circle cx="500" cy="500" r="128" fill="${K}"/>`+Array.from({length:12},(_,i)=>rot(i*30+15,p('M474 360L478 268L468 244L480 220L482 160L500 96L518 160L520 220L532 244L522 268L526 360Z'))).join(''),
 horde: p('M210 830V330H300V410H380V330H460V410H540V330H620V410H700V330H790V830Z')+`<path d="M430 830V680C430 590 570 590 570 680V830Z" fill="${K}"/>`+l('M210 510H790M210 640H400M600 640H790M330 510V640M500 410V510M670 510V640',11)+star(500,215,88),
 colony: p('M170 760C170 480 310 330 500 330C690 330 830 480 830 760Z')+l('M500 330V760M335 760C335 560 400 400 500 330M665 760C665 560 600 400 500 330M205 610H795',14)+r(130,780,740,60,20)+r(486,190,28,130)+c(500,185,34),
 lab: [0,60,120].map((a)=>rot(a,`<ellipse cx="500" cy="500" rx="345" ry="128" fill="none" stroke="${W}" stroke-width="38"/>`)).join('')+c(500,500,72)+c(845,500,38)+c(328,201,38)+c(328,799,38),
 // multiplayer
 mp1: star(500,330,200)+chev(610), mp10: star(500,290,170)+chev(490)+chev(650), mp50: star(500,235,150)+chev(390)+chev(530)+chev(670),
 ffa: p('M310 200H690V380C690 520 610 600 500 620C390 600 310 520 310 380Z')+r(470,610,60,120)+p('M360 730H640L680 830H320Z')+mir(l('M690 260H790C800 400 750 460 670 480',42,W))+`<g transform="translate(0 0)">${star(500,380,100).replace(W,K)}</g>`,
 coop: gear(370,400,235,10)+gear(650,650,200,9) };
(async()=>{const b=await chromium.launch(),q=await b.newPage({viewport:{width:1000,height:1000}});for(const k in E){await q.setContent(`<body style="margin:0;background:#000"><svg width="1000" height="1000">${E[k]}</svg>`);await q.screenshot({path:`m-${k}.png`})}await b.close()})();
