// Ithaca I: the heavy loops (noise on the sphere, distance to drawn chains, river erosion) for planet.py.
// planet.py compiles it (gcc) into out/ the first time it is needed.
#include <math.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
typedef float f32;
static inline uint32_t hsh(int x,int y,int z,uint32_t s){uint32_t h=s*374761393u+(uint32_t)x*668265263u+(uint32_t)y*2246822519u+(uint32_t)z*3266489917u;h=(h^(h>>15))*2654435761u;h=(h^(h>>13))*3266489917u;return h^(h>>16);}
static inline f32 gr(uint32_t h,f32 x,f32 y,f32 z){ // twelve edge directions
  switch(h&15){case 0:return x+y;case 1:return -x+y;case 2:return x-y;case 3:return -x-y;case 4:return x+z;case 5:return -x+z;case 6:return x-z;case 7:return -x-z;
  case 8:return y+z;case 9:return -y+z;case 10:return y-z;case 11:return -y-z;case 12:return x+y;case 13:return -y+z;case 14:return -x+y;default:return -y-z;}}
static inline f32 pn(f32 x,f32 y,f32 z,uint32_t s){
  f32 fx=floorf(x),fy=floorf(y),fz=floorf(z);int X=(int)fx,Y=(int)fy,Z=(int)fz;x-=fx;y-=fy;z-=fz;
  f32 u=x*x*x*(x*(x*6-15)+10),v=y*y*y*(y*(y*6-15)+10),w=z*z*z*(z*(z*6-15)+10);
#define G(a,b,c) gr(hsh(X+a,Y+b,Z+c,s),x-a,y-b,z-c)
#define L(a,b,t) ((a)+((b)-(a))*(t))
  return L(L(L(G(0,0,0),G(1,0,0),u),L(G(0,1,0),G(1,1,0),u),v),L(L(G(0,0,1),G(1,0,1),u),L(G(0,1,1),G(1,1,1),u),v),w);}
// mode 0: fbm about -1..1; 1: ridged 0..1 (crests at 1); 2: billow
void noise(long n,const f32*x,const f32*y,const f32*z,f32 f,int oct,f32 gain,f32 lac,int seed,int mode,f32*out){
#pragma omp parallel for schedule(static)
  for(long i=0;i<n;i++){f32 a=1,t=0,m=0,px=x[i]*f+11.3f,py=y[i]*f-7.1f,pz=z[i]*f+3.7f,prev=1;
    for(int o=0;o<oct;o++){f32 v=pn(px,py,pz,(uint32_t)(seed*131+o*17));
      if(mode==0){t+=a*v;}else if(mode==1){f32 r=1-fabsf(v)*1.35f;if(r<0)r=0;r*=r;t+=a*r*prev;prev=r*1.5f;if(prev>1)prev=1;}else t+=a*fabsf(v);
      m+=a;a*=gain;f32 qx=px*0.8f+py*0.6f,qy=-px*0.6f*0.8f+py*0.8f*0.8f+pz*0.6f,qz=px*0.36f-py*0.48f+pz*0.8f;
      px=qx*lac+5.2f;py=qy*lac+1.7f;pz=qz*lac-3.9f;}
    out[i]=t/m;}}
// greatest (radius - angular distance), degrees, over the sample points of a chain
void chain(long n,const f32*x,const f32*y,const f32*z,int m,const f32*px,const f32*py,const f32*pz,const f32*pr,f32*out){
#pragma omp parallel for schedule(static)
  for(long i=0;i<n;i++){f32 b=-1e9f;for(int k=0;k<m;k++){f32 dx=x[i]-px[k],dy=y[i]-py[k],dz=z[i]-pz[k];f32 d=2*asinf(fminf(1.f,0.5f*sqrtf(dx*dx+dy*dy+dz*dz)))*57.29578f;f32 v=pr[k]-d;if(v>b)b=v;}out[i]=b;}}
// bilinear sample of a lon/lat picture (wrapping round) at grid coordinates
void samp(long n,const f32*img,int W,int H,const f32*gx,const f32*gy,f32*out){
#pragma omp parallel for schedule(static)
  for(long i=0;i<n;i++){f32 x=gx[i],y=gy[i];if(y<0)y=0;if(y>H-1.001f)y=H-1.001f;f32 fx=floorf(x);int x0=(int)fx,y0=(int)y;f32 u=x-fx,v=y-y0;int a=((x0%W)+W)%W,b=(a+1)%W;
    const f32*r=img+(long)y0*W,*s=r+W;f32 p=r[a]+(r[b]-r[a])*u,q=s[a]+(s[b]-s[a])*u;out[i]=p+(q-p)*v;}}
