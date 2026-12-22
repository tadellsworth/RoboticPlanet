"""sheet.py out.png <background> <columns> a.raw b.raw ...: the raw frames laid out on one picture, to look at."""
import sys, struct, os
from PIL import Image
def raw(p):
    b=open(p,'rb').read(); w,h=struct.unpack('ii',b[:8]); return Image.frombytes('RGBA',(w,h),b[8:])
if __name__=='__main__':
    out,bg,cols=sys.argv[1],sys.argv[2],int(sys.argv[3]); ims=[raw(p) for p in sys.argv[4:]]
    w,h=ims[0].size; rows=-(-len(ims)//cols); S=Image.new('RGB',(w*cols,h*rows),bg)
    for i,m in enumerate(ims): S.paste(m,(i%cols*w,i//cols*h),m)
    S.save(out)
