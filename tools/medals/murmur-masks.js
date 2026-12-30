// The White Hands (tools/medals/murmur-masks.js redrawn): k-<id> the body's height, c-<id> its crystals; and the claw frame.
const { chromium } = require('playwright'); const W='#fff',K='#000',G='#a8a8a8';
const p=(d,f=W)=>`<path d="${d}" fill="${f}"/>`, l=(d,w=14,c=K)=>`<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, e=(x,y,a,b,f=W)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"/>`;
const mir=(s)=>s+`<g transform="translate(1000 0) scale(-1 1)">${s}</g>`;
// a hand: a narrow palm and five long, jointed fingers; at x,y, turned a, z times as large (points up)
const hand=(x,y,a,z)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${z})">${p('M-26 40L-34 -20C-30 -40 30 -40 34 -20L26 40Z')}${[[-62,-14,.8],[-30,-34,1.06],[-6,-40,1.16],[18,-36,1.08],[42,-22,.9]].map(([t,v,k],i)=>`<g transform="translate(${[-30,-20,-3,15,28][i]} ${v}) rotate(${t}) scale(${k})">${p('M-10 8L-8 -52L-13 -64L-7 -76L-7 -122L-2 -150L5 -122L7 -76L13 -64L8 -52L10 8Z')}</g>`).join('')}</g>`;
const face=(y,z)=>`<g transform="translate(500 ${y}) scale(${z})">${p('M0 -130C62 -130 96 -80 92 -20C88 40 56 118 0 126C-56 118 -88 40 -92 -20C-96 -80 -62 -130 0 -130Z')}${mir0(e(-37,-10,30,26,'#a4a4a4'))}${e(0,66,20,24,'#b4b4b4')}</g>`;
const mir0=(s)=>s+`<g transform="scale(-1 1)">${s}</g>`;
// the starved skull: sockets, nose, a jaw hanging far too low, teeth, strands
const skull=(y,z,j=0)=>`<g transform="translate(500 ${y}) scale(${z})">${p('M0 -170C92 -170 128 -100 118 -34C114 0 92 14 88 40L64 62H-64L-88 40C-92 14 -114 0 -118 -34C-128 -100 -92 -170 0 -170Z')}${mir0(e(-52,-40,36,40,K)+p('M-78 54L-86 '+(210+j)+'C-70 '+(262+j)+' -30 '+(286+j)+' 0 '+(286+j)+'V'+(236+j)+'C-30 '+(232+j)+' -44 '+(214+j)+' -50 '+(186+j)+'L-56 60Z')+[-46,-28,-10].map((x)=>p(`M${x-8} 60L${x} 104L${x+8} 60Z`)).join('')+l(`M-30 84C-34 130 -26 170 -32 ${222+j}`,5,G))}${p('M0 -4L15 34H-15Z',K)}</g>`;
const arm=(sx,sy,ex,ey,hx,hy,w,a,z)=>mir(l(`M${sx} ${sy}L${ex} ${ey}L${hx} ${hy}`,w,W)+hand(hx,hy,a,z));
const ribs=(y,n,w,h)=>Array.from({length:n},(_,i)=>`<path d="M${500-w*(1-i*.13)} ${y+i*h+16}Q500 ${y+i*h-14} ${500+w*(1-i*.13)} ${y+i*h+16}" stroke="${W}" stroke-width="17" fill="none" stroke-linecap="round"/>`).join('');
const E={
 scuttler:[arm(440,520,260,430,250,640,50,186,1)+l('M455 780L385 700L350 800',44,W)+l('M545 780L615 700L650 800',44,W)+p('M430 470C400 560 430 760 500 830C570 760 600 560 570 470Z')+face(330,1.15), ribs(560,5,62,42)],
 brute:[arm(400,480,215,350,205,640,86,184,1.3)+p('M330 440C400 420 440 470 440 640C440 700 560 700 560 640C560 470 600 420 670 440C690 620 630 810 500 870C370 810 310 620 330 440Z')+skull(300,1.12,0), ribs(715,3,92,40)],
 leech:[arm(450,420,280,360,300,560,46,184,.95)+e(500,680,190,190)+p('M430 400H570L590 560H410Z')+face(300,1.1), ['M500 520V840','M500 610C420 600 380 640 340 700','M500 610C580 600 620 640 660 700','M500 720C440 720 420 770 400 810','M500 720C560 720 580 770 600 810'].map((d)=>l(d,22,W)).join('')],
 spitter:[arm(440,560,255,470,235,680,48,188,1)+p('M420 520C380 640 420 800 500 850C580 800 620 640 580 520Z')+skull(310,1.05,0), e(500,455,44,62)+p('M500 540C545 610 560 650 548 690C536 730 464 730 452 690C440 650 455 610 500 540Z')+e(405,560,15,15)+e(598,590,18,18)],
 sapper:[arm(420,560,250,640,265,470,80,-8,1.75)+p('M130 800C220 690 320 730 390 660C450 620 550 620 610 660C680 730 780 690 870 800C760 880 240 880 130 800Z')+face(500,1.15), [[300,770],[420,730],[500,790],[590,735],[700,775]].map(([x,y])=>e(x,y,24,18)).join('')],
 harrow:[arm(300,560,200,560,190,430,58,-14,1.2)+arm(330,740,230,790,215,690,50,-24,.95)+skull(360,1.72,0), e(500,560,62,120)+mir(e(411,291,17,17))],
};
const claw=()=>{let s='';for(let i=0;i<10;i++)s+=`<g transform="rotate(${i*36} 500 500)">${p('M440 150C452 90 500 40 566 14C548 60 560 104 572 150Z')}</g>`;return s};
(async()=>{const b=await chromium.launch(),q=await b.newPage({viewport:{width:1000,height:1000}});const shot=async(n,s)=>{await q.setContent(`<body style="margin:0;background:#000"><svg width="1000" height="1000" viewBox="0 0 1000 1000">${s}</svg>`);await q.screenshot({path:n+'.png'})};for(const k in E){await shot('m-'+k,E[k][0]);await shot('c-'+k,E[k][1])}await shot('m-claws',claw());await b.close()})();