// ---- rivers. h: height; sea: 1 where water; wrap: the window goes all the way round; cl[j], cy[j]: row j's cell, east and north (degrees)
typedef struct{f32 h;int i;}Q;
static Q*hp;static long hn;
static void push(f32 h,int i){long k=hn++;while(k){long p=(k-1)/2;if(hp[p].h<=h)break;hp[k]=hp[p];k=p;}hp[k].h=h;hp[k].i=i;}
static Q pop(void){Q t=hp[0],e=hp[--hn];long k=0;for(;;){long c=2*k+1;if(c>=hn)break;if(c+1<hn&&hp[c+1].h<hp[c].h)c++;if(e.h<=hp[c].h)break;hp[k]=hp[c];k=c;}hp[k]=e;return t;}
static const int DX[8]={1,1,0,-1,-1,-1,0,1},DY[8]={0,1,1,1,0,-1,-1,-1};
static inline uint32_t rnd(uint32_t*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return *s;}
// fills the hollows into f, gives each cell's receiver r (-1: base) and the cells from the base up in ord. returns how many
static long flood(int W,int H,const f32*h,const uint8_t*sea,int wrap,const f32*cl,const f32*cy,f32*f,int*r,int*ord,uint8_t*st,uint32_t seed,f32 jit){
  long N=(long)W*H,no=0;hn=0;memset(st,0,N);
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){long c=(long)j*W+i;int edge=(j==0||j==H-1||(!wrap&&(i==0||i==W-1)));
    if(sea[c]){st[c]=2;f[c]=h[c];r[c]=-1;}
    else if(edge){st[c]=1;f[c]=h[c];r[c]=-1;push(h[c],c);}}
  for(int j=1;j<H-1;j++)for(int i=0;i<W;i++){long c=(long)j*W+i;if(st[c])continue;for(int k=0;k<8;k++){int x=i+DX[k],y=j+DY[k];if(wrap)x=(x+W)%W;else if(x<0||x>=W)continue;if(sea[(long)y*W+x]){st[c]=1;f[c]=h[c]>0?h[c]:0;r[c]=y*W+x;push(f[c],c);break;}}}
  uint32_t s=seed|1;
  while(hn){Q q=pop();int c=q.i,i=c%W,j=c/W;ord[no++]=c;
    for(int k=0;k<8;k++){int x=i+DX[k],y=j+DY[k];if(y<0||y>=H)continue;if(wrap)x=(x+W)%W;else if(x<0||x>=W)continue;int d=y*W+x;if(st[d])continue;st[d]=1;f32 e=q.h+1e-5f;f[d]=h[d]>e?h[d]:e;r[d]=c;push(f[d],d);}}
  // steepest way down (with a little chance in it, so the valleys don't follow the grid)
  for(long o=0;o<no;o++){int c=ord[o];if(r[c]<0||sea[r[c]])continue;int i=c%W,j=c/W;f32 best=0;int b=r[c];f32 cx=cl[j],cyj=cy[j];
    for(int k=0;k<8;k++){int x=i+DX[k],y=j+DY[k];if(y<0||y>=H)continue;if(wrap)x=(x+W)%W;else if(x<0||x>=W)continue;int d=y*W+x;f32 df=f[c]-f[d];if(df<=0)continue;f32 ddx=DX[k]*cx,ddy=DY[k]*cyj;f32 sl=df/sqrtf(ddx*ddx+ddy*ddy);if(jit>0)sl*=1-jit*(rnd(&s)&1023)/1023.f;if(sl>best){best=sl;b=d;}}
    r[c]=b;}
  return no;}
