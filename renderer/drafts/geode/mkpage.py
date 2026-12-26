import json
O='/tmp/claude-0/s/194746754552/scratchpad/geode/'; d=json.load(open(O+'toy.json')); G=d['G']; sp=json.load(open(O+'sprites.json')); terr=''.join(map(str,d['terr'])); rows=[int(terr[i*48:(i+1)*48],2) for i in range(72)]
h=open(O+'page.src.html').read()
h=h.replace('/*DATA*/','const GEMS = %s,\n  HEAPS = %s,\n  ROCK = %s, // one number a row: its 48 bits are the tiles, 1 for rock\n  SHEET = %s;'%(json.dumps(G['gems']),json.dumps([[round(a,1),round(b,1)] for a,b in G['burst']]),json.dumps(rows),json.dumps(sp,separators=(',',':'))))
open(O+'page/index.html','w').write(h); print(len(h))