static int cmpf(const void*a,const void*b){f32 x=((const Q*)a)->h,y=((const Q*)b)->h;return x<y?-1:x>y;}
void erode(int W,int H,f32*h,const f32*U,const f32*K,const f32*rain,const uint8_t*sea,int wrap,const f32*cl,const f32*cy,f32 dt,int it,f32 talus,int seed,const f32*accin){
  long N=(long)W*H;hp=malloc(sizeof(Q)*(N+8));f32*f=malloc(4*N),*A=malloc(4*N);int*r=malloc(4*N),*ord=malloc(4*N);uint8_t*st=malloc(N);
  for(int t=0;t<it;t++){
    long no=flood(W,H,h,sea,wrap,cl,cy,f,r,ord,st,seed*7919+t*104729+1,0.45f);
    for(long c=0;c<N;c++)A[c]=rain[c]*cl[c/W]*cy[c/W]+(accin?accin[c]:0);
    // (the order by filled height puts every receiver before its givers)
    for(long o=no-1;o>=0;o--){int c=ord[o];if(r[c]>=0)A[r[c]]+=A[c];}
    for(long o=0;o<no;o++){int c=ord[o];int d=r[c];if(d<0){continue;}
      int dx=abs(c%W-d%W);if(dx>1)dx=1;int dy=abs(c/W-d/W);f32 ex=cl[c/W]*dx,ey=cy[c/W]*dy,L=sqrtf(ex*ex+ey*ey);
      f32 hd=sea[d]?0:h[d];f32 F=K[c]*dt*sqrtf(A[c])/L;f32 base=(h[c]+U[c]*dt);
      f32 nh=(base+F*hd)/(1+F);f32 mx=hd+talus*L;if(nh>mx)nh=mx;if(nh<hd+1e-6f&&base>hd)nh=hd+1e-6f;h[c]=nh;}
  }
  free(hp);free(f);free(A);free(r);free(ord);free(st);}
void flow(int W,int H,const f32*h,const f32*rain,const uint8_t*sea,int wrap,const f32*cl,const f32*cy,int seed,const f32*accin,f32*A,int*r,f32*f){
  long N=(long)W*H;hp=malloc(sizeof(Q)*(N+8));int*ord=malloc(4*N);uint8_t*st=malloc(N);
  long no=flood(W,H,h,sea,wrap,cl,cy,f,r,ord,st,seed,0.0f);
  for(long c=0;c<N;c++)A[c]=sea[c]?0:rain[c]*cl[c/W]*cy[c/W]+(accin?accin[c]:0);
  for(long o=no-1;o>=0;o--){int c=ord[o];if(r[c]>=0)A[r[c]]+=A[c];}
  free(hp);free(ord);free(st);}
// soft shadows and sky: how much of the sky each spot sees (ambient) from a height field in cells, over R cells in 8 directions
void sky(int W,int H,const f32*h,int wrap,int R,const f32*cl,f32*out){
#pragma omp parallel for schedule(dynamic,8)
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){f32 h0=h[(long)j*W+i],s=0;for(int k=0;k<8;k++){f32 m=0;f32 st=sqrtf((DX[k]*cl[j])*(DX[k]*cl[j])+DY[k]*DY[k]);for(int q=1;q<=R;q+=(q<6?1:q<16?2:4)){int x=i+DX[k]*q,y=j+DY[k]*q;if(y<0||y>=H)break;if(wrap)x=((x%W)+W)%W;else if(x<0||x>=W)break;f32 t=(h[(long)y*W+x]-h0)/(st*q);if(t>m)m=t;}s+=1/(1+m*m);}out[(long)j*W+i]=s/8;}}
// cast shadow: light from azimuth (dx east, dy north, per cell), rise tan per cell; 1 lit .. 0 in shadow, soft over w
void shadow(int W,int H,const f32*h,int wrap,int R,const f32*cl,f32 ax,f32 ay,f32 tn,f32 w,f32*out){
#pragma omp parallel for schedule(dynamic,8)
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){f32 h0=h[(long)j*W+i],m=-1e9f;for(int q=1;q<=R;q++){f32 x=i+ax*q/cl[j],y=j-ay*q;int y0=(int)y;if(y<0||y0>=H-1)break;int x0=(int)floorf(x);f32 u=x-x0,v=y-y0;int a=x0,b=x0+1;if(wrap){a=((a%W)+W)%W;b=((b%W)+W)%W;}else if(a<0||b>=W)break;const f32*p=h+(long)y0*W,*s=p+W;f32 v0=L(L(p[a],p[b],u),L(s[a],s[b],u),v)-h0-tn*q;if(v0>m)m=v0;}
    f32 t=0.5f-m/w;out[(long)j*W+i]=t<0?0:t>1?1:t;}}
