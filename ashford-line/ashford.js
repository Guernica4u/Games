'use strict';
// ================= CORE =================
// the big Ashford Valley by default; ?map=classic (or the settings switch) gives the original map. Scenarios and the lab stay on classic.
const MAPK=(()=>{if(window.ASH_MAP)return window.ASH_MAP;try{return new URLSearchParams(location.search).get('map')||localStorage.getItem('ashMap')||'valley'}catch(e){return'valley'}})()==='classic'?'classic':'valley',BIG=MAPK==='valley';
const T=16,W=BIG?330:240,H=BIG?240:170,N=W*H,NF=4,WIN_SCORE=BIG?4200:3000,ROOFZ=.7,EXTRA=BIG?28:20,GS=1.5,BS=BIG?1.6:2,AF=N/40800;
const C_NONE=0,C_FLOOR=1,C_WALL=2,C_WIN=3,C_DOOR=4,C_STAIR=5,C_ROOF=6;
const O_SAND=1,O_WRECK=2,O_CONT=3,O_TREE=4,O_RUBBLE=5,O_FENCE=6,O_HEDGE=7,O_WIRE=8;
// ground: 0 dirt,1 road,2 pavement,3 plaza,4 grass,5 concrete,6 field,7 forest floor,8 dirt track,9 water
const rand=Math.random,rr=(a,b)=>a+rand()*(b-a),ri=(a,b)=>Math.floor(rr(a,b+1)),clamp=(v,a,b)=>v<a?a:v>b?b:v,pick=a=>a[Math.floor(rand()*a.length)],hyp=Math.hypot;
function angDiff(a,b){let d=a-b;while(d>Math.PI)d-=6.2832;while(d<-Math.PI)d+=6.2832;return d}
function turnTo(a,b,m){const d=angDiff(b,a);return Math.abs(d)<=m?b:a+Math.sign(d)*m}
const tileOf=(x,y)=>clamp(Math.floor(y/T),0,H-1)*W+clamp(Math.floor(x/T),0,W-1);
const tcx=i=>(i%W+.5)*T,tcy=i=>(Math.floor(i/W)+.5)*T;
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function wpick(o){let r=rand()*Object.values(o).reduce((a,b)=>a+b,0);for(const k in o){r-=o[k];if(r<=0)return k}return Object.keys(o)[0]}
const GC=W/24,grid=(x,y)=>'ABCDEFGHIJKLMNOPQRSTUVWX'[clamp(Math.floor(x/T/GC),0,23)]+'-'+(clamp(Math.floor(y/T/GC),0,Math.ceil(H/GC)-1)+1);

// ================= MAP =================
const ground=new Uint8Array(N),bld=new Int16Array(N).fill(-1),obst=new Uint8Array(N),tileTop=new Int8Array(N).fill(-1),distP=new Float32Array(N),nearP=new Uint8Array(N);
const cell=[0,1,2,3].map(()=>new Uint8Array(N)),door=[0,1,2,3].map(()=>new Uint8Array(N)),cost=[0,1,2,3].map(()=>new Uint8Array(N)),vpass=new Uint8Array(N);
const buildings=[],containers=[],wrecks=[],ringMark=new Uint8Array(N);
const PTDEF=BIG?[{n:'A',name:'Westgate',x:.12,y:.4,kind:'village'},{n:'B',name:'Ashford Centre',x:.5,y:.5,kind:'town'},{n:'C',name:'East Depot',x:.88,y:.6,kind:'depot'},
  {n:'D',name:'Hollow Farm',x:.27,y:.77,kind:'farm'},{n:'E',name:'Ridge Chapel',x:.73,y:.23,kind:'chapel'},{n:'F',name:'Millbrook',x:.34,y:.27,kind:'village'},{n:'G',name:'Station Yard',x:.66,y:.73,kind:'depot'}]:[{n:'A',name:'Westgate',x:.16,y:.5,kind:'village'},{n:'B',name:'Ashford Centre',x:.5,y:.5,kind:'town'},{n:'C',name:'East Depot',x:.84,y:.5,kind:'depot'},{n:'D',name:'Hollow Farm',x:.32,y:.76,kind:'farm'},{n:'E',name:'Ridge Chapel',x:.68,y:.24,kind:'chapel'}];
let points=[];
const RED_Y=[1,13],BLUE_Y=[H-14,H-2];
const inBase=y=>y<=RED_Y[1]+1||y>=BLUE_Y[0]-1;
const NZ=[...Array(6)].map(()=>({a:rr(.02,.07),b:rr(.02,.07),p:rr(0,6.28),q:rr(0,6.28),w:rr(.5,1)}));
const nz2=(x,y)=>NZ.reduce((s,n)=>s+n.w*Math.sin(x*n.a+n.p)*Math.sin(y*n.b+n.q),0)/NZ.reduce((s,n)=>s+n.w,0)*2;
function brush(x,y,w,g){const a=Math.floor(w/2),cx=Math.round(x),cy=Math.round(y);for(let dy=-a;dy<w-a;dy++)for(let dx=-a;dx<w-a;dx++){const xx=cx+dx,yy=cy+dy;if(xx<0||yy<0||xx>=W||yy>=H)continue;const i=yy*W+xx;if(g===1)ground[i]=1;else if(ground[i]!==1)ground[i]=g}}
function polyline(wp,w,g,jit){let pts=wp.map(p=>[p[0],p[1]]);
  for(let k=0;k<3;k++){const np=[];for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],L=hyp(b[0]-a[0],b[1]-a[1])||1,off=rr(-1,1)*L*jit;np.push(a,[(a[0]+b[0])/2-(b[1]-a[1])/L*off,(a[1]+b[1])/2+(b[0]-a[0])/L*off])}np.push(pts.at(-1));pts=np}
  for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],n=Math.ceil(hyp(b[0]-a[0],b[1]-a[1])*2)+1;for(let s=0;s<=n;s++)brush(a[0]+(b[0]-a[0])*s/n,a[1]+(b[1]-a[1])*s/n,w,g)}}
function genMap(){
  points=PTDEF.map((p,k)=>{const tx=clamp(Math.round(p.x*W+rr(-4,4)),22,W-23),ty=clamp(Math.round(p.y*H+rr(-3,3)),26,H-27);return{...p,id:k,tx,ty,x:(tx+.5)*T,y:(ty+.5)*T,r:7*T,owner:-1,prog:0}});
  for(let i=0;i<N;i++){const x=i%W,y=(i/W)|0;let bd=1e9,bk=0;for(const p of points){const d=hyp(x-p.tx,y-p.ty);if(d<bd){bd=d;bk=p.id}}distP[i]=bd;nearP[i]=bk}
  const P=points,pt=p=>[p.tx,p.ty];
  if(BIG){polyline([[0,rr(.44,.5)*H],[W*.25,rr(.5,.57)*H],pt(P[1]),[W*.75,rr(.43,.5)*H],[W-1,rr(.5,.56)*H]],5,9,.14);
    for(let i=0;i<N;i++)if(ground[i]===9&&(distP[i]<7.5||inBase((i/W)|0)))ground[i]=0;
    polyline([[0,P[0].ty+ri(-6,6)],pt(P[0]),pt(P[1]),pt(P[2]),[W-1,P[2].ty+ri(-6,6)]],4,1,.12);
    const onRoad=(x,y)=>{for(let r=0;r<30;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const xx=Math.round(x)+dx,yy=Math.round(y)+dy;if(ground[yy*W+xx]===1)return[xx,yy]}return[x,y]};
    const jW=onRoad(P[1].tx+(P[0].tx-P[1].tx)*.3,P[1].ty+(P[0].ty-P[1].ty)*.3),jE=onRoad(P[1].tx+(P[2].tx-P[1].tx)*.3,P[1].ty+(P[2].ty-P[1].ty)*.3);
    polyline([[Math.round(W*.36),0],pt(P[5]),jW],4,1,.12);polyline([[Math.round(W*.7),0],pt(P[4]),jE],4,1,.12);
    polyline([[Math.round(W*.3),H-1],pt(P[3]),jW],4,1,.12);polyline([[Math.round(W*.64),H-1],pt(P[6]),jE],4,1,.12);
    polyline([[Math.round(W*.12),0],pt(P[0])],3,1,.15);polyline([[Math.round(W*.88),H-1],pt(P[2])],3,1,.15);
    polyline([pt(P[0]),pt(P[5])],3,1,.18);polyline([pt(P[5]),[W*.52,H*.2],pt(P[4])],3,1,.18);polyline([pt(P[4]),pt(P[2])],3,1,.18);
    polyline([pt(P[2]),pt(P[6])],3,1,.18);polyline([pt(P[6]),[W*.48,H*.8],pt(P[3])],3,1,.18);polyline([pt(P[3]),pt(P[0])],3,1,.18);
    for(const p of P){const n=p.kind==='town'?0:{village:5,depot:4,farm:2,chapel:4}[p.kind];
      for(let k=0;k<n;k++){const a=ri(0,3)*Math.PI/2+rr(-.2,.2),o=rr(p.kind==='town'?8:2,p.kind==='town'?16:10),oa=rr(0,6.28),sx=p.tx+Math.cos(oa)*o,sy=p.ty+Math.sin(oa)*o,L=rr(10,26),ex=sx+Math.cos(a)*L,ey=sy+Math.sin(a)*L;
        polyline([[sx,sy],[ex,ey]],3,1,.05);if(rand()<.5){const m=rr(.4,.8),b2=a+(rand()<.5?1:-1)*Math.PI/2,bx=sx+(ex-sx)*m,by=sy+(ey-sy)*m,L2=rr(8,16);polyline([[bx,by],[bx+Math.cos(b2)*L2,by+Math.sin(b2)*L2]],3,1,.05)}}}
    for(let i=0;i<N;i++)if(nearP[i]===1&&distP[i]<6.5)ground[i]=3;
  }else{
  polyline([[0,rr(.3,.42)*H],[W*.33,rr(.3,.7)*H],[W*.66,rr(.3,.7)*H],[W-1,rr(.58,.7)*H]],3,9,.25);
  for(let i=0;i<N;i++)if(ground[i]===9&&(distP[i]<9||inBase((i/W)|0)))ground[i]=0;
  polyline([[0,P[0].ty+ri(-6,6)],pt(P[0]),pt(P[1]),pt(P[2]),[W-1,P[2].ty+ri(-6,6)]],4,1,.15);
  polyline([[Math.round(W*.5),0],pt(P[4]),pt(P[1])],4,1,.15);polyline([[Math.round(W*.5),H-1],pt(P[3]),pt(P[1])],4,1,.15);
  polyline([[Math.round(W*.16),0],pt(P[0])],3,1,.15);polyline([[Math.round(W*.86),0],pt(P[2])],3,1,.15);
  polyline([[Math.round(W*.14),H-1],pt(P[0])],3,1,.15);polyline([[Math.round(W*.84),H-1],pt(P[2])],3,1,.15);
  polyline([pt(P[3]),pt(P[0])],3,1,.18);polyline([pt(P[4]),pt(P[2])],3,1,.18);polyline([pt(P[4]),[W*.38,H*.2],pt(P[0])],3,1,.18);polyline([pt(P[3]),[W*.62,H*.8],pt(P[2])],3,1,.18);}
  polyline([[6,9],[W-7,9]],3,1,.02);polyline([[6,H-10],[W-7,H-10]],3,1,.02);
  if(!BIG)for(const p of P){const n={town:7,village:5,depot:4,farm:2,chapel:4}[p.kind];
    for(let k=0;k<n;k++){const a=ri(0,3)*Math.PI/2+rr(-.3,.3),o=rr(2,10),oa=rr(0,6.28),sx=p.tx+Math.cos(oa)*o,sy=p.ty+Math.sin(oa)*o,L=rr(10,26),ex=sx+Math.cos(a)*L,ey=sy+Math.sin(a)*L;
      polyline([[sx,sy],[ex,ey]],3,1,.05);if(rand()<.5){const m=rr(.4,.8),b2=a+(rand()<.5?1:-1)*Math.PI/2,bx=sx+(ex-sx)*m,by=sy+(ey-sy)*m,L2=rr(8,16);polyline([[bx,by],[bx+Math.cos(b2)*L2,by+Math.sin(b2)*L2]],3,1,.05)}}}
  for(let k=0;k<10*AF;k++){let s;do{s=ri(0,N-1)}while(ground[s]!==1);const sx=s%W,sy=(s/W)|0,a=rr(0,6.28),L=rr(20,45);polyline([[sx,sy],[clamp(sx+Math.cos(a)*L,2,W-3),clamp(sy+Math.sin(a)*L,16,H-17)]],2,8,.3)}
  for(let i=0;i<N;i++){const x=i%W,y=(i/W)|0;if(ground[i]===1||ground[i]===9||ground[i]===8)continue;
    if(distP[i]<6.5){const k=P[nearP[i]].kind;ground[i]=k==='town'||k==='chapel'?3:k==='depot'?5:k==='village'?4:0;continue}
    if(distP[i]<28&&((x>0&&ground[i-1]===1)||(x<W-1&&ground[i+1]===1)||ground[i-W]===1||ground[i+W]===1)){ground[i]=2;continue}
    if(inBase(y)){ground[i]=rand()<.5?5:0;continue}
    if(distP[i]>28){const n=nz2(x,y);if(n>(BIG?.24:.32))ground[i]=7;else if(n<-.22)ground[i]=6}}
  villages();countryside();bases();landmarks();
  for(let i=0;i<N;i++){if(obst[i]||bld[i]>=0)continue;const x=i%W,y=(i/W)|0,g=ground[i];
    if(g===7&&rand()<.3&&!nearBld(x,y,1))obst[i]=O_TREE;
    else if((g===0||g===4)&&rand()<(distP[i]<28?.012:.02)&&!nearBld(x,y,1))obst[i]=O_TREE;
    else if(g===6&&rand()<.55){let edge=false;for(const d of[1,-1,W,-W]){const j=i+d;if(j>=0&&j<N&&ground[j]!==6&&ground[j]!==1&&ground[j]!==9&&ground[j]!==8)edge=true}if(edge)obst[i]=O_HEDGE}
    else if((g===0||g===2)&&distP[i]<30&&rand()<.012)obst[i]=O_RUBBLE;
    else if(g!==9&&g!==1&&(ground[i-1]===9||ground[i+1]===9)&&rand()<.12)obst[i]=O_TREE}
  for(let k=0;k<400*AF&&wrecks.length<45*AF;k++){const i=ri(0,N-1);if(ground[i]!==1)continue;const x=i%W,y=(i/W)|0,hz=ground[i-2]===1&&ground[i+2]===1;placeWreck(x,y,hz?3:2,hz?2:3,1)}
  return finalize()}
function placeWreck(x,y,w,h,onRoad){for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++){const i=yy*W+xx;if(xx<0||yy<0||xx>=W||yy>=H||obst[i]||bld[i]>=0||(onRoad&&ground[i]!==1)||ground[i]===9)return}
  for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)obst[yy*W+xx]=O_WRECK;wrecks.push({x,y,w,h,col:pick(['#3b2a22','#4a3b30','#33302c','#4b3326','#3a3d3a'])})}
function nearBld(x,y,r){for(let yy=y-r;yy<=y+r;yy++)for(let xx=x-r;xx<=x+r;xx++){if(xx<0||yy<0||xx>=W||yy>=H)continue;if(bld[yy*W+xx]>=0)return true}return false}
function okRect(r,m){
  for(let yy=r.y-m;yy<r.y+r.h+m;yy++)for(let xx=r.x-m;xx<r.x+r.w+m;xx++){if(xx<0||yy<0||xx>=W||yy>=H)return false;const i=yy*W+xx;if(bld[i]>=0||obst[i])return false;
    const near=xx>=r.x-1&&xx<=r.x+r.w&&yy>=r.y-1&&yy<=r.y+r.h;if(near&&(ground[i]===1||ground[i]===9))return false;
    if(xx>=r.x&&xx<r.x+r.w&&yy>=r.y&&yy<r.y+r.h&&(ground[i]===3||ground[i]===8||inBase(yy)!==inBase(r.y)))return false}return true}
function overlap(a,b){return a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h}
function mkWing(A,fl){const side=ri(0,3),dep=ri(4,7);
  if(side<2){const L=ri(5,Math.min(A.w,10));if(L<5)return null;const x=ri(A.x,A.x+A.w-L);return{x,y:side===0?A.y+A.h-1:A.y-dep+1,w:L,h:dep,fl:ri(1,fl),side}}
  const L=ri(5,Math.min(A.h,10));if(L<5)return null;const y=ri(A.y,A.y+A.h-L);return{x:side===2?A.x+A.w-1:A.x-dep+1,y,w:dep,h:L,fl:ri(1,fl),side}}
function pickFloors(fw){const r=rand();return r<fw[0]?1:r<fw[0]+fw[1]?2:3}
function tryBuild(A,o){if(!okRect(A,o.margin))return null;const rects=[A];
  for(let k=0;k<2;k++)if(rand()<(k?o.wings*.4:o.wings)){const wg=mkWing(A,A.fl);if(wg&&okRect(wg,1)&&!rects.slice(1).some(r=>overlap(r,wg)))rects.push(wg)}
  return makeBuilding(rects,o)}
function placeNearRoad(r0,o,P){const rx=r0%W,ry=(r0/W)|0,w=ri(o.w[0],o.w[1]),h=ri(o.h[0],o.h[1]),d=ri(0,3),gap=ri(1,2);let x,y;
  if(d===0){x=rx+1+gap;y=ry-ri(0,h-1)}else if(d===1){x=rx-gap-w;y=ry-ri(0,h-1)}else if(d===2){y=ry+1+gap;x=rx-ri(0,w-1)}else{y=ry-gap-h;x=rx-ri(0,w-1)}
  if(P&&hyp(x+w/2-P.tx,y+h/2-P.ty)<8)return null;return tryBuild({x,y,w,h,fl:pickFloors(o.fw)},o)}
const BK={
  tower:{kind:'shop',w:[8,12],h:[8,11],fw:[0,.35,.65],wings:.3,margin:1,roof:.9},
  shop:{kind:'shop',w:[9,14],h:[8,12],fw:[.3,.45,.25],wings:.35,margin:1,roof:.75},
  smallshop:{kind:'shop',w:[8,11],h:[7,9],fw:[.5,.45,.05],wings:.3,margin:1,roof:.6},
  house:{kind:'house',w:[7,11],h:[6,9],fw:[.75,.22,.03],wings:.55,margin:1},
  warehouse:{kind:'warehouse',w:[13,20],h:[9,14],fw:[1,0,0],wings:.2,margin:2,roof:.8,splitDepth:1,doors:3,winP:.12},
  shed:{kind:'shed',w:[6,8],h:[5,7],fw:[1,0,0],wings:.2,margin:2,roof:.5,splitDepth:0},
  barn:{kind:'barn',w:[11,15],h:[8,10],fw:[1,0,0],wings:0,margin:2,splitDepth:0,doors:2,winP:.1},
  farmhouse:{kind:'house',w:[8,11],h:[7,9],fw:[.6,.4,0],wings:.7,margin:3},
  ruin:{kind:'ruin',ruin:true,w:[7,12],h:[6,10],fw:[.6,.35,.05],wings:.4,margin:2}};
function villages(){
  const roadT=[];for(let i=0;i<N;i++)if(ground[i]===1&&distP[i]<34&&!inBase((i/W)|0))roadT.push(i);
  const cnt=points.map(()=>0),cap={town:BIG?54:34,village:22,depot:14,farm:9,chapel:14};
  // the valley's town centre goes first: packed blocks with two-tile alleys, the tallest buildings on the map nearest the square
  // one landmark per valley: the biggest building on the map, a short walk from the square
  if(BIG){const L=pick([{name:'Ashford Grand Hotel',kind:'hotel',w:[22,26],h:[13,15],fl:3,splitDepth:3,doors:4,winP:.55},{name:"St. Brendan's School",kind:'school',w:[26,30],h:[14,16],fl:2,splitDepth:2,doors:5,winP:.6},{name:'Meridian Office Block',kind:'office',w:[20,24],h:[14,16],fl:3,splitDepth:2,doors:3,winP:.7}]),P=points[1];
    const sp=[];for(let dy=-32;dy<=32;dy++)for(let dx=-32;dx<=32;dx++){const d=hyp(dx,dy);if(d>=9&&d<=32)sp.push([dx,dy,d+rr(0,4)])}sp.sort((p,q)=>p[2]-q[2]);
    for(const[dx,dy]of sp){const w=ri(L.w[0],L.w[1]),h=ri(L.h[0],L.h[1]),b=tryBuild({x:P.tx+dx-(dx<0?w:0),y:P.ty+dy-(dy<0?h:0),w,h,fl:L.fl},{...L,wings:.5,margin:2,roof:1});if(b){b.name=L.name;cnt[1]++;break}}}
  if(BIG){const P=points[1],spots=[];for(let dy=-34;dy<=34;dy++)for(let dx=-34;dx<=34;dx++){const d=hyp(dx,dy);if(d>=7&&d<=34)spots.push([dx,dy,d+rr(0,3)])}spots.sort((p,q)=>p[2]-q[2]);
    for(const[dx,dy,d]of spots){if(cnt[1]>=cap.town)break;const o=d<20?BK.tower:BK.shop,w=ri(o.w[0],o.w[1]),h=ri(o.h[0],o.h[1]),x=P.tx+dx-(dx<0?w:0),y=P.ty+dy-(dy<0?h:0);
      if(tryBuild({x,y,w,h,fl:pickFloors(o.fw)},{...o,margin:2}))cnt[1]++}}
  for(let a=0;a<40000;a++){const r0=pick(roadT),P=points[nearP[r0]],dp=distP[r0];if(cnt[P.id]>=cap[P.kind])continue;let o;
    if(P.kind==='town')o=BIG&&dp<17?BK.tower:dp<(BIG?24:18)?BK.shop:BK.house;else if(P.kind==='village')o=dp<9&&rand()<.4?BK.smallshop:BK.house;
    else if(P.kind==='depot')o=dp<22&&rand()<.6?BK.warehouse:rand()<.5?BK.shed:BK.house;else if(P.kind==='farm')o=rand()<.45?BK.barn:BK.farmhouse;else o=rand()<.75?BK.ruin:BK.house;
    if(placeNearRoad(r0,o,P))cnt[P.id]++}}
function countryside(){let n=0;
  for(let a=0;a<5000*AF&&n<(BIG?26:40)*AF;a++){const x=ri(4,W-16),y=ri(18,H-30),i=y*W+x;if(distP[i]<36||ground[i]===7||ground[i]===9)continue;const o=pick([BK.farmhouse,BK.farmhouse,BK.barn,BK.ruin,BK.shed]);
    const A={x,y,w:ri(o.w[0],o.w[1]),h:ri(o.h[0],o.h[1]),fl:pickFloors(o.fw)};if(tryBuild(A,{...o,margin:3}))n++}}
function addContainers(x0,y0,x1,y1,n){let cnt=0;
  for(let a=0;a<n*20&&cnt<n;a++){const hz=rand()<.6,w=hz?5:2,h=hz?2:5,x=ri(x0,x1-w),y=ri(y0,y1-h);let ok=true;
    for(let yy=y-2;yy<=y+h+1&&ok;yy++)for(let xx=x-2;xx<=x+w+1&&ok;xx++){const i=yy*W+xx;if(xx<0||yy<0||xx>=W||yy>=H||ground[i]===1||ground[i]===9||obst[i]||bld[i]>=0)ok=false}
    if(!ok)continue;for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)obst[yy*W+xx]=O_CONT;containers.push({x,y,w,h,col:pick(['#7a3d22','#2f5560','#5b5f52','#8a6a2a','#4a3a5a','#6b2b24'])});cnt++}}
function bases(){for(const[y0,y1]of[RED_Y,BLUE_Y]){addContainers(4,y0,W-5,y1,Math.round(16*Math.sqrt(AF)));let s=0;for(let a=0;a<200&&s<5;a++)if(tryBuild({x:ri(6,W-14),y:ri(y0+1,y1-7),w:ri(6,8),h:ri(5,6),fl:1},BK.shed))s++;
  const ly=y0===RED_Y[0]?y1+1:y0-1;for(let k=0;k<18;k++){const len=ri(3,6),x=ri(4,W-len-5);for(let xx=x;xx<x+len;xx++){const i=ly*W+xx;if(ground[i]!==1&&!obst[i]&&bld[i]<0)obst[i]=O_SAND}}}}
function landmarks(){
  for(const p of points){
    for(let a=0;a<6.28;a+=.08){const m=(a/(Math.PI/2))%1;if(m<.25||m>.75)continue;const x=Math.round(p.tx+Math.cos(a)*5),y=Math.round(p.ty+Math.sin(a)*5),i=y*W+x;if(!obst[i]&&bld[i]<0&&ground[i]!==9){obst[i]=O_SAND;ringMark[i]=1}}
    if(p.kind==='town'){for(let y=p.ty-1;y<=p.ty;y++)for(let x=p.tx-1;x<=p.tx;x++)if(ground[y*W+x]!==1)obst[y*W+x]=O_CONT;containers.push({x:p.tx-1,y:p.ty-1,w:2,h:2,monument:true})}
    else if(p.kind==='depot')addContainers(p.tx-14,p.ty-14,p.tx+14,p.ty+14,6);
    else if(p.kind==='farm'){for(let k=0;k<8;k++){const i=(p.ty+ri(-4,4))*W+p.tx+ri(-4,4);if(!obst[i]&&ground[i]!==1)obst[i]=O_RUBBLE}}
    else if(p.kind==='chapel'){for(let a=0;a<60;a++){const x=p.tx+ri(-16,6),y=p.ty+ri(-14,6);if(tryBuild({x,y,w:12,h:9,fl:2},{kind:'church',margin:1,roof:1,splitDepth:1,doors:2,winP:.4,wings:.5,fw:[0,1,0]}))break}}
    else{const i=p.ty*W+p.tx;if(ground[i]!==1)obst[i]=O_RUBBLE}}}
function makeBuilding(rects,o){
  const id=buildings.length,A=rects[0];let bx=1e9,by=1e9,ex=0,ey=0;for(const r of rects){bx=Math.min(bx,r.x);by=Math.min(by,r.y);ex=Math.max(ex,r.x+r.w);ey=Math.max(ey,r.y+r.h)}
  const b={id,rects,floors:A.fl,bx,by,bw:ex-bx,bh:ey-by,roof:ri(0,3),mat:o.kind==='warehouse'||o.kind==='barn'?1:rand()<.5?0:1,kind:o.kind,ruin:!!o.ruin,doors:[[],[],[],[]],spots:[[],[],[],[]],win:[[],[],[],[]],viewF:null,roofLv:0,roofSpots:null};buildings.push(b);
  for(const r of rects)for(let f=0;f<r.fl;f++)for(let yy=r.y;yy<r.y+r.h;yy++)for(let xx=r.x;xx<r.x+r.w;xx++){const i=yy*W+xx;bld[i]=id;if(cell[f][i]!==C_WALL)cell[f][i]=C_FLOOR}
  for(const r of rects)for(let f=0;f<r.fl;f++)for(let yy=r.y;yy<r.y+r.h;yy++)for(let xx=r.x;xx<r.x+r.w;xx++)if(xx===r.x||yy===r.y||xx===r.x+r.w-1||yy===r.y+r.h-1)cell[f][yy*W+xx]=C_WALL;
  const access=rand()<(o.roof||0)&&A.fl<NF;
  if(A.fl>1||access){const[sx,sy]=pick([[A.x+1,A.y+1],[A.x+A.w-3,A.y+1],[A.x+1,A.y+A.h-2],[A.x+A.w-3,A.y+A.h-2]]);
    for(let f=0;f<A.fl;f++){cell[f][sy*W+sx]=C_STAIR;if(A.fl>1)cell[f][sy*W+sx+1]=C_STAIR}
    if(access){b.roofLv=A.fl;for(let yy=A.y;yy<A.y+A.h;yy++)for(let xx=A.x;xx<A.x+A.w;xx++)cell[A.fl][yy*W+xx]=C_ROOF;cell[A.fl][sy*W+sx]=C_STAIR;b.hatch=sy*W+sx}}
  const sd=o.splitDepth??2;for(const r of rects)for(let f=0;f<r.fl;f++)split(f,r.x+1,r.y+1,r.x+r.w-2,r.y+r.h-2,0,sd);
  for(const r of rects.slice(1))for(let f=0;f<r.fl;f++){const c=[];
    if(r.side<2){const y=r.side===0?r.y:r.y+r.h-1;for(let x=r.x+1;x<r.x+r.w-1;x++)if(isWalk(f,y*W+x-W)&&isWalk(f,y*W+x+W))c.push(y*W+x)}
    else{const x=r.side===2?r.x:r.x+r.w-1;for(let y=r.y+1;y<r.y+r.h-1;y++)if(isWalk(f,y*W+x-1)&&isWalk(f,y*W+x+1))c.push(y*W+x)}
    if(c.length)cell[f][pick(c)]=C_DOOR}
  const isOut=(f,j)=>j<0||j>=N||bld[j]!==id||cell[f][j]===C_NONE||cell[f][j]===C_ROOF;
  const cands=f=>{const out=[];for(let yy=by;yy<ey;yy++)for(let xx=bx;xx<ex;xx++){const i=yy*W+xx;if(bld[i]!==id||cell[f][i]!==C_WALL)continue;
    for(const[d,p]of[[1,W],[-1,W],[W,1],[-W,1]]){if(isOut(f,i+d)&&isWalk(f,i-d)&&isWallish(f,i+p)&&isWallish(f,i-p))out.push([i,d])}}return out};
  // every house gets a front door facing the nearest street and a back door on the far side
  // (doors are placed before windows, so a small house's only spare wall still gets its back door)
  const ext=shuffle(cands(0)),okD=([i,d])=>{const j=i+d;return bld[j]<0&&obst[j]!==O_CONT&&obst[j]!==O_TREE&&obst[j]!==O_WRECK&&ground[j]!==9&&!hasDoorNear(0,i)};
  const mkD=([i,d])=>{cell[0][i]=C_DOOR;if(obst[i+d])obst[i+d]=0},road=([i,d])=>{for(let k=1;k<10;k++){const j=i+d*k;if(j<0||j>=N)break;if(ground[j]===1)return k}return 10};
  const vs=ext.filter(okD).sort((p,q)=>road(p)-road(q)),front=vs[0]||ext.find(([i,d])=>bld[i+d]<0);
  if(front){mkD(front);const fd=front[1],free=c=>!hasDoorNear(0,c[0]);
    const back=vs.find(c=>c[1]===-fd&&free(c))||ext.find(c=>c[1]===-fd&&bld[c[0]+c[1]]<0&&ground[c[0]+c[1]]!==9&&obst[c[0]+c[1]]!==O_CONT&&obst[c[0]+c[1]]!==O_WRECK&&free(c))||vs.find(c=>c[1]!==fd&&free(c));if(back)mkD(back);
    let extra=(o.doors||0)-2;for(const c of vs){if(extra<=0)break;if(!free(c))continue;mkD(c);extra--}}
  const wp=o.winP??.32;for(let f=0;f<A.fl;f++)for(const[i]of cands(f))if(cell[f][i]===C_WALL&&rand()<(f?wp+.1:wp))cell[f][i]=C_WIN;
  if(b.ruin){b.holes=[];for(let f=0;f<A.fl;f++)for(const[i]of cands(f))if(cell[f][i]!==C_DOOR&&rand()<.13){cell[f][i]=C_FLOOR;b.holes.push([f,i])}}
  return b}
const isWalk=(f,i)=>i>=0&&i<N&&(cell[f][i]===C_FLOOR||cell[f][i]===C_STAIR);
const isWallish=(f,i)=>i>=0&&i<N&&(cell[f][i]===C_WALL||cell[f][i]===C_WIN||cell[f][i]===C_DOOR);
function hasDoorNear(f,i){for(const d of[0,1,-1,W,-W,W+1,W-1,-W+1,-W-1])if(cell[f][i+d]===C_DOOR)return true;return false}
function split(f,x0,y0,x1,y1,d,maxD){
  const w=x1-x0+1,h=y1-y0+1;if(d>=maxD||(w<7&&h<7))return;const vert=w>=7&&(h<7||w>h||(w===h&&rand()<.5));
  for(let t=0;t<4;t++){
    if(vert){const sx=ri(x0+3,x1-3);let ok=cell[f][(y0-1)*W+sx]===C_WALL&&cell[f][(y1+1)*W+sx]===C_WALL;for(let yy=y0;yy<=y1&&ok;yy++)if(cell[f][yy*W+sx]!==C_FLOOR)ok=false;if(!ok)continue;
      for(let yy=y0;yy<=y1;yy++)cell[f][yy*W+sx]=C_WALL;cell[f][ri(y0,y1)*W+sx]=C_DOOR;split(f,x0,y0,sx-1,y1,d+1,maxD);split(f,sx+1,y0,x1,y1,d+1,maxD);return}
    else{const sy=ri(y0+3,y1-3);let ok=cell[f][sy*W+x0-1]===C_WALL&&cell[f][sy*W+x1+1]===C_WALL;for(let xx=x0;xx<=x1&&ok;xx++)if(cell[f][sy*W+xx]!==C_FLOOR)ok=false;if(!ok)continue;
      for(let xx=x0;xx<=x1;xx++)cell[f][sy*W+xx]=C_WALL;cell[f][sy*W+ri(x0,x1)]=C_DOOR;split(f,x0,y0,x1,sy-1,d+1,maxD);split(f,x0,sy+1,x1,y1,d+1,maxD);return}}}
function finalize(){
  for(let i=0;i<N;i++)for(let f=NF-1;f>=0;f--)if(bld[i]>=0&&cell[f][i]){tileTop[i]=f;break}
  for(let f=0;f<NF;f++)for(let i=0;i<N;i++){
    if(f===0&&bld[i]<0){const o=obst[i];cost[f][i]=o===0?(ground[i]===9?5:1):(o===O_SAND||o===O_FENCE||o===O_RUBBLE||o===O_HEDGE)?4:0}
    else{const c=cell[f][i];cost[f][i]=(c===C_FLOOR||c===C_STAIR||c===C_ROOF)?1:c===C_DOOR?2:0}}
  const B=points[1];let s0=-1;for(let r=0;r<30&&s0<0;r++)for(let dy=-r;dy<=r&&s0<0;dy++)for(let dx=-r;dx<=r&&s0<0;dx++){const i=(B.ty+dy)*W+B.tx+dx;if(ground[i]===1&&cost[0][i]===1)s0=i}
  const reach=new Uint8Array(N*NF),q=new Int32Array(N*NF);let qh=0,qt=0;q[qt++]=s0;reach[s0]=1;
  while(qh<qt){const n=q[qh++],f=(n/N)|0,i=n-f*N,x=i%W;
    for(const d of[1,-1,W,-W]){if((d===1&&x===W-1)||(d===-1&&x===0))continue;const j=i+d;if(j<0||j>=N||!cost[f][j]||reach[f*N+j])continue;reach[f*N+j]=1;q[qt++]=f*N+j}
    if(cell[f][i]===C_STAIR)for(const g of[f+1,f-1])if(g>=0&&g<NF&&cell[g][i]===C_STAIR&&!reach[g*N+i]){reach[g*N+i]=1;q[qt++]=g*N+i}}
  for(let f=0;f<NF;f++)for(let i=0;i<N;i++)if(!reach[f*N+i])cost[f][i]=0;
  const free=i=>bld[i]<0&&!obst[i]&&cost[0][i]&&ground[i]!==9;
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;let ok=free(i)||(ground[i]===1&&!obst[i]);for(let dy=-1;dy<=1&&ok;dy++)for(let dx=-1;dx<=1&&ok;dx++){const j=i+dy*W+dx;if(!(free(j)||(ground[j]===1&&!obst[j])))ok=false}vpass[i]=ok?1:0}
  // drivable network grows out from the blue base road (the centre can sit inside its sandbag ring)
  const v0=nearV(W/2*T,(H-9.5)*T),sv=new Uint8Array(N),qv=[v0];sv[v0]=1;for(let h=0;h<qv.length;h++){const i=qv[h];for(const n of[1,-1,W,-W]){const j=i+n;if(j>=0&&j<N&&!sv[j]&&vpass[j]){sv[j]=1;qv.push(j)}}}
  for(let i=0;i<N;i++)if(!sv[i])vpass[i]=0;
  for(const b of buildings){for(let f=0;f<b.floors;f++)for(let yy=b.by;yy<b.by+b.bh;yy++)for(let xx=b.bx;xx<b.bx+b.bw;xx++){const i=yy*W+xx;if(bld[i]!==b.id)continue;const c=cell[f][i];
      if(c===C_FLOOR&&cost[f][i]){b.spots[f].push(i);if(cell[f][i-1]===C_WIN||cell[f][i+1]===C_WIN||cell[f][i-W]===C_WIN||cell[f][i+W]===C_WIN)b.win[f].push(i)}
      if(c===C_DOOR){b.doors[f].push(i);const ext=bld[i-1]!==b.id||bld[i+1]!==b.id||bld[i-W]!==b.id||bld[i+W]!==b.id;door[f][i]=rand()<(ext?.2:.45)?1:0}}
    if(b.roofLv){const A=b.rects[0],L=b.roofLv;b.roofSpots=[];for(let yy=A.y;yy<A.y+A.h;yy++)for(let xx=A.x;xx<A.x+A.w;xx++){const i=yy*W+xx;if(cell[L][i]===C_ROOF&&cost[L][i]&&(xx===A.x||yy===A.y||xx===A.x+A.w-1||yy===A.y+A.h-1))b.roofSpots.push(i)}if(!b.roofSpots.length)b.roofSpots=null}}
  return s0}

// ================= SIGHT =================
function blocksSight(f,i){if(bld[i]>=0){const c=cell[f][i];return c===C_WALL||(c===C_DOOR&&!door[f][i])}return f===0&&obst[i]===O_CONT}
function los(x0,y0,x1,y1,f){
  let tx=Math.floor(x0/T),ty=Math.floor(y0/T);const ex=Math.floor(x1/T),ey=Math.floor(y1/T),dx=x1-x0,dy=y1-y0,sx=dx>0?1:-1,sy=dy>0?1:-1;
  const tdx=dx?Math.abs(T/dx):1e9,tdy=dy?Math.abs(T/dy):1e9;let tmx=dx?((sx>0?(tx+1)*T-x0:x0-tx*T)/Math.abs(dx)):1e9,tmy=dy?((sy>0?(ty+1)*T-y0:y0-ty*T)/Math.abs(dy)):1e9;
  let n=Math.abs(ex-tx)+Math.abs(ey-ty);
  while(n-->0){if(tmx<tmy){tmx+=tdx;tx+=sx}else{tmy+=tdy;ty+=sy}if(tx===ex&&ty===ey)return true;if(tx<0||ty<0||tx>=W||ty>=H)return false;if(blocksSight(f,ty*W+tx))return false}
  return true}
const smokes=[];
function smokeR(s){const age=now-s.t0;return age<0?0:Math.min(1,age/2)*3.3*T*(age>s.life-6?Math.max(.2,(s.life-age)/6):1)}
function popSmoke(x,y,f){smokes.push({x,y,f,t0:now,life:26,seed:rand()*100});sfx('smoke',x,y)}
// a sight line through a thick part of a cloud is blocked (point blank still works)
function smokeBlocks(ax,ay,bx,by){if(!smokes.length)return false;const lx=bx-ax,ly=by-ay,L2=lx*lx+ly*ly;if(L2<(2*T)**2)return false;
  for(const s of smokes){const r=smokeR(s)*.85;if(r<T)continue;const t=clamp(((s.x-ax)*lx+(s.y-ay)*ly)/L2,0,1);if(hyp(ax+lx*t-s.x,ay+ly*t-s.y)<r)return true}return false}
function smokeNear(x,y,r){return smokes.some(s=>smokeR(s)>1.5*T&&hyp(s.x-x,s.y-y)<r)}
// throw it between us and them
function throwSmoke(u,x,y,why){if(!(u.smokes>0)||now<(u.smokeCD||0)||u.f!==0)return false;u.smokes--;u.smokeCD=now+8;throwNade(u,'smoke',x,y);bark(u,pick(['Popping smoke!','Smoke out!','Smoke — move under it!']),1);if(why)u.thought=why;return true}
function canSee(a,b){if((a.f||0)===0&&(b.f||0)===0&&smokeBlocks(a.x,a.y,b.x,b.y))return false;if(a.f===b.f)return los(a.x,a.y,b.x,b.y,a.f);const hi=a.f>b.f?a:b,lo=a.f>b.f?b:a,li=tileOf(lo.x,lo.y);if(bld[li]>=0&&cell[lo.f][li]!==C_ROOF)return false;return los(hi.x,hi.y,lo.x,lo.y,hi.f)}
function rayEnd(x0,y0,x1,y1,f){const d=hyp(x1-x0,y1-y0),n=Math.ceil(d/5);let px=x0,py=y0;const st=tileOf(x0,y0);
  for(let k=1;k<=n;k++){const x=x0+(x1-x0)*k/n,y=y0+(y1-y0)*k/n,i=tileOf(x,y);if(i!==st&&blocksSight(f,i))return{x:px,y:py,hit:true};px=x;py=y}return{x:x1,y:y1,hit:false}}
let covName='';
// tiles a vehicle body sits on, refreshed every tick: soldiers can hide behind trucks, medevacs and tanks
const vehCov=new Uint8Array(N),vehCovT=[],VCOVN=['','a truck','a tank','the medevac','a gun truck'];
function vehCoverTick(){for(const i of vehCovT)vehCov[i]=0;vehCovT.length=0;
  for(const v of vehicles){if(!v.alive||v.type==='turret')continue;const k=v.type==='tank'?2:v.type==='medic'?3:v.type==='gun'?4:1,ca=Math.cos(v.ang),sa=Math.sin(v.ang),L=v.type==='tank'?1:.7;
    for(const o of[-L,0,L]){const i=tileOf(v.x+ca*o*T,v.y+sa*o*T);if(!vehCov[i]){vehCov[i]=k;vehCovT.push(i)}}}}
function coverAt(f,i,sx,sy,px,py){
  const a=Math.atan2(sy-py,sx-px),j=tileOf(px+Math.cos(a)*T*.95,py+Math.sin(a)*T*.95);covName='open ground';if(j===i)return 0;
  if(cell[f][i]===C_ROOF){if(cell[f][j]!==C_ROOF&&cell[f][j]!==C_STAIR){covName='the roof edge';return .5}covName='an open roof';return 0}
  if(bld[j]>=0&&cell[f][j]){const c=cell[f][j];if(c===C_WIN){covName='a window frame';return .55}if(c===C_WALL){covName='a wall corner';return .7}if(c===C_DOOR&&!door[f][j]){covName='a doorway';return .5}covName='a room';return 0}
  if(f>0)return 0;const o=obst[j];
  if(!o&&vehCov[j]){covName=VCOVN[vehCov[j]];return .6}
  if(o===O_SAND){covName='sandbags';return .62}if(o===O_WRECK){covName='a burnt-out car';return .62}if(o===O_CONT){covName='a shipping container';return .75}
  if(o===O_RUBBLE){covName='a rubble pile';return .45}if(o===O_HEDGE){covName='a hedgerow';return .35}if(o===O_FENCE){covName='a fence';return .2}if(o===O_TREE){covName='a tree';return .35}return 0}
const coverOf=(t,sx,sy)=>{const i=tileOf(t.x,t.y),c=coverAt(t.f,i,sx,sy,t.x,t.y),st=structAt.get(t.f*N+i);if(st&&st.kind==='hole'&&c<.72){covName='a foxhole';return .72}return c};

// ================= PATHFINDING =================
const NN=N*NF,HS=700000,gS=new Float32Array(NN),came=new Int32Array(NN),seen=new Uint32Array(NN),shut=new Uint32Array(NN),hN=new Int32Array(HS),hF=new Float32Array(HS);
let stampV=0,hLen=0,gxG=0,gyG=0,gfG=0;
function hpush(n,f){if(hLen>=HS)return;let i=hLen++;while(i>0){const p=(i-1)>>1;if(hF[p]<=f)break;hN[i]=hN[p];hF[i]=hF[p];i=p}hN[i]=n;hF[i]=f}
function hpop(){const top=hN[0],n=hN[--hLen],f=hF[hLen];let i=0;while(true){let l=2*i+1;if(l>=hLen)break;const r=l+1;if(r<hLen&&hF[r]<hF[l])l=r;if(hF[l]>=f)break;hN[i]=hN[l];hF[i]=hF[l];i=l}hN[i]=n;hF[i]=f;return top}
function hfun(n){const f=(n/N)|0,i=n-f*N,x=i%W,y=(i/W)|0,dx=Math.abs(x-gxG),dy=Math.abs(y-gyG);return((dx>dy?dx+.414*dy:dy+.414*dx)+Math.abs(f-gfG)*3)*1.3}
function relax(n,m,c){if(shut[m]===stampV)return;const ng=gS[n]+c;if(seen[m]!==stampV||ng<gS[m]){seen[m]=stampV;gS[m]=ng;came[m]=n;hpush(m,ng+hfun(m))}}
const DX=[1,-1,0,0,1,1,-1,-1],DY=[0,0,1,-1,1,-1,1,-1],DC=[1,1,1,1,1.414,1.414,1.414,1.414];
function astar(s,g,veh,maxIt=25000){
  if(s===g)return[s];stampV++;hLen=0;gfG=(g/N)|0;const gi=g-gfG*N;gxG=gi%W;gyG=(gi/W)|0;
  seen[s]=stampV;gS[s]=0;came[s]=-1;hpush(s,hfun(s));let it=0;
  while(hLen>0){const n=hpop();if(n===g){const p=[];let c=n;while(c!==-1){p.push(c);c=came[c]}return p.reverse()}
    if(shut[n]===stampV)continue;shut[n]=stampV;if(++it>maxIt)return null;
    const f=(n/N)|0,i=n-f*N,x=i%W,y=(i/W)|0,base=f*N,cs=cost[f];
    for(let k=0;k<8;k++){const nx=x+DX[k],ny=y+DY[k];if(nx<0||ny<0||nx>=W||ny>=H)continue;const ni=ny*W+nx,c=veh?vpass[ni]:cs[ni];if(!c)continue;
      if(k>=4){const a=y*W+nx,b=ny*W+x;if(veh?(!vpass[a]||!vpass[b]):(!cs[a]||!cs[b]))continue;if(!veh&&(cell[f][ni]===C_DOOR||cell[f][i]===C_DOOR||cell[f][a]===C_DOOR||cell[f][b]===C_DOOR))continue}
      relax(n,base+ni,DC[k]*c)}
    if(!veh&&cell[f][i]===C_STAIR){if(f+1<NF&&cell[f+1][i]===C_STAIR)relax(n,n+N,2);if(f>0&&cell[f-1][i]===C_STAIR)relax(n,n-N,2)}}
  return null}
function nearW(f,wx,wy,R=10){const cx=clamp(Math.floor(wx/T),0,W-1),cy=clamp(Math.floor(wy/T),0,H-1);
  for(let r=0;r<=R;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(Math.abs(dx)!==r&&Math.abs(dy)!==r)continue;const x=cx+dx,y=cy+dy;if(x<0||y<0||x>=W||y>=H)continue;const i=y*W+x;if(cost[f][i]&&cost[f][i]<4)return i}
  return -1}
function nearV(wx,wy,R=24){const cx=clamp(Math.floor(wx/T),0,W-1),cy=clamp(Math.floor(wy/T),0,H-1);
  for(let r=0;r<=R;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(Math.abs(dx)!==r&&Math.abs(dy)!==r)continue;const x=cx+dx,y=cy+dy;if(x<0||y<0||x>=W||y>=H)continue;if(vpass[y*W+x])return y*W+x}return -1}
const pathQ=[];
function requestPath(e){if(!e.pathPending){e.pathPending=true;pathQ.push(e)}}
// time-budgeted so long searches never stall a frame
function processPaths(ms){const t0=performance.now();
  while(pathQ.length&&performance.now()-t0<ms){const e=pathQ.shift();e.pathPending=false;if(!e.alive)continue;
    if(e.type){if(e.dest==null)continue;e.path=astar(tileOf(e.x,e.y),e.dest,true);e.pi=1;if(!e.path)e.dest=null;continue}
    if(!e.goal)continue;e.path=astar(e.f*N+tileOf(e.x,e.y),e.goal.f*N+e.goal.i,false);e.pi=1;e.lastD=1e9;if(!e.path){e.pathFailT=now;e.goal=null;e.goalIsOrder=false}}}
function setGoal(u,f,i,isOrder){if(i<0)return;if(!isOrder)u.commitT=now+5;if(u.goal&&u.goal.f===f&&u.goal.i===i&&(u.path||u.pathPending)){u.goalIsOrder=!!isOrder;return}u.goal={f,i};u.goalIsOrder=!!isOrder;u.path=null;requestPath(u)}
function stopUnit(u){u.path=null;u.goal=null;u.goalIsOrder=false}

// ================= STATE =================
const LOOK={style:'blend',suit:'raider',gun:'hybrid',veh:'hybrid',grit:false,helm:'D'};
const isM=()=>LOOK.style==='comic'||LOOK.style==='soft'||LOOK.style==='blend';
let now=0,speed=1,gameOver=false,selSquad=null,selUnit=null,selBld=null,UID=1;
const units=[],vehicles=[],nades=[],rockets=[],strikes=[],drops=[],crates=[],particles=[],tracers=[],muzzles=[],booms=[],planes=[],corpses=[],shells=[];
const doorHold=new Map();
const BLUE_CS=['ALPHA','BRAVO','CHARLIE','DELTA','ECHO','FOXTROT','GOLF','HOTEL','INDIA','JULIET','KILO','LIMA','MIKE','NOVEMBER','OSCAR','PAPA','QUEBEC','ROMEO','SIERRA','TANGO','UNIFORM','VICTOR'];
const RED_CS=['VIPER','COBRA','JACKAL','HYENA','RAVEN','WOLF','BOAR','MANTIS','ADDER','LYNX','SHRIKE','MAMBA','GECKO','DINGO','KRAIT','OTTER','MOLE','CRANE','HERON','BADGER','STOAT','TAIPAN'];
const LAST=['Kowalski','Reyes','Okafor','Novak','Brandt','Silva','Haddad','Ivanov','Tanaka','Mbeki','Duarte','Lindqvist','Petrov','Moreau','Cruz','Weber','Nakamura','Osei','Farah','Kim','Dubois','Rossi','Hale','Voss','Marek','Quinn','Sato','Abara','Kerr','Lopez','Yilmaz','Baker','Ortiz','Varga','Holt','Grieve','Achebe','Soto','Falk','Mendes','Kaur','Novotny','Adeyemi','Berg','Castillo','Dragan','Esposito','Fischer','Garza','Horvat','Iwu','Jansen','Kovac','Laine','Mwangi','Nilsen','Ochoa','Pruitt','Rahman','Szabo','Torres','Udeh','Vance','Wolfe','Zielinski'];
const SKIN=['#c99a78','#a8735a','#7a4e36','#e0b896','#5c3a28','#b58463'];
// ranges in tiles: shooter and target share the screen at normal zoom. Accuracy is high against exposed targets, cover is what keeps people alive.
const WEP={
  rifle:{key:'rifle',n:'AR-7 Rifle',range:20,rof:.12,burst:[2,4],pause:[.7,1.5],dmg:32,acc:.5,mag:30,res:240,supp:6,spread:.05,hand:12.5,snd:'rifle'},
  smg:{key:'smg',n:'K9 SMG',range:13,rof:.075,burst:[3,6],pause:[.6,1.1],dmg:22,acc:.45,mag:32,res:256,supp:4,spread:.08,hand:10.5,snd:'smg'},
  shotgun:{key:'shotgun',n:'M-12 Shotgun',range:8,rof:.75,burst:[1,1],pause:[0,0],dmg:24,acc:.62,mag:7,res:56,supp:11,spread:.1,pellets:9,hand:11,snd:'shotgun'},
  lmg:{key:'lmg',n:'RPD-90 LMG',range:24,rof:.09,burst:[5,12],pause:[.8,1.6],dmg:30,acc:.3,mag:100,res:400,supp:12,spread:.09,hand:12,snd:'lmg'},
  marks:{key:'marks',n:'DMR-50 Sniper',range:40,rof:2.2,burst:[1,1],pause:[0,0],dmg:90,acc:.92,mag:10,res:80,supp:15,spread:.012,hand:13,snd:'marks'},
  hmg:{key:'hmg',n:'Heavy MG',range:28,rof:.11,burst:[6,12],pause:[.5,1],dmg:42,acc:.45,mag:1e9,res:0,supp:16,spread:.06,snd:'lmg'},
  coax:{key:'coax',n:'Coax MG',range:26,rof:.09,burst:[5,10],pause:[.6,1.2],dmg:28,acc:.28,mag:1e9,res:0,supp:12,spread:.09,snd:'lmg'},
  pistol:{key:'pistol',n:'P-9 Pistol',range:12,rof:.32,burst:[1,3],pause:[.5,1],dmg:24,acc:.4,mag:12,res:60,supp:3,spread:.06,hand:7,snd:'pistol'}};
const ROLE_NAME={leader:'Squad Leader',rifle:'Rifleman',smg:'SMG',shotgun:'Breacher (shotgun)',lmg:'Machine Gunner',marks:'Sniper',at:'Anti-Tank',medic:'Medic',eng:'Engineer'};
const BADGE={leader:'★',medic:'+',lmg:'MG',marks:'SN',at:'AT',shotgun:'BR'};
const SPECIALS={lmg:30,at:20,rifle:55,shotgun:15,marks:13,eng:5};
const TEAMC=[{armor:'#4b5862',cloth:'#3c4650',pack:'#353b34',helm:'#3d4a52',accent:'#3fc1c9',rgb:'63,193,201',veh:'#4f5b55'},{armor:'#5f5140',cloth:'#4b4234',pack:'#3d3a2c',helm:'#504535',accent:'#e8742a',rgb:'232,116,42',veh:'#5e5442'}];
const teams=[0,1].map(id=>({id,name:id?'VANTA':'KESTREL',points:400,kills:0,lost:0,buys:[],score:0,squads:[],intel:new Map(),heardBld:new Map(),ai:id===1,initial:0,cap:0,base:null,fwd:id?1:-1,csN:0,req:null,scoreF:0,despLvl:0}));
const SUPPORT={reinf:{n:'Reinforcements',cost:110},supply:{n:'Supply Drop',cost:100},medevac:{n:'Medevac',cost:150},mortar:{n:'Mortar',cost:260},air:{n:'Airstrike',cost:460},tank:{n:'Tank',cost:550},gun:{n:'Gun truck',cost:300}};

// ================= UNITS =================
function mkUnit(team,sq,role,x,y){
  const w=WEP[role==='leader'||role==='rifle'?'rifle':role==='at'||role==='medic'||role==='eng'?'smg':role];
  const mh=role==='lmg'?140:role==='shotgun'?115:100;
  const u={id:UID++,team,sq,role,x,y,f:0,aim:team?Math.PI/2:-Math.PI/2,mvAng:0,hp:mh,maxHp:mh,alive:true,wep:w,mag:w.mag,reserve:w.res,
    frags:rand()<.5?1:0,flashes:role==='shotgun'?3:ri(0,1),medkits:role==='medic'?6:2,smokes:role==='leader'||role==='medic'?2:rand()<.4?1:0,rockets:role==='at'?2:0,c4:role==='eng'||role==='shotgun'?1:0,mats:role==='eng'?40:0,wire:role==='medic'||role==='marks'?0:1,
    skill:rr(.75,1.15)*(role==='marks'?1.15:1),nerve:role==='lmg'?rr(1.25,1.6):rr(.75,1.35),brave:role==='shotgun'?rr(.65,1):rand(),stress:0,blind:0,skin:pick(SKIN),wounds:[],
    roofy:(role==='rifle'&&rand()<.18)||(role==='lmg'&&rand()<.35),why:'',
    path:null,pi:0,goal:null,goalIsOrder:false,pathPending:false,pathFailT:-99,moving:false,thinkT:rand()*.8,percT:rand()*.4,vis:[],target:null,
    thought:'Checking my gear. Waiting on orders.',trauma:'',traumaLvl:0,bark:null,cool:0,burst:0,reload:0,doorOp:null,healT:0,healMode:'',aidT:null,aidBy:null,panicT:0,panicKind:'',
    inVeh:null,boardV:null,name:pick(LAST),kills:0,lastKillT:-99,boost:0,lastHit:-99,lastShot:-99,lastContact:-99,lastCombat:-99,atAim:0,suppPt:null,heardAt:null,lookAng:null,
    seenT:[-99,-99],orderStamp:-1,jeepT:0,deathNote:'',down:0,draggedBy:null,dragging:null,dragDone:false,recoverT:0,recoverMax:1};
  if(role==='eng'&&rand()<.25){u.spec=true;u.mats=100} // a field engineer: builds faster, fixes faster, carries more
  units.push(u);sq.members.push(u);return u}
function spawnSquad(team,cx,cy,size=6,antiArmor,sniper,pickRoles){
  const tm=teams[team],cs=team?RED_CS:BLUE_CS,k=tm.csN++;
  const sq={id:tm.squads.length,team,name:cs[k%cs.length]+(k>=cs.length?'-2':''),members:[],leader:null,order:null,orderStamp:0,orderT:-99,playerT:-1e9,rl:{}};tm.squads.push(sq);
  const roles=pickRoles?pickRoles.slice(0,size):(antiArmor?['leader','at','at','medic','at','rifle']:['leader',now<5||rand()<.5?'medic':'rifle','rifle',sniper?'marks':'rifle',wpick(SPECIALS),wpick(SPECIALS)]).slice(0,size);
  roles.forEach((r,j)=>{const a=j/6*6.28,i=nearW(0,cx+Math.cos(a)*3*T,cy+Math.sin(a)*3*T,14);if(i>=0)mkUnit(team,sq,r,tcx(i)+rr(-3,3),tcy(i)+rr(-3,3))});
  sq.leader=sq.members[0];return sq}
const alive=team=>units.reduce((n,u)=>n+(u.alive&&u.team===team?1:0),0);
const VL={
  contact:['Contact!','Contact front!','Enemy spotted!','Movement!','Eyes on, eyes on!','Hostiles!','There — by the wall!','Got movement!','Contact, contact!','They\'re here!'],
  reload:['Reloading!','Changing mags!','Cover me, reloading!','Mag out!','Last mag!','Reloading — cover!','Dry, reloading!'],
  frag:['Frag out!','Grenade!','Fire in the hole!','Frag, frag!','Throwing!'],
  kill:['Got one!','Tango down!','He\'s down!','Scratch one!','Hit him!','Got him!','Stay down!','That\'s one!','Enemy down!'],
  supp:['Suppressing!','Keep your heads down!','Laying it on!','Eat this!','Covering fire!','Heads down, heads down!','Keep firing!'],
  cover:['Get to cover!','Moving!','Cover!','Down, down!','Get down!','Find cover!','Behind the wall!','Get off the street!'],
  hit:["I'm hit!",'Took one!','Gah—!','I\'m shot!','Hit, hit!','Argh—!'],
  spread:['Spread out!','Too bunched up!','Don\'t clump up!','Give me room!','Space out!'],
  shift:['Shifting!','Moving up!','Changing position!','New angle!','Repositioning!'],
  revive:['I got you!','Stay with me!','Hang in there!','You\'re okay, you\'re okay!','Look at me — stay awake!','Pressure, pressure!'],
  manDown:['Man down!','They got him!','NO!','He\'s hit!','Somebody get him!']};
function radioBark(u,t){bark(u,t,1);u.bark.radio=true;u.bark.life=3.2}
function bark(u,t,force){if(!force&&now-(u.barkT??-9)<6)return;u.barkT=now;u.bark={t,life:2}}
function intel(team,e){teams[team].intel.set(e.id,{x:e.x,y:e.y,f:e.f,t:now,veh:e.type||null,ref:e})}
function leaderNear(u){const l=u.sq.leader;return l&&l!==u&&l.alive&&hyp(l.x-u.x,l.y-u.y)<10*T}
const indoors=u=>{const i=tileOf(u.x,u.y);return bld[i]>=0&&cell[u.f][i]!==C_ROOF};
const atGoal=u=>u.goal&&u.f===u.goal.f&&(tileOf(u.x,u.y)===u.goal.i||(!u.path&&!u.pathPending&&hyp(u.x-tcx(u.goal.i),u.y-tcy(u.goal.i))<1.6*T));
const m15=d=>Math.round(d/T*1.5);
const PARTN={head:'head',torso:'chest',armL:'left arm',armR:'right arm',legL:'left leg',legR:'right leg'};
const openW=u=>u.wounds.filter(w=>!w.band);
const hasW=(u,p)=>u.wounds.find(w=>w.part===p);
function nearestThreat(u,R=30){let b=null,bd=R*T;for(const c of teams[u.team].intel.values()){if(now-c.t>10||!c.ref.alive)continue;const d=hyp(c.x-u.x,c.y-u.y);if(d<bd){bd=d;b=c}}return b}

// snipers see further, and anyone up on a roof sees further still
const roofSniper=u=>u.role==='marks'&&u.f>0&&onRoof(u),wRange=u=>u.wep.range*(roofSniper(u)?1.25:1);
function visionR(u){return Math.max(20,u.wep.range+2)*T*(u.role==='marks'?1.15:1)*(roofSniper(u)?1.25:u.f>0&&onRoof(u)?1.2:1)}
function visFace(u){return u.down?(u.gunAng??u.aim):u.dragging?u.aim:u.aim}
function perceive(u){
  const vis=u.vis;vis.length=0;const R=visionR(u),R2=R*R,face=visFace(u);
  // sharp in front (±57°), the edges only catch movement or muzzle flash, behind is blind past arm's reach
  for(const e of units){if(!e.alive||e.team===u.team||e.inVeh)continue;const dx=e.x-u.x,dy=e.y-u.y,d2=dx*dx+dy*dy;if(d2>R2)continue;const d=Math.sqrt(d2),loud=e.moving||now-e.lastShot<1.5;
    if(d>6*T){if(u.blind>0)continue;const off=Math.abs(angDiff(Math.atan2(dy,dx),face));if(off>1.9)continue;if(off>1&&!(loud&&d<R*.6))continue}
    if(d>16*T&&!loud&&indoors(e))continue;
    {const cs=structAt.get(e.f*N+tileOf(e.x,e.y));if(cs&&(cs.kind==='camo'||cs.camo)&&d>4*T&&now-(e.lastShot??-99)>1.5&&!e.moving)continue}
    if(d>5*T&&e.f===0&&hiddenTile(tileOf(e.x,e.y))&&(!loud||d>14*T))continue;
    if(!canSee(u,e))continue;vis.push(e);e.seenT[u.team]=now;intel(u.team,e)}
  for(const v of vehicles){if(!v.alive||v.team===u.team)continue;const dx=v.x-u.x,dy=v.y-u.y,d2=dx*dx+dy*dy;if(d2>R2*1.4)continue;if(!canSee(u,v))continue;vis.push(v);v.seenT[u.team]=now;intel(u.team,v)}
  let best=null,bs=1e18;
  const ruthless=e=>(u.id*7+e.id*13)%10<3;
  for(const e of vis){if(e.down&&now-(e.lastShot??-99)>3&&!ruthless(e))continue;if(e.type==='medic'&&!ruthless(e))continue;let d=hyp(e.x-u.x,e.y-u.y);if(e.role==='medic'&&!e.down)d+=8*T;if(e.type==='medic')d+=40*T;if((e.type==='tank'||e.type==='gun')&&!u.rockets)d+=1e6;if(e.disabled)d+=20*T;if(e.type&&u.rockets)d-=40*T;if(e.down)d+=10*T;if(d<bs){bs=d;best=e}}
  if(best&&now-u.lastContact>10){bark(u,pick(VL.contact));
    if(u===u.sq.leader)radioRL(u.sq,'contact',25,`${u.sq.name}-1: Contact, ${vis.length} hostile${vis.length>1?'s':''} near ${grid(best.x,best.y)}.`,best.x,best.y)}
  if(best)u.lastContact=now;u.target=best;
  if(vis.length>=2&&now>(u.callT||0)){u.callT=now+3;const n={};for(const e of vis){if(e.type||e.down)continue;const b=bld[tileOf(e.x,e.y)];if(b>=0&&!onRoof(e))n[b]=(n[b]||0)+1}
    for(const b in n)if(n[b]>=2){const B=buildings[b];addCall(u,'bld',(B.bx+B.bw/2)*T,(B.by+B.bh/2)*T,{b:+b,n:n[b]})}}}

function think(u){
  const vis=u.vis,tgt=u.target;
  if(u.panicT>0||u.healT>0||u.draggedBy)return;
  if(u.blind>0){u.thought="Blinded — I can't see a damn thing!";return}
  if(u.down){downThink(u);return}
  if(now-(u.shockT??-99)<4&&!u.crewOf){u.shockT=-99;if(rand()<clamp(1.05-u.nerve*.45,.25,.85)*.5*(leaderNear(u)?.6:1)){startPanic(u);return}}
  // not getting anywhere on a path for 12s: re-plan; still stuck, step out sideways
  if((u.path||u.pathPending)&&!u.inVeh){if(!u.stk||hyp(u.x-u.stk.x,u.y-u.stk.y)>1.5*T)u.stk={x:u.x,y:u.y,t:now};
    else if(now-u.stk.t>12&&now-u.lastCombat>6&&!u.dragging){const n=u.stkN=(u.stkN||0)+1;u.stk={x:u.x,y:u.y,t:now};
      if(n%2&&u.goal&&!u.pathPending){const g=u.goal,o=u.goalIsOrder;u.path=null;setGoal(u,g.f,g.i,o)}else{const i=nearW(u.f,u.x+rr(-5,5)*T,u.y+rr(-5,5)*T,6);if(i>=0){setGoal(u,u.f,i,false);u.thought='Wedged in here — squeezing out to find another way.';return}}}}
  else u.stk=null;
  if(now-(u.shotAt?.t??-99)<1&&u.stress>100&&!(u.panicT>0)&&!u.crewOf&&rand()<.07*(1.5-u.nerve)){u.trauma='rounds snapping all around me';startPanic(u);return}
  if(u.dragging){if(u.role!=='medic'&&now-(u.shotAt?.t??-99)<1){const m=u.dragging;releaseDrag(u);m.aidBy=null;u.aidT=null;u.thought=`Too hot — had to drop ${m.name}. Cover!`}else return}
  if(u.boardV){const v=u.boardV;if(!v.alive||v.task!=='wait'){u.boardV=null;u.goalIsOrder=false;u.thought='Missed the jeep. Guess I walk.'}
    else if(hyp(v.x-u.x,v.y-u.y)<2.8*T&&v.seats.length<v.cap){u.inVeh=v;v.seats.push(u);u.boardV=null;stopUnit(u);u.thought='Riding to the front. Eyes out the windows.';return}
    else{if(!u.path&&!u.pathPending)setGoal(u,0,nearW(0,v.x,v.y,4),false);u.thought='Hustling to the jeep before it leaves.';return}}
  if(u.atAim>0)return;
  if(now<(u.airFleeT||0)&&(u.path||u.pathPending)){u.thought='Jets inbound — getting clear of the strike zone!';return}
  if((openW(u).length||u.hp<u.maxHp*.5)&&u.medkits>0&&!vis.length&&now-(u.shotAt?.t??-99)>3){u.healT=3.5;u.healMode='self';stopUnit(u);u.thought=openW(u).length?`Hit in the ${openW(u).map(w=>PARTN[w.part]).join(' and ')} — wrapping it before I bleed out.`:`Hurting bad. Using one of my bandages — ${u.medkits-1} left after this.`;bark(u,'Patching up!');return}
  if(tankFear(u))return;
  if(!vis.length&&underFire(u))return;
  if(u.crewOf&&crewThink(u))return;
  if(aidThink(u))return;
  if(u.role==='medic'&&!u.crewOf&&!u.vis.length&&joinMedevac(u))return;
  if(repairThink(u))return;
  if(seekTent(u))return;
  if(manThink(u))return;
  // breacher leading a clear: scan the target first. Empty means move on; a crowd means everyone hears about it
  if(u.role==='shotgun'&&now>=(u.scanT||0)&&u.f===0){const o=u.sq.order;if(o&&o.type==='clear'&&o.bld!=null&&hyp(o.x-u.x,o.y-u.y)<22*T){const B=buildings[o.bld],n=scanBld(u,B);
    if(n===0)u.sq.orderT=-999;else if(n>4)addCall(u,'bld',o.x,o.y,{b:o.bld,n})}}
  if(c4Think(u))return;
  if(u.sq.motor&&!u.inVeh&&!u.crewOf&&motorJoin(u))return;
  if(u.mag+u.reserve<u.wep.mag*1.3&&!vis.length){if(resupply(u))return}
  if(squadMove(u))return;
  if(!u.path&&!u.pathPending&&spreadOut(u))return;
  if(vis.length&&tgt){combatThink(u,tgt);return}
  if(considerJeep(u))return;
  if(u.role==='medic'&&medicStayBack(u))return;
  orderThink(u)}
// medics never lead: alone with hostiles about, they fall back to the nearest friendly soldier
function medicStayBack(u){let best=null,bd=1e9;for(const o of units){if(o===u||!o.alive||o.team!==u.team||o.down||o.inVeh||o.role==='medic')continue;const d=hyp(o.x-u.x,o.y-u.y);if(d<bd){bd=d;best=o}}
  if(!best||bd<10*T||!threatsNear(u.team,u.x,u.y,28*T).length)return false;if(u.why==='regroup'&&(u.path||u.pathPending))return true;
  const i=nearW(best.f,best.x,best.y-teams[u.team].fwd*4*T,6);if(i<0)return false;setGoal(u,best.f,i,false);u.why='regroup';u.thought=`Nobody with me and hostiles close — falling back to ${best.name}. A medic out front is a dead medic.`;return true}

// nobody without a launcher stands in front of a tank. Farther off and behind hard cover, they try to shoot out its turret gun.
function tankFear(u){if(u.rockets>0||(u.f>0&&indoors(u)))return false;let tk=null,td=1e9;for(const e of u.vis)if((e.type==='tank'||(e.type==='gun'&&!e.gunDead&&!e.disabled))&&e.alive){const d=hyp(e.x-u.x,e.y-u.y);if(d<td){td=d;tk=e}}if(!tk)return false;
  const dT=td/T,cv=coverOf(u,tk.x,tk.y);u.stress=Math.min(130,u.stress+(dT<12?6:2.5)/u.nerve);u.lastCombat=now;
  if(dT<9||cv<.6){if(now<(u.coverLockT||0)&&(u.path||u.pathPending))return true;const c=findCover(u,tk,false,false,10);
    if(c&&c.c>=.6&&c.i!==tileOf(u.x,u.y)){setGoal(u,c.f,c.i,false);u.boost=1.6;u.sprint=now+1.6;u.coverLockT=now+4;u.thought=`TANK at ${m15(td)}m! Getting behind ${c.name} before it sees me.`;if(rand()<.4)bark(u,pick(['TANK!','Armor! Get down!','Tank — move, MOVE!']));return true}
    if(retreatFrom(u,tk.x,tk.y,14*T,`TANK at ${m15(td)}m and nothing here will stop a shell — falling back!`)){if(rand()<.4)bark(u,'TANK! Fall back!');return true}}
  if(tk.type==='tank'&&!tk.mgDead&&dT<22&&(u.target===tk||!u.target||u.target.down)){u.target=tk;stopUnit(u);u.thought='Behind cover from that tank — aiming for the turret gun. Knock it out and it can only use the cannon.';return true}
  return false}
function knockMG(v,sh){v.mgDead=true;v.mgT=null;for(let k=0;k<12;k++)addP(3,v.x,v.y,0,{vx:rr(-70,70),vy:rr(-70,70),life:rr(.2,.5),size:rr(2,4)});if(!sh.type)bark(sh,pick(["Their turret gun's down!",'Got the MG!']));
  radio(0,v.team===0?`Armor: Our tank's machine gun is shot out at ${grid(v.x,v.y)} — main gun only!`:`${sh.sq&&sh.sq.name?sh.sq.name+'-1':'Command'}: We shot out the enemy tank's machine gun at ${grid(v.x,v.y)}!`,v.x,v.y,v.team===0?'bad':'cmd')}
function setDown(t){
  const sev=(t.hp<12||(hasW(t,'torso')&&(hasW(t,'legL')||hasW(t,'legR'))))?2:1;
  if(t.down>=sev)return;t.down=sev;t.gunAng=t.aim;if(!t.legs)t.legs={lL:-rr(.12,.42),lL2:rr(-.3,.3),lR:rr(.12,.42),lR2:rr(-.3,.3),a1:rr(-1.2,1.2),a2:rr(-1.2,1.2),a3:rr(-1.4,1.4),a4:rr(-1.4,1.4)};stopUnit(t);t.doorOp=null;t.atAim=0;if(t.dragging){t.dragging.draggedBy=null;t.dragging=null}
  bark(t,sev===2?pick(['…help…','I can\'t feel my legs…','Mom…']):pick(['MEDIC!',"I'm down! I'm down!",'Help me!']),1);
  splatDot(t.f,t.x,t.y,5);
  radioRL(t.sq,'down',8,`${t.sq.name}: ${t.name} is down${sev===2?' and not moving':''}! Need a medic at ${grid(t.x,t.y)}!`,t.x,t.y,'bad')}
let radioDownT=0;
function downThink(u){
  const ow=openW(u),where=ow.map(w=>PARTN[w.part]).join(' and ')||'gut';
  const quiet=!u.vis.length&&now-(u.shotAt?.t??-99)>3;
  // medics can put themselves back on their feet; anyone else can only stop the bleeding and wait for help
  if(u.role==='medic'&&u.medkits>0&&quiet){u.healT=4;u.healMode='self';u.thought=`Hit in the ${where}. I'm the medic — I can fix this. Patching myself up.`;return}
  if(u.down===1&&u.medkits>0&&ow.some(w=>!w.band)&&quiet){u.healT=4;u.healMode='self';u.thought=`Hit in the ${where}. Wrapping it so I don't bleed out — still can't get up on my own.`;return}
  if(now>(u.downCallT||0)&&!(u.aidBy&&u.aidBy.alive)&&u.down===1){const th=nearestThreat(u,25),cv=th?coverOf(u,th.x,th.y):1,cn=th?covName:'';if(!th||cv>=.5||!canSee(u,th)){u.downCallT=now+rr(22,32);
    radioBark(u,pick(['Man down! Need a medic!',"I'm hit — medic!",'Medic, over here!','I need help!']));if(now>(radioDownT||0)){radioDownT=now+8;radio(u.team,`${u.sq.name}: ${u.name} — I'm down${cv>=.5&&cn&&cn!=='open ground'?' behind '+cn:''} at ${grid(u.x,u.y)}. Need a medic!`,u.x,u.y,'bad')}}}
  if(u.aidBy&&u.aidBy.alive)u.thought=`${u.aidBy.name} is coming for me. Hold on… hold on.`;
  else u.thought=u.down===2?`Hit bad in the ${where}. Can't move. Everything's going cold.`:`Hit in the ${where}. Sitting up, keeping my weapon on them. Need a medic.`;
  if(rand()<.3){bark(u,u.down===2?pick(['…help…','…medic…','So cold…']):pick(['MEDIC!','Help me!',"I'm bleeding out!"]));for(const o of units)if(o.alive&&o.team===u.team&&o!==u&&hyp(o.x-u.x,o.y-u.y)<10*T)o.stress=Math.min(130,o.stress+1.5/o.nerve)}
}
// callouts: a soldier who sees something the team must know about shouts it, and the team acts on it
const NUMW=['no','one','two','three','four','five','six'];
function hotBld(team,b){return(teams[team].calls||[]).some(c=>c.kind==='bld'&&c.b===b&&now-c.t<40&&c.n>=3)}
function addCall(u,kind,x,y,o){const tm=teams[u.team],cs=tm.calls||(tm.calls=[]);let c=cs.find(q=>q.kind===kind&&(kind==='bld'?q.b===o.b:hyp(q.x-x,q.y-y)<8*T));const fresh=!c||now-c.t>20||(kind==='bld'&&o.n>c.n);
  if(!c){c={kind,x,y,t:now,...o};cs.push(c)}else{c.t=now;c.x=x;c.y=y;Object.assign(c,o)}applyCall(u.team,c);if(!fresh)return;
  const nw=kind==='bld'?NUMW[o.n]||o.n:'';radioBark(u,kind==='bld'?`Don't go in there — ${nw} of them inside!`:'SNIPER! Fire from over there!');
  radio(u.team,`${u.sq.name}: ${u.name}${u.down?' (down)':''} — ${kind==='bld'?`${nw} hostiles holed up in the ${bName(buildings[o.b]).toLowerCase()} at ${grid(x,y)}. Don't walk in there.`:`sniper firing from around ${grid(x,y)}! Get behind something.`}`,x,y,'call')}
function applyCall(team,c){const tm=teams[team];
  if(c.kind==='sniper'){for(const o of units)if(o.alive&&o.team===team&&!o.inVeh&&!o.down&&o.f===0&&hyp(o.x-c.x,o.y-c.y)<35*T&&coverOf(o,c.x,c.y)<.45)o.shotAt={x:c.x,y:c.y,t:now};return}
  for(const sq of tm.squads){const o=sq.order;if(!o||o.type!=='clear'||o.bld!==c.b||(team===0&&now-sq.playerT<180))continue;const al=sq.members.filter(m=>m.alive&&!m.down);if(c.n<Math.ceil(al.length*.6))continue;
    const B=buildings[c.b],bx=(B.bx+B.bw/2)*T,by=(B.by+B.bh/2)*T,i=nearW(0,bx,by-tm.fwd*10*T,8);if(i<0)continue;issueOrder(sq,{type:'move',x:tcx(i),y:tcy(i),pt:o.pt});tm.req={x:bx,y:by,sq:sq.name,t:now};
    radioRL(sq,'hold',20,`${sq.name}-1: Copy — not walking into that. Holding outside and calling fire on the building.`,bx,by,'call')}}
function threatsNear(team,x,y,R){const a=[];for(const c of teams[team].intel.values())if(now-c.t<10&&!c.veh&&c.ref.alive&&hyp(c.x-x,c.y-y)<R)a.push(c);return a}
function exposure(x,y,f,th){let s=0;const i=tileOf(x,y);for(const c of th)if(canSee({x,y,f},c))s+=1-Math.min(.9,coverAt(f,i,c.x,c.y,x,y)*1.3);return s}
// a drag only goes somewhere that is less exposed AND not closer to the enemy
function safeSpot(m,th){const tx=Math.floor(m.x/T),ty=Math.floor(m.y/T);let gx=0,gy=0;for(const c of th){gx+=c.x;gy+=c.y}gx/=th.length;gy/=th.length;const d0=hyp(m.x-gx,m.y-gy);
  let best=-1,bs=exposure(m.x,m.y,m.f,th)-.25;
  for(let k=0;k<32;k++){const x=tx+ri(-7,7),y=ty+ri(-7,7);if(x<0||y<0||x>=W||y>=H)continue;const i=y*W+x;if(!cost[m.f][i]||cost[m.f][i]>=4)continue;const px=(x+.5)*T,py=(y+.5)*T;if(hyp(px-gx,py-gy)<d0-T*.5)continue;
    const e=exposure(px,py,m.f,th)+hyp(x-tx,y-ty)*.03;if(e<bs){bs=e;best=i}}return best}
const needAid=[];
function aidThink(u){
  if(u.down||u.recoverT>0||u.dragging||u.role==='marks')return false;
  {const sh=u.shotAt;if((sh&&now-sh.t<3&&coverOf(u,sh.x,sh.y)<.45)||now-(u.lastHit??-99)<3){if(u.aidT){u.aidT.aidBy=null;u.aidT=null}return false}}
  const medic=u.role==='medic',R=(medic?36:18)*T;let best=null,bs=-1e9,bd=0,blocked=null;
  if(!medic&&u.vis.some(e=>!e.type&&!e.down&&hyp(e.x-u.x,e.y-u.y)<8*T))return false;
  for(const m of needAid){if(m===u||!m.alive||m.team!==u.team||m.inVeh||m.draggedBy)continue;if(!medic&&m.sq!==u.sq&&hyp(m.x-u.x,m.y-u.y)>8*T)continue;
    const needs=m.down||(openW(m).length&&m.medkits===0);if(!needs)continue;if(m.aidBy&&m.aidBy!==u&&m.aidBy.alive&&hyp(m.aidBy.x-m.x,m.aidBy.y-m.y)<hyp(u.x-m.x,u.y-m.y)*2+3*T)continue;
    const d=hyp(m.x-u.x,m.y-u.y);if(d>R)continue;
    if(d>2*T&&!smokeNear(m.x,m.y,3*T)){const th=threatsNear(u.team,m.x,m.y,22*T);if((now-(m.shotAt?.t??-99)<3&&coverOf(m,m.shotAt.x,m.shotAt.y)<.45)||(th.length&&exposure(m.x,m.y,m.f,th)>(medic?1.2:.8))){
      if(m.down&&d<16*T&&th.length){let tx=0,ty=0;for(const c of th){tx+=c.x;ty+=c.y}tx/=th.length;ty/=th.length;const dl=hyp(tx-m.x,ty-m.y)||1;
        if(throwSmoke(u,m.x+(tx-m.x)/dl*2.5*T,m.y+(ty-m.y)/dl*2.5*T,`${m.name} is down in the open. Smoke first, then I go get them.`))return true}
      blocked=m;continue}}
    const s=-d/T+(m.down?12:0)+(m.down===2?4:0);if(s>bs){bs=s;best=m;bd=d}}
  if(!best){if(blocked&&medic)u.thought=`${blocked.name} is down out there, but it's crawling with hostiles. Can't reach them yet.`;else if(medic&&!u.vis.length&&rand()<.3)u.thought='Scanning for anyone who goes down. Keeping my head low.';u.aidT=null;return false}
  if(!best.down&&u.medkits<=0)return false;
  best.aidBy=u;u.aidT=best;
  if(bd<1.6*T&&best.f===u.f){
    const tn=best.down&&best.f===0?nearTent(u.team,best.x,best.y,20*T):null;
    if(tn&&threatsNear(u.team,best.x,best.y,30*T).length<3){u.dragging=best;best.draggedBy=u;u.dragTo=null;setGoal(u,0,nearW(0,tn.x,tn.y,2),false);u.thought=`Dragging ${best.name} to the medic tent.`;bark(u,"I got you! Tent's right there!");return true}
    const mt=best.down&&best.f===0?vehicles.find(v=>v.alive&&v.type==='medic'&&v.team===u.team&&v.task==='stage'&&v.seats.length<v.cap&&hyp(v.x-best.x,v.y-best.y)<24*T):null;
    if(mt&&(best.down===2||u.medkits<=0||rand()<.5)){u.dragging=best;best.draggedBy=u;u.dragTo=mt;setGoal(u,0,nearW(0,mt.x,mt.y,4),false);u.thought=`Hauling ${best.name} to the medevac truck — they need a surgeon, not a bandage.`;bark(u,'Get them on the truck!');return true}
    const th=threatsNear(u.team,best.x,best.y,30*T);
    if(best.down&&th.length&&!u.dragDone&&exposure(best.x,best.y,best.f,th)>.3){const i=safeSpot(best,th);
      if(i>=0){u.dragging=best;best.draggedBy=u;setGoal(u,best.f,i,false);u.thought=`${best.name} is lying in their line of fire — dragging them back behind cover.`;bark(u,"I got you! Moving!");return true}}
    if(u.medkits>0){u.healT=medic?2.5:6;u.healMode='aid';stopUnit(u);best.healT=u.healT;best.healMode='recv';
      u.thought=`Got you, ${best.name}. Pressure on the ${PARTN[(openW(best)[0]||{part:'torso'}).part]} — stay with me.`;best.thought=`${u.name} is working on me. Christ, that hurts.`;bark(u,rand()<.5?`Stay with me, ${best.name}!`:pick(VL.revive));return true}
    u.thought=`${best.name} is in cover, but I'm out of bandages. MEDIC!`;bark(u,'MEDIC! Over here!');best.aidBy=null;u.aidT=null;return false}
  setGoal(u,best.f,tileOf(best.x,best.y),false);u.boost=Math.max(u.boost,.6);
  u.thought=`${best.name} is ${best.down?'down':'bleeding'} ${m15(bd)}m away — ${medic?'medic coming through':'going to get them'}.`;if(rand()<.25)bark(u,medic?'Medic coming!':`Hang on, ${best.name}!`);return true}
function finishHeal(u){
  const fix=(m,self)=>{for(const w of m.wounds)w.band=true;if(m.down&&self&&m.role!=='medic'){m.thought="Bleeding's stopped. Can't get up on my own — need someone to get me on my feet.";return}if(m.down){m.down=0;m.recoverMax=m.recoverT=rr(20,35);m.hp=Math.max(m.hp,38);m.thought='Patched up. Head spinning, legs like jelly. Need a minute.'}else m.hp=Math.min(m.maxHp||100,m.hp+(m.maxHp||100)*.5);m.aidBy=null;m.goalIsOrder=false};
  if(u.healMode==='self'){u.medkits--;fix(u,true);if(!u.recoverT&&!u.down)u.thought='Bandaged up. Still hurts like hell, but I can fight.'}
  else if(u.healMode==='aid'){const m=u.aidT;if(m&&m.alive){u.medkits--;fix(m);m.thought=m.recoverT>0?`${u.name} pulled me back from it. I owe them everything.`:`${u.name} wrapped me up. I owe them one.`}u.aidT=null;u.dragDone=false;u.thought=`Bandaged ${m?m.name:'them'}. Back to it.`}
  u.healMode=''}

function resupply(u){
  let best=null,bd=1e9,kind='';
  for(const c of crates){if(c.team!==u.team||c.stock<=0)continue;const d=hyp(c.x-u.x,c.y-u.y);if(d<45*T&&d<bd){bd=d;best=c;kind='crate'}}
  for(const c of corpses){if(c.team!==u.team||c.ammo<=0)continue;const d=hyp(c.x-u.x,c.y-u.y);if(d<20*T&&d<bd*.7){bd=d;best=c;kind='body'}}
  if(!best){u.thought=u.mag+u.reserve===0?"I'm bone dry. Nothing to scavenge.":'Running low on ammo. Making every round count.';return false}
  if(bd<1.6*T){
    if(kind==='crate'){u.reserve=u.wep.res;u.frags=Math.max(u.frags,1);u.flashes=Math.max(u.flashes,1);u.medkits=Math.max(u.medkits,u.role==='medic'?5:2);if(u.role==='eng')u.mats=Math.max(u.mats,40);best.stock--;u.thought='Restocked from the supply crate. Good to go.'}
    else{const take=Math.min(u.wep.res-u.reserve,best.ammo);u.reserve+=take;best.ammo-=take;u.frags+=best.frags;best.frags=0;u.medkits+=best.med;best.med=0;u.thought="Took ammo off a dead friend's rig. Sorry, brother.";bark(u,'Grabbing mags.')}
    u.goalIsOrder=false;return true}
  const f=kind==='body'?best.f:0;setGoal(u,f,nearW(f,best.x,best.y,3),false);
  u.thought=kind==='crate'?`Low on ammo — heading to the supply crate ${m15(bd)}m away.`:`Almost out — going to scavenge mags off a fallen teammate.`;return true}

function startPanic(u){
  u.panicT=rr(3,6);u.panicKind='flee';const why=u.trauma||'rounds everywhere',th=u.shotAt&&now-u.shotAt.t<4?u.shotAt:nearestThreat(u,30);
  if(!(th&&retreatFrom(u,th.x,th.y,12*T,''))){const i=nearW(0,u.x+rr(-6,6)*T,u.y-teams[u.team].fwd*14*T,10);setGoal(u,0,i,false)}
  u.boost=1.8;u.sprint=now+3;u.thought=`Running — ${why}.`;bark(u,pick(['GET OUT OF HERE!','Move, move, MOVE!','Fall back!']))}

function findCover(u,tgt,wantLOS,closer,rad=6){
  const tx=Math.floor(u.x/T),ty=Math.floor(u.y/T);let best=null,bs=-1e9;
  // every friendly nearby counts, not just squadmates, and so does where they're already heading
  const fr=units.filter(o=>o!==u&&o.alive&&o.team===u.team&&!o.inVeh&&o.f===u.f&&Math.abs(o.x-u.x)<(rad+3)*T&&Math.abs(o.y-u.y)<(rad+3)*T);
  for(let k=0,K=rad>6?48:28;k<K;k++){const ox=k?ri(-rad,rad):0,oy=k?ri(-rad,rad):0,x=tx+ox,y=ty+oy;if(x<0||y<0||x>=W||y>=H)continue;const i=y*W+x;if(!cost[u.f][i]||ground[i]===9&&u.f===0)continue;
    const px=(x+.5)*T,py=(y+.5)*T,c=coverAt(u.f,i,tgt.x,tgt.y,px,py),cn=covName,see=canSee({x:px,y:py,f:u.f},tgt),dd=hyp(ox,oy);
    let s=c*3-dd*.12+(k?0:.7);s+=wantLOS?(see?1.5:-2.5):(see?-3:1.5);if(closer)s-=hyp(px-tgt.x,py-tgt.y)/T*.15;
    for(const m of fr){if(hyp(m.x-px,m.y-py)<2*T)s-=2;if(m.goal&&m.goal.f===u.f&&hyp(tcx(m.goal.i)-px,tcy(m.goal.i)-py)<1.5*T)s-=2}
    if(s>bs){bs=s;best={f:u.f,i,c,name:cn}}}
  return best}

// run away from (x,y), drifting back toward our own lines
function retreatFrom(u,x,y,dist,why){if(u.f!==0)return false;const dx=u.x-x,dy=u.y-y,d=hyp(dx,dy)||1,fw=teams[u.team].fwd,i=nearW(0,u.x+dx/d*.6*dist,u.y+(dy/d*.6-fw*.4)*dist,8);if(i<0)return false;
  setGoal(u,0,i,false);u.boost=1.6;u.sprint=now+1.6;u.coverLockT=now+5;u.thought=why;return true}
function combatThink(u,tgt){
  u.lastCombat=now;const d=hyp(tgt.x-u.x,tgt.y-u.y),dT=d/T;
  if(u.recoverT>0){if(coverOf(u,tgt.x,tgt.y)<.45&&now>(u.coverLockT||0)){const c=findCover(u,tgt,false,false,8);if(c&&c.c>=.45){setGoal(u,c.f,c.i,false);u.coverLockT=now+4;u.thought=`Still wobbly, but I'm exposed — stumbling over to ${c.name}.`;return}}stopUnit(u);u.thought=`Still wobbly — keeping low and firing at contact ${m15(d)}m out.`;return}
  if(tgt.type){
    if(u.rockets>0&&dT<22){u.atAim=1.6;stopUnit(u);u.thought=`${tgt.type==='tank'?'Enemy armor':'Enemy jeep'} at ${m15(d)}m — rocket up!`;bark(u,'ROCKET!');return}
    if(tgt.type==='tank'||tgt.type==='gun'){if(u.rockets>0){const c=findCover(u,tgt,true,true,10);if(c){setGoal(u,c.f,c.i,false);u.coverLockT=now+4}u.thought=`${tgt.type==='tank'?'Tank':'Gun truck'} at ${m15(d)}m — too far for the launcher. Moving up from cover to get a shot.`;return}
    const c=findCover(u,tgt,false);if(c)setGoal(u,c.f,c.i,false);u.thought=`${tgt.type==='tank'?'Tank':'Armored truck'}! ${u.role==='at'?"I'm out of rockets — my "+u.wep.n:'My '+u.wep.n} won't scratch it. Getting out of its sights.`;return}}
  const my=coverOf(u,tgt.x,tgt.y),myN=covName,range=u.wep.range;
  // caught in the open: almost everyone sprints for cover first; only the bold stand and cover the others
  // medics stay out of firefights unless someone is right on top of them
  if(u.role==='medic'){const shot=now-(u.shotAt?.t??-99)<3||now-(u.lastHit??-99)<3;
    if(shot||dT>5){if(now<(u.coverLockT||0)&&(u.path||u.pathPending))return;
      if(shot&&my<.7&&retreatFrom(u,tgt.x,tgt.y,12*T,"Rounds on me — I'm no use to anyone dead. Pulling back.")){bark(u,pick(['Medic falling back!','Taking fire, moving back!']));return}
      const c=findCover(u,tgt,false,false,9);if(c&&c.c>my&&c.i!==tileOf(u.x,u.y)){setGoal(u,c.f,c.i,false);u.coverLockT=now+3}else stopUnit(u);u.thought="I'm the medic — staying out of their sights and watching for anyone who goes down.";return}}
  if(u.role==='eng'&&dT>6&&!u.c4op&&!u.manning){if(now<(u.coverLockT||0)&&(u.path||u.pathPending))return;const c=findCover(u,tgt,false,false,8);if(c&&c.c>my&&c.i!==tileOf(u.x,u.y)){setGoal(u,c.f,c.i,false);u.coverLockT=now+3}else stopUnit(u);u.thought="I'm the engineer — I fix things, I don't trade shots. Keeping my head down.";return}
  // snipers don't brawl: keep heading for the perch unless it's close, and relocate if they get too near
  if(u.role==='marks'&&u.goalIsOrder&&(u.path||u.pathPending)&&dT>15){u.thought='Moving to my perch — not trading shots out here in the open.';return}
  if(u.role==='marks'&&dT<16&&now>(u.coverLockT||0)&&retreatFrom(u,tgt.x,tgt.y,12*T,`They're ${m15(d)}m out — too close for a sniper. Breaking off to find a new perch.`)){u.orderStamp=-1;return}
  if(u.role==='marks'&&dT<16){const c=findCover(u,tgt,false);if(c){setGoal(u,c.f,c.i,false);u.boost=1.2;u.coverLockT=now+5;u.thought=`They're ${m15(d)}m away — way too close for a sniper. Relocating.`;return}}
  if(!tgt.type&&u.duckOn===tgt&&(u.duckW||0)>8&&now>(u.coverLockT||0)){u.duckW=0;
    if(u.frags>0&&dT>4&&dT<11&&u.f===tgt.f&&!friendNear(tgt,3*T,u.team)){throwNade(u,'frag',tgt.x,tgt.y);u.frags--;bark(u,pick(VL.frag));u.thought=`They won't come out from behind ${coverOf(tgt,u.x,u.y)>=.7?covName:'cover'} — frag'll fix that.`;return}
    const c=findCover(u,tgt,true,dT>8,10);if(c&&c.i!==tileOf(u.x,u.y)&&coverOf(tgt,tcx(c.i),tcy(c.i))<.6){setGoal(u,c.f,c.i,false);u.coverLockT=now+5;u.thought=`Can't hit them from here — moving to ${c.name} for a better angle.`;return}}
  if(dT<5&&!tgt.type&&u.role!=='shotgun'&&u.f===tgt.f){
    if((u.hp<u.maxHp*.6||u.stress>65)&&now>(u.coverLockT||0)){const c=findCover(u,tgt,false,false,8);
      if(c&&c.c>=.5&&hyp(tcx(c.i)-tgt.x,tcy(c.i)-tgt.y)>d){setGoal(u,c.f,c.i,false);u.boost=1.4;u.sprint=now+1;u.coverLockT=now+4;u.thought=`They're ${m15(d)}m away and I'm hurt — breaking contact, getting behind ${c.name}.`;return}
      if(retreatFrom(u,tgt.x,tgt.y,8*T,"They're right on top of me and I'm hurt — backing off!"))return}
    stopUnit(u);u.thought=`Point blank — ${m15(d)}m. Shoot first.`;return}
  const brave=u.brave+desperation(u.team)*.35;
  if(my<.45&&u.role==='lmg'&&u.hp>u.maxHp*.4&&u.stress<95&&dT<=range){stopUnit(u);if(rand()<.15)bark(u,pick(VL.supp));u.thought=`Planting the gun. Let them come — I'll mow them down.`;return}
  if(my<.45){
    if(now<(u.coverLockT||0)&&u.goal&&!u.goalIsOrder&&(u.path||u.pathPending))return;
    if(brave>.85&&rand()<.3&&dT<=range){stopUnit(u);u.coverLockT=now+2;u.thought='Caught in the open — returning fire so the others can reach cover!';return}
    let c=findCover(u,tgt,true);if(!c||c.c<.4)c=findCover(u,tgt,false);if(!c||c.c<=my+.15)c=findCover(u,tgt,false,false,13);
    if(c&&c.c>my){setGoal(u,c.f,c.i,false);u.boost=1.6;u.sprint=now+1.6;u.coverLockT=now+4;u.thought=`Contact ${m15(d)}m — I'm exposed! Sprinting for ${c.name}.`;if(rand()<.35)bark(u,pick(VL.cover));return}
    if(now-(u.shotAt?.t??-99)<3&&u.smokes>0&&dT<18&&throwSmoke(u,u.x+(tgt.x-u.x)/d*2*T,u.y+(tgt.y-u.y)/d*2*T,'Caught in the open — smoke between us, then I move.'))return;
    if(now-(u.shotAt?.t??-99)<3&&brave<.8&&retreatFrom(u,tgt.x,tgt.y,10*T,'Caught in the open with nothing to hide behind — pulling back out of their sights.'))return;
    stopUnit(u);u.thought='Nowhere to hide — staying low and returning fire.';return}
  if(now<(u.coverLockT||0)&&u.path)return;
  const nf=u.vis.filter(e=>!e.type&&!e.down).length,fr=friendliesNear(u.team,u.x,u.y,8*T)-1;
  if(nf>=3&&nf>=fr*2+2&&(u.hp<60||u.stress>45)&&brave<.75&&u.f===0){const i=nearW(0,u.x+rr(-4,4)*T,u.y-teams[u.team].fwd*12*T,8);if(i>=0){setGoal(u,0,i,false);u.boost=1.5;u.sprint=now+1.5;u.coverLockT=now+6;u.thought=`Outnumbered ${nf} to ${fr+1} — falling back before they flank us.`;bark(u,'Falling back!');return}}
  const tc=coverOf(tgt,u.x,u.y);
  if(!tgt.type&&u.frags>0&&dT>4&&dT<11&&u.f===tgt.f&&(tc>=.45||indoors(tgt))&&rand()<.03+u.brave*.07&&!friendNear(tgt,3*T,u.team)){
    throwNade(u,'frag',tgt.x+rr(-T,T),tgt.y+rr(-T,T));u.frags--;bark(u,pick(VL.frag));u.thought=`Contact dug in behind ${covName} at ${m15(d)}m — cooking a frag.`;return}
  if(u.stress>(u.role==='lmg'?95:75)){const c=findCover(u,tgt,false);if(c){setGoal(u,c.f,c.i,false);u.coverLockT=now+4}u.thought=`Rounds snapping past my head${u.trauma?" — can't stop seeing "+u.trauma.replace('watched ',''):''}. Keeping my head down.`;return}
  if(u.role==='shotgun'&&dT>4.5&&u.stress<70){const c=findCover(u,tgt,true,true);if(c&&hyp(tcx(c.i)-tgt.x,tcy(c.i)-tgt.y)<d-T){setGoal(u,c.f,c.i,false);u.boost=1;u.coverLockT=now+2;u.thought=`Closing in — the shotgun does its work up close.`;return}}
  if(dT>range*1.05&&(brave>.35||u.sq.order)&&u.role!=='marks'){const c=findCover(u,tgt,true,true);if(c&&c.c>=.4){setGoal(u,c.f,c.i,false);u.coverLockT=now+4;u.thought=`Contact at ${m15(d)}m — too far for my ${u.wep.n}. Bounding up, cover to cover.`;return}}
  {const crowd=units.filter(o=>o!==u&&o.alive&&!o.down&&o.team===u.team&&!o.inVeh&&o.f===u.f&&hyp(o.x-u.x,o.y-u.y)<2.2*T);
   // bunched up behind the same cover: the extras spread out
   if(crowd.length>=2&&crowd.filter(o=>o.id<u.id).length>=1&&now>(u.spreadT||0)){u.spreadT=now+10;const c=findCover(u,tgt,true,false,8);if(c&&c.i!==tileOf(u.x,u.y)&&c.c>=.4){setGoal(u,c.f,c.i,false);u.coverLockT=now+4;if(rand()<.4)bark(u,pick(VL.spread));u.thought=`Too many of us behind this ${myN}. Spreading out to ${c.name}.`;return}}
   // sitting in cover without firing a shot for a while: find somewhere I can actually shoot from
   if(u.role!=='lmg'&&now-(u.lastShot??-99)>8&&now>(u.repoT||0)&&u.f===0){u.repoT=now+12;const c=findCover(u,tgt,true,dT>range*.8,8);if(c&&c.i!==tileOf(u.x,u.y)&&c.c>=.35&&canSee({x:tcx(c.i),y:tcy(c.i),f:c.f},tgt)){setGoal(u,c.f,c.i,false);u.coverLockT=now+4;if(rand()<.3)bark(u,pick(VL.shift));u.thought=`No shot from here. Moving to ${c.name} for a better angle.`;return}}}
  stopUnit(u);u.thought=ducked(tgt,u)?`Contact ducked behind ${coverOf(tgt,u.x,u.y)>=.7?covName:'cover'} — waiting for them to pop up.`:u.role==='lmg'?`Laying into them from behind ${myN}. Keep their heads down!`:`Behind ${myN}, engaging contact at ${m15(d)}m.`}
function ducked(t,sh){return!t.type&&hyp(t.x-sh.x,t.y-sh.y)>4*T&&now-(t.lastShot??-99)>1.2&&coverOf(t,sh.x,sh.y)>=.7}
function underFire(u){const s=u.shotAt;if(!s||now-s.t>4||u.f!==0&&indoors(u)&&coverOf(u,s.x,s.y)>.4)return false;
  if(coverOf(u,s.x,s.y)>=.45||now<(u.coverLockT||0))return false;let c=findCover(u,{x:s.x,y:s.y,f:u.f},false);if(!c||c.c<.4)c=findCover(u,{x:s.x,y:s.y,f:u.f},false,false,13);
  if(!c||c.c<.4){if(retreatFrom(u,s.x,s.y,12*T,"Taking fire from somewhere I can't see and there's no cover here — getting out!")){bark(u,'Taking fire!');u.lastCombat=now;return true}return false}
  setGoal(u,c.f,c.i,false);u.boost=1.2;u.sprint=now+1.2;u.coverLockT=now+4;u.lastCombat=now;u.thought=`Rounds coming in from somewhere I can't see — getting behind ${c.name}!`;bark(u,'Taking fire!');return true}
function friendNear(p,r,team){for(const u of units)if(u.alive&&u.team===team&&hyp(u.x-p.x,u.y-p.y)<r)return true;return false}
function suspicion(team,b){let s=0;for(const c of teams[team].intel.values()){if(now-c.t>25||c.veh)continue;if(bld[tileOf(c.x,c.y)]===b.id)s+=now-c.t<6?2:1}
  const h=teams[team].heardBld.get(b.id);if(h&&now-h<12)s+=1;return s}
function considerJeep(u){
  if(u.f!==0||!u.goal||!u.sq.order||now<u.jeepT||u.panicT>0||openW(u).length||u.recoverT>0)return false;u.jeepT=now+3;
  const gx=tcx(u.goal.i),gy=tcy(u.goal.i),dG=hyp(gx-u.x,gy-u.y)/T;if(dG<40)return false;
  for(const v of vehicles){if(v.type!=='jeep'||!v.alive||v.team!==u.team||v.task!=='wait'||now<(v.noRideT||0))continue;
    const res=units.filter(x=>x.boardV===v&&x.alive).length;if(v.seats.length+res>=v.cap)continue;
    const dv=hyp(v.x-u.x,v.y-u.y)/T;if(dv>18)continue;
    let s=(dG-40)*.05+(u.brave-.5)*.4-dv*.03,why='';
    if(indoors(u)&&u.stress>25){s-=1.2;why='these walls feel a lot safer than a soft-skin jeep'}
    let th=0;const mx=(v.x+gx)/2,my=(v.y+gy)/2;for(const c of teams[u.team].intel.values())if(now-c.t<15&&hyp(c.x-mx,c.y-my)<20*T)th++;
    s-=th*.3;if(th>=2&&!why)why=`command's tracking ${th} contacts along that route`;
    if(u.stress>60){s-=.6;why=why||"I'm too rattled to ride into that"}
    if(s>.15){u.boardV=v;setGoal(u,0,nearW(0,v.x,v.y,4),false);u.thought=`Jeep's heading out — ${Math.round(dG*1.5)}m is a long walk. Climbing in.`;return true}
    u.thought=`Could catch the jeep, but ${why||"I'd rather keep my boots on the ground"}. Walking.`;return false}
  return false}
function ambushSpot(x,y){let best=-1,bs=-1e9;const cx=Math.floor(x/T),cy=Math.floor(y/T);
  for(let k=0;k<90;k++){const tx=cx+ri(-22,22),ty=cy+ri(-22,22);if(tx<2||ty<2||tx>=W-2||ty>=H-2)continue;const i=ty*W+tx;if(bld[i]>=0||cost[0][i]!==1||ground[i]===1)continue;
    let road=0;for(let r=1;r<=3&&!road;r++)for(const d of[1,-1,W,-W])if(ground[i+d*r]===1)road=r;if(!road)continue;
    let cov=0;for(const d of[1,-1,W,-W,W+1,W-1,-W+1,-W-1]){const o=obst[i+d];if(o&&o!==O_FENCE)cov++;if(bld[i+d]>=0)cov++}
    const s=cov*1.2-road*.5-hyp(tx-cx,ty-cy)*.05+rand()*.6;if(s>bs){bs=s;best=i}}return best}
function hiddenTile(i){if(ground[i]===7)return true;for(const d of[1,-1,W,-W])if(obst[i+d]===O_TREE||obst[i+d]===O_HEDGE)return true;return false}
function viewScore(x,y,f){let s=0;for(let a=0;a<8;a++){const g=a*.785;for(const d of[10,18,26,34]){if(los(x,y,x+Math.cos(g)*d*T,y+Math.sin(g)*d*T,f))s++;else break}}return s}
// snipers want a long view from somewhere hard to spot: a roof edge or a treeline
function sniperSpot(x,y){let best=null,bs=-1e9;
  for(const b of buildings){if(!b.roofSpots)continue;const bx=(b.bx+b.bw/2)*T,by=(b.by+b.bh/2)*T;if(hyp(bx-x,by-y)>30*T)continue;const i=pick(b.roofSpots),px=tcx(i),py=tcy(i),s=viewScore(px,py,b.roofLv)+6-hyp(px-x,py-y)/T*.1+rand()-(hyp(px-x,py-y)<14*T?6:0);if(s>bs){bs=s;best={f:b.roofLv,i,why:'roof'}}}
  const cx=Math.floor(x/T),cy=Math.floor(y/T);
  for(let k=0;k<40;k++){const tx=cx+ri(-28,28),ty=cy+ri(-28,28);if(tx<2||ty<2||tx>=W-2||ty>=H-2)continue;const i=ty*W+tx;if(bld[i]>=0||cost[0][i]!==1||!hiddenTile(i))continue;const px=tcx(i),py=tcy(i),s=viewScore(px,py,0)+5-hyp(px-x,py-y)/T*.1+rand()-(hyp(px-x,py-y)<14*T?6:0);if(s>bs){bs=s;best={f:0,i,why:'hide'}}}
  return best}
function roofSpot(x,y){const c=buildings.filter(b=>b.roofSpots&&hyp((b.bx+b.bw/2)*T-x,(b.by+b.bh/2)*T-y)<24*T);if(!c.length)return null;const b=pick(c);return{f:b.roofLv,i:pick(b.roofSpots)}}
// the squad leader's read of the fight, once a second: fall back when badly outnumbered, bound forward under fire,
// and send a fireteam round the side of a position that's holding the squad up
let radioFallT=0;
const NOFLANK={medic:1,marks:1,at:1,eng:1};
function squadTick(sq){const m=sq.members.filter(x=>x.alive&&!x.down&&!x.inVeh);if(!m.length||!sq.order||sq.motor)return;const L=sq.leader&&sq.leader.alive&&!sq.leader.down?sq.leader:m[0],tm=teams[sq.team];
  let cx=0,cy=0;for(const x of m){cx+=x.x;cy+=x.y}cx/=m.length;cy/=m.length;const th=threatsNear(sq.team,cx,cy,28*T),E=th.length,F=m.length;
  const regoal=xs=>{for(const x of xs)x.orderStamp=-1};
  if(sq.fallT){if(now<sq.fallT)return;sq.fallT=0;sq.fallCD=now+45;regoal(m)}
  if(E>0){if(!sq.contactT)sq.contactT=now}else sq.contactT=0;
  if(E>=4&&E>=F*2&&now>(sq.fallCD||0)&&!(sq.plan&&sq.plan.phase==='go')){let tx=0,ty=0;for(const c of th){tx+=c.x;ty+=c.y}tx/=E;ty/=E;const dx=cx-tx,dy=cy-ty,d=hyp(dx,dy)||1;
    const i=nearW(0,cx+dx/d*9*T,cy+dy/d*9*T-tm.fwd*6*T,8);if(i>=0){const sm=rand()<.5&&m.find(x=>x.smokes>0);if(sm)throwSmoke(sm,cx-dx/d*3*T,cy-dy/d*3*T);sq.fallT=now+18;sq.fallPt=i;sq.bound=null;sq.flank=null;regoal(m);L.thought=`Outnumbered ${E} to ${F}. Pulling the squad back to regroup.`;
      if(now>(radioFallT||0)){radioFallT=now+45;radioRL(sq,'fallback',30,`${sq.name}-1: Outnumbered ${E} to ${F} — falling back to ${grid(tcx(i),tcy(i))}!`,tcx(i),tcy(i),'bad')}}return}
  const moving=m.filter(x=>x.goalIsOrder&&(x.path||x.pathPending)).length;
  if(E>0&&F>=3&&moving>=2){if(!sq.bound){sq.bound={team:0,t:now,t0:now};L.thought='Contact on the way in. Bounding — one team moves, one covers.'}else if(now-sq.bound.t>6){sq.bound.team^=1;sq.bound.t=now}sq.bound.last=now}else if(sq.bound&&now-sq.bound.last>8)sq.bound=null;
  if(sq.flank&&(now-sq.flank.t>60||E===0)){regoal(m.filter(x=>sq.flank.ids.includes(x.id)));sq.flank=null}
  if(!sq.flank&&E>=1&&E<=F+1&&F>=4&&sq.contactT&&now-sq.contactT>20&&now>(sq.flankCD||0)){const ft=m.filter(x=>x!==L&&!NOFLANK[x.role]).slice(0,3);if(ft.length<2)return;
    let tx=0,ty=0;for(const c of th){tx+=c.x;ty+=c.y}tx/=E;ty/=E;const a=Math.atan2(ty-cy,tx-cx),sd=rand()<.5?1:-1,fx=tx+Math.cos(a+sd*Math.PI/2)*10*T-Math.cos(a)*3*T,fy=ty+Math.sin(a+sd*Math.PI/2)*10*T-Math.sin(a)*3*T;
    const i=nearW(0,fx,fy,8);if(i<0)return;sq.flank={i,t:now,ids:ft.map(x=>x.id)};sq.flankCD=now+70;regoal(ft);for(const x of ft)x.thought=`${L.name} is sending us round the ${sd>0?'right':'left'}. Flanking.`;
    L.thought=`They're dug in. Sending ${ft.map(x=>x.name).join(' and ')} round the ${sd>0?'right':'left'} while we keep them busy.`;
    radioRL(sq,'flank',40,`${sq.name}-1: Pinned at ${grid(tx,ty)} — sending a fireteam round the ${sd>0?'right':'left'}.`,tcx(i),tcy(i),'cmd')}}
// before normal combat: retreating squads keep going (firing as they move), flankers keep moving to their spot, bounding squads alternate
// standing still shoulder to shoulder with two or more friendlies: the later arrivals find their own spot
function spreadOut(u){if(now<(u.spreadT||0)||u.f!==0||u.manning||u.healT>0||u.recoverT>0)return false;u.spreadT=now+4;
  const crowd=units.filter(o=>o!==u&&o.alive&&!o.down&&o.team===u.team&&!o.inVeh&&o.f===u.f&&hyp(o.x-u.x,o.y-u.y)<2.2*T);if(crowd.length<2||!crowd.some(o=>o.id<u.id))return false;
  u.spreadT=now+10;const th=nearestThreat(u,30)||{x:u.x,y:u.y-teams[u.team].fwd*12*T,f:0},c=findCover(u,{...th,f:u.f},false,false,6);
  if(!c||c.i===tileOf(u.x,u.y))return false;setGoal(u,c.f,c.i,false);u.coverLockT=now+4;if(rand()<.35)bark(u,pick(VL.spread));u.thought=`Too many of us bunched up here — one grenade gets us all. Taking ${c.name}.`;return true}
function squadMove(u){const sq=u.sq;if(u.role==='marks'||u.f!==0&&indoors(u))return false;
  if(sq.fallT&&now<sq.fallT){const i=sq.fallPt;if(hyp(u.x-tcx(i),u.y-tcy(i))<4*T)return false;if(!u.goalIsOrder||!u.path&&!u.pathPending){setGoal(u,0,nearW(0,tcx(i)+rr(-3,3)*T,tcy(i)+rr(-3,3)*T,6),true);u.why='fallback'}u.thought='Falling back with the squad — firing as I go!';return true}
  if(sq.flank&&sq.flank.ids.includes(u.id)){const i=sq.flank.i;if(hyp(u.x-tcx(i),u.y-tcy(i))<4*T||u.hp<u.maxHp*.5)return false;if(!u.goalIsOrder||!u.path&&!u.pathPending){setGoal(u,0,nearW(0,tcx(i)+rr(-2,2)*T,tcy(i)+rr(-2,2)*T,6),true);u.why='flank'}
    u.thought='Flanking — moving round their side. Keep their heads down for us!';return true}
  const b=sq.bound;if(!b||NOFLANK[u.role])return false;const near=nearestThreat(u,30);if(!near||hyp(near.x-u.x,near.y-u.y)<8*T)return false;
  const team=sq.members.indexOf(u)%2;
  if(team!==b.team){stopUnit(u);u.goalIsOrder=true;u.suppPt={x:near.x,y:near.y,t:now};u.lookAng=Math.atan2(near.y-u.y,near.x-u.x);u.thought='Covering the bound — suppressing so the others can move.';return true}
  if(!u.goal||!u.goalIsOrder){u.orderStamp=-1;return false}u.thought='Bounding forward while the others cover me.';return true}
function goalFor(sq,k,u){
  const o=sq.order;
  if(sq.fallT&&now<sq.fallT)return{f:0,i:nearW(0,tcx(sq.fallPt)+rr(-3,3)*T,tcy(sq.fallPt)+rr(-3,3)*T,6),why:'fallback'};
  if(sq.flank&&sq.flank.ids.includes(u.id))return{f:0,i:nearW(0,tcx(sq.flank.i)+rr(-2,2)*T,tcy(sq.flank.i)+rr(-2,2)*T,6),why:'flank'};
  if(u.role==='at'&&u.rockets>0&&rand()<.8){const i=ambushSpot(o.x,o.y);if(i>=0)return{f:0,i,why:'ambush'}}
  if(u.role==='medic'){const i=nearW(0,o.x+rr(-3,3)*T,o.y-teams[u.team].fwd*7*T,10);if(i>=0)return{f:0,i,why:'medic'}}
  if(u.role==='marks'){const r=sniperSpot(o.x,o.y);if(r)return r}if(u.roofy){const r=roofSpot(o.x,o.y);if(r)return{...r,why:'roof'}}
  if(o.type==='clear'){const b=buildings[o.bld],f=k%b.floors,list=(rand()<.65&&b.win[f].length)?b.win[f]:b.spots[f];if(list.length)return{f,i:pick(list),why:'clear'};return{f:0,i:nearW(0,o.x,o.y),why:'move'}}
  const a=k*2.4+rr(-.3,.3),r=k===0?0:rr(3,7)*T;return{f:0,i:safeFromCalls(sq.team,nearW(0,o.x+Math.cos(a)*r,o.y+Math.sin(a)*r,10)),why:'move'}}
function safeFromCalls(team,i){if(i<0)return i;const sn=(teams[team].calls||[]).filter(c=>c.kind==='sniper'&&now-c.t<40&&hyp(c.x-tcx(i),c.y-tcy(i))<40*T);if(!sn.length)return i;
  const bad=j=>sn.some(c=>coverAt(0,j,c.x,c.y,tcx(j),tcy(j))<.45&&los(c.x,c.y,tcx(j),tcy(j),0));if(!bad(i))return i;const x0=i%W,y0=(i/W)|0;
  for(let k=0;k<20;k++){const x=x0+ri(-5,5),y=y0+ri(-5,5);if(x<1||y<1||x>=W-1||y>=H-1)continue;const j=y*W+x;if(cost[0][j]===1&&!bad(j))return j}return i}
// holding a quiet point: some patrol the approaches, some dig in with sandbags facing the enemy side, the rest watch
// ================= BUILDING =================
// every built thing is a structure: it has HP, explosions wreck it, engineers patch it up
const structs=[],structAt=new Map();
const SMAX={bags:160,wire:90,hole:220,camo:40,tent:260},SNAME={bags:'sandbags',wire:'barbed wire',hole:'foxhole',camo:'camo net',tent:'medic tent'};
function addStruct(kind,team,f,i,o){const st={kind,team,f,i,x:tcx(i),y:tcy(i),hp:SMAX[kind],maxhp:SMAX[kind],seed:rand()*100,...o};structs.push(st);structAt.set(f*N+i,st);
  if(kind==='bags'){obst[i]=O_SAND;cost[0][i]=4}else if(kind==='wire'){obst[i]=O_WIRE;cost[0][i]=7}return st}
function removeStruct(st){const k=structs.indexOf(st);if(k<0)return;structs.splice(k,1);if(structAt.get(st.f*N+st.i)===st)structAt.delete(st.f*N+st.i);
  if(st.f===0&&((st.kind==='bags'&&obst[st.i]===O_SAND)||(st.kind==='wire'&&obst[st.i]===O_WIRE))){obst[st.i]=0;cost[0][st.i]=ground[st.i]===9?5:1}
  for(let q=0;q<10;q++)addP(4,st.x,st.y,st.f,{vx:rr(-80,80),vy:rr(-80,80),vz:rr(40,120),z:3,life:rr(.8,1.5),size:rr(1.5,3)})}
function damageStructs(x,y,f,Rw,D){for(let k=structs.length-1;k>=0;k--){const st=structs[k];if(st.f!==f)continue;const d=hyp(st.x-x,st.y-y),r=Rw+T*.5;if(d>r)continue;st.hp-=D*(1-d/r)*(st.kind==='hole'?.4:1);if(st.hp<=0)removeStruct(st)}}
const nearTent=(team,x,y,r)=>{let b=null,bd=r;for(const st of structs)if(st.kind==='tent'&&st.team===team){const d=hyp(st.x-x,st.y-y);if(d<bd){bd=d;b=st}}return b};
// medic tents heal anyone inside to full and get the downed back on their feet
let tentAcc=0;
function tentTick(dt){tentAcc+=dt;if(tentAcc<.5)return;tentAcc=0;for(const st of structs){if(st.kind!=='tent')continue;
  for(const u of units){if(!u.alive||u.inVeh||u.team!==st.team||u.f!==0||u.draggedBy||hyp(u.x-st.x,u.y-st.y)>2.1*T)continue;
    if(u.down){u.tentT=(u.tentT||0)+.5;if(u.tentT>=6){u.tentT=0;u.down=0;for(const w of u.wounds)w.band=true;u.hp=Math.max(u.hp,u.maxHp*.6);u.recoverT=u.recoverMax=5;u.aidBy=null;u.thought='Back on my feet at the medic tent.'}}
    else if(u.hp<u.maxHp||openW(u).length){u.hp=Math.min(u.maxHp,u.hp+3);u.tentT=(u.tentT||0)+.5;if(u.tentT>2)for(const w of u.wounds)w.band=true}}}}
// art (current look only; earthy tones, never pure black or white)
function sandDraw(g,x,y){for(let r=0;r<2;r++)for(let c=0;c<3;c++){g.fillStyle=pick(['#7d7052','#857756','#72674c']);g.beginPath();g.roundRect(x+c*5+(r?2.5:0)-1,y+2+r*6,6.5,5.5,2.5);g.fill();g.strokeStyle='rgba(30,25,15,.7)';g.lineWidth=.8;g.stroke()}}
function placeBag(i,team=-1){addStruct('bags',team,0,i)}
let bagSpr=null;
// fort rings around a point (see fortPlan) are drawn along the circle instead of in tile steps
function ringOf(st){if(st.ring!==undefined)return st.ring;st.ring=null;for(const p of points){const d=hyp(st.x-p.x,st.y-p.y),rb=(p.r/T+.6)*T,rw=rb+3.5*T;
  if(st.kind==='bags'&&Math.abs(d-rb)<.9*T)st.ring={x:p.x,y:p.y,R:rb,a:Math.atan2(st.y-p.y,st.x-p.x)};else if(st.kind==='wire'&&Math.abs(d-rw)<.9*T)st.ring={x:p.x,y:p.y,R:rw,a:Math.atan2(st.y-p.y,st.x-p.x)}}return st.ring}
const BAGC=['#7d7052','#857756','#72674c'];
function drawStruct(st){ctx.save();ctx.globalAlpha=st.hp<st.maxhp*.5?.75:1;const rg=(st.kind==='bags'||st.kind==='wire')&&ringOf(st);
  if(rg&&st.kind==='bags'){const span=T/rg.R;let n=0;for(const[r0,off]of[[rg.R-3.2,0],[rg.R+3.2,.5]])for(let k=0;k<3;k++){const a=rg.a-span/2+(k+off)*span/3,x=rg.x+Math.cos(a)*r0,y=rg.y+Math.sin(a)*r0;
      ctx.fillStyle='rgba(22,18,12,.35)';ctx.beginPath();ctx.ellipse(x+1.1,y+1.5,3.6,2.9,a+1.571,0,7);ctx.fill();ctx.fillStyle=BAGC[((st.seed|0)+n++)%3];ctx.beginPath();ctx.ellipse(x,y,3.5,2.8,a+1.571,0,7);ctx.fill();ctx.strokeStyle='rgba(30,25,15,.7)';ctx.lineWidth=.8;ctx.stroke()}}
  else if(st.kind==='bags'){if(!bagSpr)bagSpr=[0,1,2].map(()=>{const c=mkC(32,32),g=c.getContext('2d');g.scale(2,2);sandDraw(g,0,0);return c});ctx.drawImage(bagSpr[(st.seed|0)%3],st.x-8,st.y-8,16,16)}
  else if(st.kind==='wire'){if(rg){ctx.translate(rg.x+Math.cos(rg.a)*rg.R,rg.y+Math.sin(rg.a)*rg.R);ctx.rotate(rg.a+Math.PI/2)}else{const vert=(structAt.get(st.i+W)||{}).kind==='wire'||(structAt.get(st.i-W)||{}).kind==='wire';ctx.translate(st.x,st.y);if(vert)ctx.rotate(Math.PI/2)}
    ctx.strokeStyle='rgba(150,152,144,.85)';ctx.lineWidth=.55;ctx.beginPath();for(let k=-3;k<=3;k++){const cx=k*2.3;ctx.moveTo(cx+2.2,0);ctx.ellipse(cx,0,2.2,3.6,0,0,6.29)}ctx.stroke();
    ctx.strokeStyle='rgba(118,120,112,.75)';ctx.lineWidth=.4;ctx.beginPath();ctx.moveTo(-8,-1.8);ctx.lineTo(8,-1.8);ctx.moveTo(-8,1.8);ctx.lineTo(8,1.8);ctx.stroke();
    ctx.fillStyle='rgba(150,152,144,.9)';for(let k=-7;k<8;k+=2.4){ctx.fillRect(k,-2.1,.6,.6);ctx.fillRect(k+1.2,1.5,.6,.6)}ctx.fillStyle='#4a3d2a';ctx.fillRect(-8.6,-.9,1.8,1.8);ctx.fillRect(6.8,-.9,1.8,1.8)}
  else if(st.kind==='hole'){ctx.translate(st.x,st.y);ctx.fillStyle='rgba(84,69,50,.85)';ctx.beginPath();ctx.ellipse(0,0,7,6,0,0,7);ctx.fill();ctx.fillStyle='rgba(62,50,37,.9)';ctx.beginPath();ctx.ellipse(.6,.6,4.8,4,0,0,7);ctx.fill();
    ctx.strokeStyle='rgba(122,102,74,.8)';ctx.lineWidth=1.4;ctx.beginPath();ctx.ellipse(0,0,7.2,6.2,0,0,7);ctx.stroke();const fw=(teams[st.team]||{fwd:-1}).fwd,BC=['#7d7052','#857756','#72674c'];
    for(let k=-1;k<=1;k++){ctx.save();ctx.rotate((fw<0?-Math.PI/2:Math.PI/2)+k*.6);ctx.translate(7.4,0);ctx.fillStyle=BC[k+1];ctx.beginPath();ctx.roundRect(-1.8,-3,3.6,6,1.6);ctx.fill();ctx.strokeStyle='rgba(44,36,24,.6)';ctx.lineWidth=.5;ctx.stroke();ctx.restore()}}
  else if(st.kind==='tent'){ctx.translate(st.x,st.y);const w=21,h=16;ctx.fillStyle='rgba(30,26,18,.28)';ctx.fillRect(-w/2+2,-h/2+2,w,h);
    ctx.strokeStyle='rgba(64,56,40,.8)';ctx.lineWidth=.5;ctx.beginPath();for(const[sx,sy]of[[-1,-1],[1,-1],[-1,1],[1,1]]){ctx.moveTo(sx*w/2,sy*h/2);ctx.lineTo(sx*(w/2+4),sy*(h/2+3))}ctx.stroke();
    ctx.fillStyle='#5d6248';ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,1.5);ctx.fill();ctx.fillStyle='#4e533c';ctx.fillRect(-w/2,0,w,h/2);ctx.strokeStyle='#3e4230';ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(-w/2,0);ctx.lineTo(w/2,0);ctx.stroke();
    ctx.fillStyle='#b5a886';ctx.fillRect(-3.4,-h/2+1.4,6.8,6.8);ctx.fillStyle='#8e2a22';ctx.fillRect(-1,-h/2+2.2,2,5.2);ctx.fillRect(-2.6,-h/2+3.8,5.2,2);ctx.fillStyle='#45493a';ctx.fillRect(w/2-3,-2.5,3,5);
    if(st.hp<st.maxhp*.5){ctx.fillStyle='rgba(44,38,26,.7)';for(let k=0;k<4;k++){ctx.beginPath();ctx.ellipse(((st.seed*7+k*13)%16)-8,((st.seed*3+k*7)%10)-5,2,1.2,k,0,7);ctx.fill()}}}
  ctx.restore()}
// camo net: drawn over whoever's under it, leafy and see-through
function drawCamo(st){ctx.save();ctx.translate(st.x,st.y);const r=9,sd=st.seed;ctx.fillStyle='rgba(66,72,48,.5)';ctx.beginPath();for(let k=0;k<10;k++){const a=k/10*6.283,r2=r*(.8+.25*Math.sin(sd+k*1.7));if(k)ctx.lineTo(Math.cos(a)*r2,Math.sin(a)*r2);else ctx.moveTo(Math.cos(a)*r2,Math.sin(a)*r2)}ctx.closePath();ctx.fill();
  const LC=['rgba(78,92,52,.78)','rgba(96,86,58,.72)','rgba(62,74,44,.78)','rgba(104,98,66,.62)'];for(let k=0;k<22;k++){const a=sd*3+k*2.39,d=r*.85*((k*37%11)/11);ctx.fillStyle=LC[k%4];ctx.beginPath();ctx.ellipse(Math.cos(a)*d,Math.sin(a)*d,2.2,1.2,a,0,7);ctx.fill()}
  ctx.strokeStyle='rgba(44,48,32,.35)';ctx.lineWidth=.35;ctx.beginPath();for(let k=-8;k<=8;k+=2.6){ctx.moveTo(k,-8);ctx.lineTo(k+3,8);ctx.moveTo(-8,k);ctx.lineTo(8,k+3)}ctx.stroke();ctx.restore()}
function bagTile(u,fw){const tx=Math.floor(u.x/T);for(const ty of[Math.floor(u.y/T)+fw,Math.floor(u.y/T)+2*fw])for(const dx of[0,1,-1]){const x=tx+dx,i=ty*W+x;if(x<2||ty<2||x>=W-2||ty>=H-2)continue;
    if(obst[i]||ground[i]===9||cost[0][i]!==1||structAt.get(i))continue;if([i,i+1,i-1,i+W,i-W].some(j=>bld[j]>=0))continue;if(units.some(o=>o.alive&&tileOf(o.x,o.y)===i))continue;return i}return -1}
// snipers dig a scrape with a camo net on the ground, or just net over on a roof
function sniperDig(u){if(now-u.lastCombat<8||u.vis.length)return false;const i=tileOf(u.x,u.y);if(structAt.get(u.f*N+i))return false;
  if(!u.dig||u.dig.i!==i)u.dig={i,t:now};const need=u.f===0?6:4;if(now-u.dig.t<need){u.building='dig';u.buildT=now;u.thought=u.f===0?'Digging in — a scrape, a few bags, a camo net over the top.':'Rigging a camo net over my spot on the roof.';return true}
  if(u.f===0&&bld[i]<0)addStruct('hole',u.team,0,i,{camo:true});else addStruct('camo',u.team,u.f,i);u.dig=null;u.thought='Dug in and netted over. Good luck spotting me now.';return false}
// hurt and out of bandages: walk back to a medic tent and wait there till patched
function seekTent(u){if(u.down||u.player||u.f!==0||u.vis.length||now-u.lastCombat<8||u.crewOf||u.inVeh)return false;const need=u.hp<u.maxHp*.55||(openW(u).length&&u.medkits<=0);
  if(!need&&!(u.tentGo&&u.hp<u.maxHp*.95)){u.tentGo=null;return false}const st=nearTent(u.team,u.x,u.y,30*T);if(!st){u.tentGo=null;return false}u.tentGo=st;const d=hyp(st.x-u.x,st.y-u.y);
  if(d<1.6*T){stopUnit(u);u.thought=`At the medic tent getting patched up — ${u.hp|0}/${u.maxHp}.`;return true}
  if(!u.path&&!u.pathPending)setGoal(u,0,nearW(0,st.x,st.y,2),false);u.thought=`Hurt bad. Falling back to the medic tent ${m15(d)}m away.`;return true}
function turretNear(team,x,y,r){return vehicles.find(v=>v.alive&&v.type==='turret'&&v.team===team&&hyp(v.x-x,v.y-y)<r)}
// the finished fort for a point: sandbag ring on the circle (four gaps), wire ring outside it, an MG nest facing the enemy, two medic tents at the back
function fortPlan(P,team){const key='plan'+team;if(P[key])return P[key];const fw=teams[team].fwd,r1=P.r/T+.6,r2=r1+3.5,jobs=[],seen=new Set();
  const add=(kind,x,y)=>{const i=tileOf(x,y);if(seen.has(i)||i<0||i>=N||bld[i]>=0||ground[i]===9||cost[0][i]!==1||obst[i])return;if([i+1,i-1,i+W,i-W].some(j=>bld[j]>=0))return;seen.add(i);jobs.push({kind,i})};
  const gap=(a,o)=>[0,Math.PI/2,Math.PI,-Math.PI/2].some(g=>Math.abs(angDiff(a+o,g))<.24);
  for(let a=0;a<6.283;a+=1/(r1*1.05))if(!gap(a,0))add('bags',P.x+Math.cos(a)*r1*T,P.y+Math.sin(a)*r1*T);
  for(let a=0;a<6.283;a+=1/(r2*1.05))if(!gap(a,.4))add('wire',P.x+Math.cos(a)*r2*T,P.y+Math.sin(a)*r2*T);
  add('turret',P.x,P.y+fw*(r1-1.6)*T);add('tent',P.x-2.4*T,P.y-fw*(r1-2.2)*T);add('tent',P.x+2.4*T,P.y-fw*(r1-2.2)*T);
  return P[key]=jobs}
const jobDone=j=>j.kind==='turret'?vehicles.some(v=>v.alive&&v.type==='turret'&&tileOf(v.x,v.y)===j.i):(structAt.get(j.i)||{}).kind===j.kind;
const jobBlocked=j=>{const st=structAt.get(j.i);return(st&&st.kind!==j.kind)||(!st&&!!obst[j.i])||vehicles.some(v=>v.alive&&v.type!=='turret'&&tileOf(v.x,v.y)===j.i)};
const BUILDTXT={bags:'Filling sandbags for the ring',wire:'Stringing barbed wire round the perimeter',turret:'Building the MG nest',tent:'Pitching a medic tent'};
function fortJob(u,P){if(u.f!==0||u.manning||u.down)return false;const jobs=fortPlan(P,u.team);let j=u.fjob;if(j&&(jobDone(j)||jobBlocked(j)))j=u.fjob=null;
  if(!j){const can=k=>k==='turret'?u.role==='eng'&&u.mats>=40:k==='tent'?u.role==='medic':u.role!=='medic';let bd=1e9;
    for(const q of jobs){if(!can(q.kind)||jobDone(q)||jobBlocked(q)||(q.by&&q.by!==u&&q.by.alive&&now-q.byT<25))continue;const pri=q.kind==='turret'?-60:q.kind==='tent'?-40:q.kind==='bags'?0:14,d=hyp(tcx(q.i)-u.x,tcy(q.i)-u.y)/T+pri;if(d<bd){bd=d;j=q}}
    if(!j)return false;u.fjob=j;j.t0=0}
  j.by=u;j.byT=now;const jx=tcx(j.i),jy=tcy(j.i),d=hyp(jx-u.x,jy-u.y);
  if(d>1.7*T){const dl=hyp(P.x-jx,P.y-jy)||1;if(u.fjobGoal!==j.i||(!u.path&&!u.pathPending)){u.fjobGoal=j.i;setGoal(u,0,nearW(0,jx+(P.x-jx)/dl*T,jy+(P.y-jy)/dl*T,2),true)}u.thought=`${BUILDTXT[j.kind]} at point ${P.n}.`;return true}
  stopUnit(u);u.goal={f:0,i:tileOf(u.x,u.y)};u.goalIsOrder=true;u.lookAng=Math.atan2(jy-u.y,jx-u.x);u.building=j.kind;u.buildT=now;if(!j.t0)j.t0=now;
  const need={bags:u.role==='eng'?2.5:4,wire:2.5,turret:u.spec?5:10,tent:10}[j.kind];if(now-j.t0<need){u.thought=`${BUILDTXT[j.kind]} — ${Math.ceil(need-(now-j.t0))}s.`;return true}
  if(units.some(o=>o.alive&&!o.inVeh&&tileOf(o.x,o.y)===j.i))return true;
  if(j.kind==='turret'){u.mats-=40;buildTurret(u.team,j.i);bark(u,'Gun nest ready!')}
  else if(j.kind==='tent'){addStruct('tent',u.team,0,j.i);bark(u,'Medic tent is up!',1);radio(u.team,`${u.sq.name}: Medic tent up at point ${P.n}. Wounded, fall back to it.`,jx,jy,'cmd')}
  else addStruct(j.kind,u.team,0,j.i);
  u.fjob=null;j.t0=0;return true}
function garrison(u,sq,P){if(u.recoverT>0||u.crewOf)return false;const k=sq.members.indexOf(u),fw=teams[u.team].fwd;
  // builders keep working toward the finished fort the whole time
  if((u.role==='eng'||u.role==='medic'||k%3===2)&&u.role!=='marks'&&u.role!=='at'&&fortJob(u,P))return true;
  if(u.role==='marks'||u.role==='medic'||u.role==='at')return false;
  if(k%3===0){const v=turretNear(u.team,P.x,P.y,16*T);if(v&&!(v.gunner&&v.gunner.alive&&!v.gunner.down&&v.gunner.manning===v)){v.gunner=u;u.manning=v;return true}}
  if(k%3===1){if(!u.patrol)u.patrol={a:rand()*6.28};
    if(!u.path&&!u.pathPending){u.patrol.a+=rr(.8,1.3);const r=rr(10,15)*T,i=nearW(0,P.x+Math.cos(u.patrol.a)*r,P.y+Math.sin(u.patrol.a)*r*.8+fw*4*T,6);if(i>=0)setGoal(u,0,i,true)}
    u.thought=`On patrol around point ${P.n}, checking the approaches.`;return true}
  return false}
function buildTurret(team,i){obst[i]=O_SAND;cost[0][i]=0;const v=mkVeh(team,'turret',i);v.ang=v.turret=team?Math.PI/2:-Math.PI/2;return v}
// manning a turret: stand behind it and let it work; leave only if it's gone or I'm badly hurt
function manThink(u){const v=u.manning;if(!v)return false;if(!v.alive||v.gunner!==u||u.hp<u.maxHp*.35||u.f!==0){if(v.gunner===u)v.gunner=null;u.manning=null;return false}
  const fw=teams[u.team].fwd,i=tileOf(v.x,v.y)-fw*W;if(tileOf(u.x,u.y)!==i){if(!u.path&&!u.pathPending)setGoal(u,0,i,true);u.thought='Getting on the MG nest.';return true}
  stopUnit(u);u.goalIsOrder=true;u.goal={f:0,i};u.aim=v.turret;u.thought=v.mgT?`On the gun — ${m15(hyp(v.mgT.x-v.x,v.mgT.y-v.y))}m, hosing them down.`:'Manning the MG nest. Nothing gets across that street.';return true}
function turretTick(v,dt){v.mg-=dt;v.percT-=dt;const g=v.gunner,ok=g&&g.alive&&!g.down&&g.manning===v&&hyp(g.x-v.x,g.y-v.y)<1.8*T;
  if(!ok){v.mgT=null;return}
  if(v.percT<=0){v.percT=.35;let mt=null,md=26*T;for(const e of units){if(!e.alive||e.team===v.team||e.inVeh||(e.down&&now-(e.lastShot??-99)>3))continue;const d=hyp(e.x-v.x,e.y-v.y);if(d>md||!canSee(v,e))continue;e.seenT[v.team]=now;intel(v.team,e);md=d;mt=e}v.mgT=mt}
  if(v.mgT&&!v.mgT.alive)v.mgT=null;if(!v.mgT)return;const a=Math.atan2(v.mgT.y-v.y,v.mgT.x-v.x);v.turret=turnTo(v.turret,a,dt*3);
  if(v.mg<=0&&Math.abs(angDiff(a,v.turret))<.1){if(v.mgBurst<=0)v.mgBurst=ri(8,16);v.mgBurst--;v.mg=v.mgBurst>0?.1:rr(.6,1.2);shoot(v,v.mgT,v.mgT.x,v.mgT.y);g.lastShot=now}}
// C4: walk up, set it (2.5s), back off, boom. Targets: enemy MG nests, knocked-out vehicles, and walls breachers want through
const charges=[];
function breachWall(f,i){const b=buildings[bld[i]];if(!b||b.collapsed||cell[f][i]!==C_WALL&&cell[f][i]!==C_WIN)return;cell[f][i]=C_FLOOR;cost[f][i]=1;
  if(b.wallN==null){b.wallN=0;for(let y=b.by;y<b.by+b.bh;y++)for(let x=b.bx;x<b.bx+b.bw;x++){const j=y*W+x;if(bld[j]===b.id&&(cell[0][j]===C_WALL||cell[0][j]===C_WIN))b.wallN++}}
  b.breaches=(b.breaches||0)+1;if(b.floors>1||b.roofLv){if(b.breaches>=Math.max(5,b.wallN*.28))setTimeout0(()=>collapse(b))}
  paintBreach(b,f,i);
  for(let k=0;k<20;k++)addP(4,tcx(i),tcy(i),f,{vx:rr(-90,90),vy:rr(-90,90),vz:rr(40,120),z:6,life:rr(.6,1.4),size:rr(2,4)})}
// a blown wall is a ragged gap: floor carried through from inside, the outer half opened to the street,
// snapped wall ends either side, and debris thrown mostly inward (some spills out onto the ground)
function paintBreach(b,f,i){const c=b.cF[f];if(!c)return;const g=c.getContext('2d'),X=b.bx*T,Y=b.by*T,x=(i%W)*T,y=Math.floor(i/W)*T,cx=x+T/2,cy=y+T/2;
  const inB=j=>j>=0&&j<N&&bld[j]===b.id&&cell[f][j]&&cell[f][j]!==C_ROOF,wallish=j=>j>=0&&j<N&&bld[j]===b.id&&isWallish(f,j);
  const hz=wallish(i-1)||wallish(i+1)||!(wallish(i-W)||wallish(i+W)),ins=(hz?[W,-W]:[1,-1]).filter(d=>inB(i+d)&&!isWallish(f,i+d));
  const dI=ins[0]||(hz?W:1),ix=dI===1?1:dI===-1?-1:0,iy=dI===W?1:dI===-W?-1:0,J=()=>rr(-1.8,1.8);
  g.save();g.setTransform(BS,0,0,BS,-X*BS,-Y*BS);
  if(ins.length){const j=i+dI;g.drawImage(c,((j%W)*T-X)*BS,(Math.floor(j/W)*T-Y)*BS,T*BS,T*BS,x,y,T,T)}
  if(ins.length===1){g.globalCompositeOperation='destination-out';g.beginPath(); // ragged edge just inside the old wall line
    const n=6,o=1.2;if(hz){const ey=cy-iy*o;g.moveTo(x,cy-iy*T);for(let k=0;k<=n;k++)g.lineTo(x+T*k/n,ey+J());g.lineTo(x+T,cy-iy*T)}else{const ex=cx-ix*o;g.moveTo(cx-ix*T,y);for(let k=0;k<=n;k++)g.lineTo(ex+J(),y+T*k/n);g.lineTo(cx-ix*T,y+T)}
    g.closePath();g.fill();g.globalCompositeOperation='source-over'}
  // snapped wall ends where the wall carries on
  for(const a of hz?[1,-1]:[W,-W]){if(!wallish(i+a))continue;const s=a===1||a===W?1:-1,L=rr(2.5,5.5);
    const ex=hz?cx+s*T/2:cx,ey=hz?cy:cy+s*T/2,ux=hz?-s:0,uy=hz?0:-s,px=hz?0:1,py=hz?1:0;
    g.fillStyle='#1c1a18';g.beginPath();g.moveTo(ex+px*2.6,ey+py*2.6);g.lineTo(ex+ux*(L+rr(0,2))+px*2.4,ey+uy*(L+rr(0,2))+py*2.4);g.lineTo(ex+ux*(L*.6)+px*J()*.5,ey+uy*(L*.6)+py*J()*.5);g.lineTo(ex+ux*(L+rr(-1,1.5))-px*2.4,ey+uy*(L+rr(-1,1.5))-py*2.4);g.lineTo(ex-px*2.6,ey-py*2.6);g.closePath();g.fill();
    g.fillStyle='#4d483f';g.fillRect(ex+ux*L*.5-.6,ey+uy*L*.5-.6,1.2,1.2)}
  // dust and debris blown in through the hole
  const col=b.mat?['#6e6a62','#5e5b55','#4a4743','#7a756b']:['#6e6a62','#7a6f5e','#5e5246','#4a4743'];
  {const gr=g.createRadialGradient(cx+ix*T*.6,cy+iy*T*.6,0,cx+ix*T*.6,cy+iy*T*.6,T*1.1);gr.addColorStop(0,'rgba(128,120,104,.22)');gr.addColorStop(1,'rgba(128,120,104,0)');g.fillStyle=gr;g.fillRect(x-T+ix*T,y-T+iy*T,T*3,T*3)}
  for(let k=0;k<11;k++){const t=rr(.15,1.6)**1.3,sx=cx+ix*t*T+(hz?rr(-.6,.6)*T:0)+J(),sy=cy+iy*t*T+(hz?0:rr(-.6,.6)*T)+J(),r=rr(.8,2.6)*(1.3-t*.35);
    g.fillStyle='rgba(20,18,16,.35)';g.beginPath();g.ellipse(sx+.8,sy+.9,r,r*.8,0,0,7);g.fill();g.fillStyle=pick(col);g.beginPath();g.moveTo(sx+r,sy);for(let q=1;q<5;q++){const an=q/5*6.283+rr(-.3,.3),rq=r*rr(.6,1.1);g.lineTo(sx+Math.cos(an)*rq,sy+Math.sin(an)*rq)}g.closePath();g.fill()}
  g.restore();
  if(f===0&&ins.length===1&&bld[i-dI]<0)withDecal(0,cx-ix*T,cy-iy*T,d=>{for(let k=0;k<7;k++){const t=rr(.6,1.5),sx=cx-ix*t*T+(hz?rr(-.6,.6)*T:0),sy=cy-iy*t*T+(hz?0:rr(-.6,.6)*T),r=rr(.8,2.2);d.fillStyle=pick(col);d.beginPath();d.moveTo(sx+r,sy);for(let q=1;q<5;q++){const an=q/5*6.283+rr(-.3,.3);d.lineTo(sx+Math.cos(an)*r,sy+Math.sin(an)*r)}d.closePath();d.fill()}})}
// deferred so a collapse never happens in the middle of the explosion loop that caused it
const later=[];function setTimeout0(fn){later.push(fn)}
// too many holes: upper floors and the roof come down. People upstairs fall with it.
function collapse(B){if(B.collapsed)return;B.collapsed=true;B.ruin=true;const X=B.bx*T,Y=B.by*T,BW=B.bw*T,BH=B.bh*T;
  for(let y=B.by;y<B.by+B.bh;y++)for(let x=B.bx;x<B.bx+B.bw;x++){const i=y*W+x;if(bld[i]!==B.id)continue;for(let f=1;f<NF;f++){cell[f][i]=0;cost[f][i]=0}tileTop[i]=0}
  for(const u of units){if(!u.alive||u.inVeh||u.f===0||bld[tileOf(u.x,u.y)]!==B.id)continue;u.f=0;stopUnit(u);const dm=rr(25,70);
    if(dm>=u.hp)kill(u,null,2,`${u.name} get buried when the building came down`,rr(0,6.28),'body');else{u.hp-=dm;addWound(u,pick(['legL','legR','torso']));setDown(u);u.thought='The floor just… went. Everything came down with me.'}}
  const c=mkC(BW*2,BH*2),g=c.getContext('2d');g.setTransform(2,0,0,2,-X*2,-Y*2);
  for(let y=B.by;y<B.by+B.bh;y++)for(let x=B.bx;x<B.bx+B.bw;x++){const i=y*W+x;if(bld[i]!==B.id||rand()<.35)continue;
    for(let k=0;k<3;k++){g.fillStyle=pick(['#5e5b55','#4a4743','#6e6a62','#3b2f25','#57493a']);g.beginPath();const cx=x*T+rr(0,T),cy=y*T+rr(0,T);g.moveTo(cx,cy);for(let q=0;q<5;q++)g.lineTo(cx+rr(-5,5),cy+rr(-5,5));g.fill()}
    if(rand()<.15){g.strokeStyle='#3b2a1c';g.lineWidth=1.6;g.beginPath();g.moveTo(x*T+rr(0,T),y*T+rr(0,T));g.lineTo(x*T+rr(-8,T+8),y*T+rr(-8,T+8));g.stroke()}}
  B.cR=c;B.floors=1;B.roofLv=0;B.roofSpots=null;if(B.viewF!=null)B.viewF=0;
  const mx=X+BW/2,my=Y+BH/2;booms.push({x:mx,y:my,r:Math.max(BW,BH)*.7,t:0,max:1.2,f:0});sfx('boom',mx,my);
  for(let k=0;k<70;k++)addP(7,mx+rr(-BW/2,BW/2),my+rr(-BH/2,BH/2),0,{vx:rr(-25,25),vy:rr(-25,25),life:rr(2,4.5),size:rr(10,22)});
  radio(0,`Command: The ${bName(B).toLowerCase()} at ${grid(mx,my)} just came down!`,mx,my,'bad')}
// bomb craters: a scorched ring and a lip of earth that gives a little cover
// bomb craters: drawn once to a sprite tinted by the ground they hit (asphalt, paving, grass, dirt), semi-transparent, and they fade out
const craters=[];
function crater(x,y,R=4.6){const i0=tileOf(x,y),gr=ground[i0];if(gr===9||bld[i0]>=0)return;scorch(0,x,y,R*.5*T);const r=R*.45*T,S=Math.ceil(r*5.2),c=mkC(S*2,S*2),g=c.getContext('2d');g.scale(2,2);g.translate(S/2,S/2);
  const hard=gr===1||gr===2||gr===3||gr===5,grass=gr===4||gr===7,base=gr===1?[66,66,64]:hard?[98,95,88]:grass?[74,76,50]:[100,84,58],col=(k,a)=>`rgba(${base.map(v=>Math.min(235,Math.round(v*k))).join(',')},${a})`;
  let G=g.createRadialGradient(-r*.18,-r*.18,0,0,0,r*1.2);G.addColorStop(0,col(.6,.7));G.addColorStop(.55,col(.75,.55));G.addColorStop(.82,col(1.3,.5));G.addColorStop(1,col(1.3,0));g.fillStyle=G;g.beginPath();g.arc(0,0,r*1.2,0,7);g.fill();
  G=g.createRadialGradient(r*.25,r*.25,0,0,0,r);G.addColorStop(0,'rgba(0,0,0,0)');G.addColorStop(1,col(.5,.25));g.fillStyle=G;g.beginPath();g.arc(0,0,r,0,7);g.fill();
  for(let k=0;k<(hard?9:7);k++){const a=rr(0,6.28),l=r*rr(1.5,2.5);let px=Math.cos(a)*r*.85,py=Math.sin(a)*r*.85;g.strokeStyle=hard?col(.55,.6):col(.85,.35);g.lineWidth=hard?rr(.5,1):rr(1,2.2);g.beginPath();g.moveTo(px,py);
    for(let q=0;q<4;q++){const aa=a+rr(-.4,.4),st=(l-r*.85)/4;px+=Math.cos(aa)*st;py+=Math.sin(aa)*st;g.lineTo(px,py)}g.stroke()}
  for(let k=0;k<(hard?22:38);k++){const a=rr(0,6.28),d=r*rr(.95,2.4),sz=hard?rr(1.4,3.4):rr(.7,2.1),cx=Math.cos(a)*d,cy=Math.sin(a)*d;g.fillStyle=col(rr(.75,1.35),rr(.45,.8));g.beginPath();
    if(hard){g.moveTo(cx,cy);for(let q=0;q<4;q++)g.lineTo(cx+rr(-sz,sz),cy+rr(-sz,sz))}else g.arc(cx,cy,sz,0,7);g.fill()}
  if(grass)for(let k=0;k<16;k++){const a=rr(0,6.28),d=r*rr(1,1.7);g.fillStyle=`rgba(${rr(56,70)|0},${rr(70,84)|0},${rr(38,48)|0},.75)`;g.beginPath();g.ellipse(Math.cos(a)*d,Math.sin(a)*d,rr(1.5,3.2),rr(.8,1.5),a,0,7);g.fill()}
  for(let k=0;k<10;k++){const a=rr(0,6.28),d=r*rr(0,.65);g.fillStyle=col(rr(.55,.8),.55);g.beginPath();g.arc(Math.cos(a)*d,Math.sin(a)*d,rr(.5,1.3),0,7);g.fill()}
  const tiles=[];for(const j of[i0+1,i0-1,i0+W,i0-W,i0+W+1,i0-W-1]){if(j<0||j>=N||bld[j]>=0||obst[j]||ground[j]===1||ground[j]===9||rand()<.35)continue;obst[j]=O_RUBBLE;cost[0][j]=4;tiles.push(j)}
  craters.push({x,y,S,c,t0:now,life:140,tiles})}
function crateTick(){for(let k=craters.length-1;k>=0;k--){const c=craters[k];if(now-c.t0<c.life)continue;for(const j of c.tiles)if(obst[j]===O_RUBBLE){obst[j]=0;cost[0][j]=ground[j]===9?5:1}craters.splice(k,1)}}
// the big ones: thunder, a shockwave, a column of dirt and dust, and the camera shakes
let shake=0;
function bigBlast(x,y){sfx('bomb',x,y);const k=1/(1+(hyp(x-cam.x,y-cam.y)*cam.z/520)**2);shake=Math.max(shake,20*k);booms.push({x,y,r:9.5*T,t:0,max:1.2,f:0});
  for(let q=0;q<36;q++){const a=rr(0,6.28),sp=rr(10,70);addP(7,x+rr(-T,T),y+rr(-T,T),0,{vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:rr(3,6.5),size:rr(14,32)})}
  for(let q=0;q<40;q++){const a=rr(0,6.28),sp=rr(80,300);addP(4,x,y,0,{vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,vz:rr(120,320),z:4,life:rr(1.5,3),size:rr(1.5,4)})}}
function updateCharges(){while(later.length)later.shift()();for(let k=charges.length-1;k>=0;k--){const c=charges[k];if(now<c.t)continue;charges.splice(k,1);
  explode(c.x,c.y,c.f,3,230,c.src,'a C4 charge');if(c.target&&c.target.alive&&hyp(c.target.x-c.x,c.target.y-c.y)<3*T)destroyVeh(c.target,c.src);if(c.wall)breachWall(c.wall.f,c.wall.i)}}
function drawC4(c){ctx.save();ctx.translate(c.x,c.y);drawShapes(ctx,[sR(-2.6,-1.8,5.2,3.6,.4,'#6b6a4e'),sR(-2.6,-.4,5.2,.8,.1,'#2a2a26')],'thin',.35);if((now*4|0)%2){ctx.fillStyle='#ff3b2a';ctx.beginPath();ctx.arc(1.6,-1,.7,0,7);ctx.fill()}ctx.restore()}
function c4Think(u){const op=u.c4op;
  if(u.rushT&&now<u.rushT&&!u.vis.length){if(u.path||u.pathPending){u.thought="Through the hole while they're still deaf. Go!";return true}
    // inside: keep hunting room to room for the ones we know are in here
    if(u.rushB!=null){let t=null,td=1e9;for(const c of teams[u.team].intel.values()){if(!c.ref.alive||c.veh||bld[tileOf(c.ref.x,c.ref.y)]!==u.rushB)continue;const d=hyp(c.ref.x-u.x,c.ref.y-u.y)+Math.abs(c.ref.f-u.f)*6*T;if(d<td){td=d;t=c.ref}}
      if(t){setGoal(u,t.f,tileOf(t.x,t.y),false);u.thought='Room to room. One more in here somewhere.';return true}u.rushB=null;u.rushT=0;bark(u,'Building clear!',1)}}
  if(op){if(u.hp<u.maxHp*.5&&op.stage!=='away'){u.c4op=null;return false}
    if(op.stage==='go'){if(op.wall&&now-(u.shotAt?.t??-99)<1){u.c4op=null;u.flankT=now+40;u.thought="They've spotted me — flank's blown. Back to cover.";return false}if(u.vis.length)return false;if(hyp(u.x-op.px,u.y-op.py)<1.3*T){op.stage='plant';op.t=now;stopUnit(u)}else{if(!u.path&&!u.pathPending)setGoal(u,0,op.pi,false);u.thought=op.door?"Working round to the back door.":op.wall?"Working round the side. They're watching the doors, not the walls.":`Moving up on the ${VNAME[op.target.type]} with a charge.`;return true}}
    if(op.door&&op.stage==='plant'){const B=buildings[op.door.b],sp=B.spots[0];if(!sp.length){u.c4op=null;return false}const tgt=sp.reduce((a,j)=>hyp(tcx(j)-op.x,tcy(j)-op.y)<hyp(tcx(a)-op.x,tcy(a)-op.y)?j:a);
      if(cell[0][op.door.i]===C_DOOR&&!door[0][op.door.i])openDoor(0,op.door.i,u);if(u.flashes>0){u.flashes--;throwNade(u,'flash',tcx(tgt),tcy(tgt));bark(u,'Flash out!',1)}op.stage='flash';op.t=now;op.tgt=tgt;return true}
    if(op.stage==='flash'){if(now-op.t<1.7){u.thought='Flash is in. Wait for it…';return true}u.c4op=null;setGoal(u,0,op.tgt,false);u.rushT=now+20;u.rushB=op.door.b;u.boost=1.8;u.sprint=now+1.5;bark(u,'GO GO GO!',1);u.thought="In while they're blind. Clear every corner.";return true}
    if(op.stage==='plant'){u.lookAng=Math.atan2(op.y-u.y,op.x-u.x);if(now-op.t<2.5){u.thought='Setting the charge…';return true}
      charges.push({x:op.x,y:op.y,f:0,t:now+4,src:u,team:u.team,target:op.target,wall:op.wall});u.c4--;op.stage='away';const dx=u.x-op.x,dy=u.y-op.y,d=hyp(dx,dy)||1,i=nearW(0,u.x+dx/d*5*T,u.y+dy/d*5*T,4);
      if(i>=0)setGoal(u,0,i,false);u.boost=1.6;bark(u,'Charge set! Clear, CLEAR!',1);u.thought='Charge is live. Getting clear.';return true}
    if(op.stage==='away'){if(charges.some(c=>c.src===u)){u.thought='Waiting for the bang…';return true}u.c4op=null;
      if(op.wall&&cell[0][op.wall.i]===C_FLOOR){const B=buildings[bld[op.wall.i]],sp=B.spots[0],tgt=sp.length?sp.reduce((a,j)=>hyp(tcx(j)-op.x,tcy(j)-op.y)<hyp(tcx(a)-op.x,tcy(a)-op.y)?j:a):op.wall.i;
        setGoal(u,0,tgt,false);u.rushT=now+20;u.rushB=B.id;u.boost=1.8;u.sprint=now+1.5;bark(u,'BREACH! BREACH!',1);u.thought="Through the hole while they're still deaf. Go!";return true}
      return false}}
  if(u.vis.some(e=>!e.down&&!indoors(e))||(u.role!=='eng'&&u.role!=='shotgun')||u.f!==0||now<(u.c4T||0)||u.manning)return false;u.c4T=now+5;
  if(u.c4>0)for(const v of vehicles){if(!v.alive||v.team===u.team||!(v.type==='turret'||v.disabled))continue;const d=hyp(v.x-u.x,v.y-u.y);if(d>18*T)continue;
    const i=nearW(0,v.x+(u.x-v.x)/d*1.4*T,v.y+(u.y-v.y)/d*1.4*T,3);if(i<0)continue;u.c4op={stage:'go',pi:i,px:tcx(i),py:tcy(i),x:v.x,y:v.y,target:v};setGoal(u,0,i,false);
    u.thought=`Enemy ${VNAME[v.type]} ${m15(d)}m out. One charge and it's scrap.`;return true}
  return u.role==='shotgun'&&flankThink(u)}
// no charge (or no good wall): the door on the side they aren't watching, a flashbang through it, then in
function doorFlank(u,B,n){const tm=teams[u.team];let best=null,bs=-1e9;
  for(const i of B.doors[0]){for(const d of[1,-1,W,-W]){const j=i+d;if(bld[j]>=0||cost[0][j]!==1)continue;let seen=0;for(const c of tm.intel.values())if(now-c.t<20&&!c.veh&&hyp(c.x-tcx(j),c.y-tcy(j))<6*T)seen++;
    const sc=-seen*2-hyp(tcx(j)-u.x,tcy(j)-u.y)/T*.05+rand()*.5;if(sc>bs){bs=sc;best={i,j}}}}
  if(!best)return false;u.c4op={stage:'go',door:{b:B.id,i:best.i},pi:best.j,px:tcx(best.j),py:tcy(best.j),x:tcx(best.i),y:tcy(best.i)};setGoal(u,0,best.j,false);
  u.thought=`${NUMW[n]||n} of them in that ${bName(B).toLowerCase()}. Round the back, flash the door, and in.`;return true}
// breachers on their own: pick an enemy-held building with a few in it, go round the side, blow a wall, and clear it alone
function scanBld(u,B){if(now<(u.scanT||0)||!B)return null;u.scanT=now+30;let n=0;
  for(const e of units){if(!e.alive||e.team===u.team||e.inVeh||bld[tileOf(e.x,e.y)]!==B.id||onRoof(e))continue;n++;intel(u.team,e)}
  B.scan={team:u.team,n,t:now,x:(B.bx+B.bw/2)*T,y:(B.by+B.bh/2)*T};bark(u,n?`Scanner: ${NUMW[n]||n} inside.`:'Scanner says it\'s empty.',1);
  if(u.team===0)radio(0,`${u.sq.name}: ${u.name} scanned the ${bName(B).toLowerCase()} at ${grid(B.scan.x,B.scan.y)} — ${n?n+' hostile'+(n>1?'s':'')+' inside':'empty'}.`,B.scan.x,B.scan.y,'cmd');return n}
function drawScans(){for(const B of buildings){const S=B.scan;if(!S||S.team!==0||now-S.t>12)continue;const a=clamp((12-(now-S.t))/2,0,1),p=Math.min(1,(now-S.t)/.8);
  ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=`rgba(${TEAMC[0].rgb},${.9-p*.6})`;ctx.lineWidth=2/cam.z;ctx.strokeRect(B.bx*T-4*p,B.by*T-4*p,B.bw*T+8*p,B.bh*T+8*p);
  const fs=13/cam.z,t=S.n?`${S.n} HOSTILE${S.n>1?'S':''} INSIDE`:'CLEAR';ctx.font=`700 ${fs}px Rajdhani,sans-serif`;ctx.textAlign='center';const w=ctx.measureText(t).width+fs;
  ctx.fillStyle='rgba(14,16,15,.82)';ctx.fillRect(S.x-w/2,B.by*T-fs*1.9,w,fs*1.4);ctx.fillStyle=S.n?'#e8742a':'#8fc46a';ctx.fillText(t,S.x,B.by*T-fs*.8);ctx.restore()}}
function flankThink(u){const o=u.sq.order;if(u.hp<u.maxHp*.5||!o||o.type==='clear'||u.sq.plan||now<(u.flankT||0))return false;u.flankT=now+rr(6,10);
  const tm=teams[u.team],cnt={};for(const c of tm.intel.values()){if(now-c.t>20||c.veh||!c.ref.alive)continue;const b=bld[tileOf(c.x,c.y)];if(b>=0&&hyp(c.x-u.x,c.y-u.y)<35*T)cnt[b]=(cnt[b]||0)+1}
  if(now-(u.lastHit??-99)<6)return false;let bb=-1;for(const b in cnt)if(cnt[b]<=4&&(bb<0||cnt[b]>cnt[bb]))bb=+b;if(bb<0)return false;const B=buildings[bb];
  // check with the scanner before committing; too many inside and it's a job for a whole squad
  if(hyp((B.bx+B.bw/2)*T-u.x,(B.by+B.bh/2)*T-u.y)<22*T){const n=scanBld(u,B);if(n!=null){cnt[bb]=n;if(!n)return false;if(n>4){addCall(u,'bld',(B.bx+B.bw/2)*T,(B.by+B.bh/2)*T,{b:bb,n});u.thought=`Scanner reads ${n} in there. Not going in alone.`;return false}}}
  if(!(u.c4>0))return doorFlank(u,B,cnt[bb]);
  let wi=-1,ws=-1e9,wo=-1;for(let y=B.by;y<B.by+B.bh;y++)for(let x=B.bx;x<B.bx+B.bw;x++){const i=y*W+x;if(bld[i]!==bb||cell[0][i]!==C_WALL)continue;
    for(const[dO,side]of[[1,1],[-1,1],[W,0],[-W,0]]){const j=i+dO,k=i-dO;if(bld[j]>=0||cost[0][j]!==1||bld[k]!==bb||cell[0][k]!==C_FLOOR)continue;
      let seen=0;for(const c of tm.intel.values())if(now-c.t<20&&hyp(c.x-tcx(j),c.y-tcy(j))<5*T)seen++;const sc=side*2-seen*1.5-hyp(tcx(j)-u.x,tcy(j)-u.y)/T*.03+rand()*.5;if(sc>ws){ws=sc;wi=i;wo=j}}}
  if(wi<0||ws<-3)return doorFlank(u,B,cnt[bb]);u.c4op={stage:'go',pi:wo,px:tcx(wo),py:tcy(wo),x:tcx(wi),y:tcy(wi),wall:{f:0,i:wi}};setGoal(u,0,wo,false);
  u.thought=`${NUMW[cnt[bb]]||cnt[bb]} of them in that ${bName(B).toLowerCase()}. Going round the side alone with C4. Lucky day or last day.`;return true}
function orderThink(u){
  const sq=u.sq,o=sq.order;
  if(u.recoverT>0){stopUnit(u);u.thought=`Back on my feet, barely. Bandages holding. Need a minute before I can move.`;return}
  if(!o){u.thought='No orders yet. Watching my sector.';return}
  // commitment: a move to cover or away from fire is seen through for a few seconds before orders take over again
  if(!u.goalIsOrder&&now<(u.commitT||0)&&(u.path||u.pathPending))return;
  if(now-u.lastCombat<9){const th=nearestThreat(u,30);if(th){u.lookAng=Math.atan2(th.y-u.y,th.x-u.x);if(u.path&&!u.goalIsOrder)return;
    if(coverOf(u,th.x,th.y)<.45&&now>(u.coverLockT||0)){const c=findCover(u,th,true);if(c&&c.c>=.45){setGoal(u,c.f,c.i,false);u.coverLockT=now+4;u.thought=`Lost sight of them — settling in behind ${c.name}, watching where they were.`;return}}}
    if(!u.path)u.thought='Lost sight of them. Holding here, weapon on where they were.';return}
  if(u.orderStamp!==sq.orderStamp||!u.goalIsOrder||(!u.path&&!u.pathPending&&!atGoal(u)&&now-u.pathFailT>4)){u.orderStamp=sq.orderStamp;const g=goalFor(sq,sq.members.indexOf(u),u);u.why=g.why;setGoal(u,g.f,g.i,true)}
  const tm=teams[u.team];let near=null,nd=26*T;
  for(const c of tm.intel.values()){if(now-c.t>6||!c.ref.alive)continue;const d=hyp(c.x-u.x,c.y-u.y);if(d<nd){nd=d;near=c}}
  if(near&&now-near.t<3&&(u.wep===WEP.lmg||u.wep===WEP.rifle)&&u.mag+u.reserve>u.wep.mag*2&&nd<u.wep.range*T&&canSee(u,near)){
    u.suppPt={x:near.x,y:near.y,t:now};u.thought=`Lost sight of them — laying suppressive fire on their last position.`;return}
  const P=o.pt!=null?points[o.pt]:null,pn=P?`point ${P.n} (${P.name})`:grid(o.x,o.y);
  if(P&&P.owner===u.team&&now-u.lastCombat>20&&!near&&garrison(u,sq,P))return;
  if(atGoal(u)){
    if(u.role==='marks'&&sniperDig(u))return;
    const i=u.goal.i;let wa=null;for(const[n,a]of[[1,0],[-1,Math.PI],[W,Math.PI/2],[-W,-Math.PI/2]])if(cell[u.f][i+n]===C_WIN||(u.why==='roof'&&cell[u.f][i+n]!==C_ROOF&&cell[u.f][i+n]!==C_STAIR))wa=a;
    if(u.why==='ambush'){let ra=null;for(let r=1;r<=3&&ra==null;r++)for(const[n,a]of[[1,0],[-1,Math.PI],[W,Math.PI/2],[-W,-Math.PI/2]])if(ground[i+n*r]===1)ra=a;wa=ra}
    if(u.lookAng==null||u.lookStamp!==i){u.lookStamp=i;u.lookAng=wa!=null?wa:(u.team?Math.PI/2:-Math.PI/2)+rr(-.8,.8)}
    if(near&&u.why!=='ambush')u.lookAng=Math.atan2(near.y-u.y,near.x-u.x);
    const fl=u.f===0?'the ground floor':u.f===1?'the 2nd floor':'the 3rd floor';
    u.thought=u.why==='hide'?`Tucked into the treeline with a long view toward ${pn}. Nobody sees me until I fire.`:u.why==='roof'?`Up on the roof near ${pn}. Clear sightlines — and nobody ever looks up.`
      :u.why==='ambush'?`Tucked in by the road with my launcher. Anything with wheels or tracks comes through here, it's mine.`
      :u.role==='medic'?`Holding near ${pn}, watching for anyone who goes down.`
      :o.type==='clear'?(near?`Holding ${fl}. Contact reported ${m15(nd)}m out — watching for them.`:`Room's clear. Holding ${fl}${wa!=null?' by a window, eyes on the street':''}.`)
      :(near?`Holding ${pn}. Contacts ${m15(nd)}m out.`:`In position at ${pn}. Holding.`);return}
  u.lookAng=null;
  if(near)u.thought=`Contact reported ${m15(nd)}m away — moving up carefully.`;
  else u.thought=u.why==='hide'?`Heading for a hidden spot with a long view near ${pn}.`:u.why==='roof'?`Heading for a rooftop near ${pn} — want the high ground.`:u.why==='ambush'?`Looking for a spot by the road near ${pn} to wait for vehicles.`:o.type==='clear'?`Moving to clear the building near ${pn}.`:`Moving to ${pn}.`}

function startDoor(u,f,i){
  const nx=u.path[u.pi+1],nI=nx!==undefined?nx%N:-1,intoBld=nI>=0&&bld[nI]>=0;let plan='open';
  if(intoBld&&u.panicT<=0&&!u.down&&!u.dragging){
    const b=buildings[bld[i]],sus=suspicion(u.team,b),obj=u.sq.order&&u.sq.order.type==='clear'&&u.sq.order.bld===b.id;
    if(u.role==='shotgun'&&u.flashes>0&&(sus>=1||obj||rand()<.6)){plan='flash';u.thought='Breacher up. Flash in, then I go through first.'}
    else if(u.role==='shotgun'){plan='kick';u.thought='Kicking it in — shotgun first through the door.'}
    else if(sus>=1&&u.flashes>0&&rand()<.55+u.brave*.4){plan='flash';u.thought=`${sus>=2?'Hostiles spotted in there':'Heard movement on the other side'} — flashing the room before I go in.`}
    else if(sus>=2&&u.frags>0&&u.brave>.5){plan='frag';u.thought='Confirmed hostiles behind this door. Frag first.'}
    else if(obj&&u.flashes>0&&rand()<.25){plan='flash';u.thought="Can't hear anything, but it's the objective. Not taking chances — flashbang."}
    else{plan='quiet';u.thought=sus>0?(u.flashes?'Might be someone in there. Opening it slow, rifle up.':"Could be someone inside and I'm out of flashes. Opening it slow…"):'Quiet on the other side. Opening it slow, checking corners.'}}
  u.doorOp={plan,f,i,t:0};if(plan==='flash'||plan==='frag')doorHold.set(f*N+i,{t:now+(plan==='flash'?2.1:3.3),team:u.team})}
function openDoor(f,i,u){if(!door[f][i]){door[f][i]=1;if(u)sfx('door',u.x,u.y)}}
function handleDoor(u,dt){
  const op=u.doorOp;op.t+=dt;u.moving=false;const dx=tcx(op.i),dy=tcy(op.i);u.aim=turnTo(u.aim,Math.atan2(dy-u.y,dx-u.x),dt*6);
  if(op.plan==='open'){openDoor(op.f,op.i,u);u.doorOp=null;return}
  if(op.plan==='kick'){if(op.t>.25){openDoor(op.f,op.i,u);noise(u.x,u.y,u.f,u.team,.6);u.doorOp=null;u.boost=1.8;bark(u,'BREACHING!')}return}
  if(op.plan==='quiet'){if(op.t>.5)openDoor(op.f,op.i,u);if(op.t>1.3)u.doorOp=null;return}
  if(op.t>.3)openDoor(op.f,op.i,u);
  if(op.t>.5&&!op.thrown){op.thrown=1;const a=Math.atan2(dy-u.y,dx-u.x),bx=dx+Math.cos(a)*2.6*T,by=dy+Math.sin(a)*2.6*T;
    if(op.plan==='flash'){u.flashes--;throwNade(u,'flash',bx,by);bark(u,'Flashbang out!')}else{u.frags--;throwNade(u,'frag',bx,by);bark(u,pick(VL.frag))}}
  if(op.t>(op.plan==='flash'?2:3.2)){u.doorOp=null;u.boost=1.6;bark(u,'GO GO GO!');u.thought=op.plan==='flash'?"Flash popped — pushing in while they're blind.":'Frag cooked off — moving in.'}}

function stepMove(u,dt){
  if(u.doorOp){handleDoor(u,dt);return}
  const p=u.path;if(!p||u.pi>=p.length){u.moving=false;if(p)u.path=null;return}
  const node=p[u.pi],nf=(node/N)|0,ni=node-nf*N;
  if(nf!==u.f){u.f=nf;u.pi++;return}
  const tx=tcx(ni),ty=tcy(ni),dx=tx-u.x,dy=ty-u.y,d=hyp(dx,dy);
  if(cell[nf][ni]===C_DOOR&&d<T*1.3){const h=doorHold.get(nf*N+ni);if(h&&h.t>now&&h.team===u.team){u.moving=false;u.thought='Stacked on the door — waiting for the bang.';return}
    if(!door[nf][ni]){startDoor(u,nf,ni);return}}
  let sp=24;if(u.target)sp=20;if(u.boost>0||u.panicT>0||u.aidT)sp=40;if(u.hp<45)sp*=.7;if(hasW(u,'legL')||hasW(u,'legR'))sp*=.75;if(u.recoverT>0)sp*=.55;
  if(u.corps)sp*=1.4;if(u.dragging)sp=u.corps?24:15;if(u.down)sp=0;if(cost[nf][ni]>=4)sp*=.5;if(nf===0&&obst[ni]===O_WIRE){sp*=.4;if(rand()<dt*.5){damageUnit(u,3,pick(['legL','legR']),null,1,u.mvAng);if(rand()<.4)bark(u,pick(['Wire!','Caught on the wire!','Agh — the wire!']))}}if(u.blind>0)sp*=.3;if(!sp){u.moving=false;return}
  // waypoints count as reached when close, and one that can't be reached for 1.5s is skipped — stops crowds deadlocking on a shared tile
  const last=u.pi===p.length-1;if(d<(last?2:T*.55)){u.pi++;u.stuckT=0;return}
  if(d<(u.lastD??1e9)-.5){u.lastD=d;u.stuckT=0}else if((u.stuckT=(u.stuckT||0)+dt)>1.5){u.pi++;u.stuckT=0;u.lastD=1e9;return}
  const st=sp*dt;if(d<=st){u.x=tx;u.y=ty;u.pi++;u.lastD=1e9}else{u.x+=dx/d*st;u.y+=dy/d*st}u.moving=true;u.mvAng=Math.atan2(dy,dx);
  if(openW(u).length&&rand()<dt*2)splatDot(u.f,u.x+rr(-3,3),u.y+rr(-3,3),rr(.8,1.8))}
function tryMove(u,dx,dy){const nx=u.x+dx,ny=u.y+dy;if(cost[u.f][tileOf(nx,u.y)])u.x=nx;if(cost[u.f][tileOf(u.x,ny)])u.y=ny}
function releaseDrag(u){u.dragTo=null;if(u.dragging){u.dragging.draggedBy=null;u.dragging=null}}

// downed soldiers (and medics dragging someone) fight with the sidearm; the main gun keeps its own ammo
function swapWep(u,toP){if(toP){u.prim={wep:u.wep,mag:u.mag,reserve:u.reserve};u.wep=WEP.pistol;u.mag=u.pMag??12;u.reserve=u.pRes??60}else if(u.prim){u.pMag=u.mag;u.pRes=u.reserve;u.wep=u.prim.wep;u.mag=u.prim.mag;u.reserve=u.prim.reserve;u.prim=null}u.reload=0;u.burst=0}
function updateUnit(u,dt){
  {const tg=u.target,sg=u.role==='shotgun'&&!u.down&&tg&&!tg.type,dT=sg?hyp(tg.x-u.x,tg.y-u.y)/T:0;
   const wp=!!(u.down||(u.dragging&&u.role==='medic')||(sg&&(u.wep===WEP.pistol?dT>6:dT>8.5)));if(wp!==(u.wep===WEP.pistol))swapWep(u,wp)}
  if(u.throwPend&&now>=u.throwPend.at){const t=u.throwPend;u.throwPend=null;if(!u.down)spawnNade(u,t.kind,t.tx,t.ty)}
  if(u.bark){u.bark.life-=dt;if(u.bark.life<=0)u.bark=null}
  const covered=u.target&&coverOf(u,u.target.x,u.target.y)>=.45;
  u.stress=Math.max(0,u.stress-dt*(3+(leaderNear(u)?2:0)+(u.vis.length?0:3)+(covered?2:0))*u.nerve);
  if(u.blind>0)u.blind-=dt;if(u.boost>0)u.boost-=dt;if(u.recoverT>0)u.recoverT-=dt;
  const ow=openW(u);if(ow.length&&!u.inVeh&&u.down&&rand()<dt*.9)splatDot(u.f,u.x+rr(-5,5),u.y+rr(-5,5),rr(2,4.5));if(ow.length){u.hp-=dt*ow.reduce((a,w)=>a+(w.part==='torso'?.22:.09),0)*(u.inVeh?.25:u.down?.6:1);if(u.hp<=0){kill(u,null,1,`${u.name} bleed out`,u.aim+Math.PI,'body');return}if(u.hp<25)setDown(u)}
  if(u.panicT>0){u.panicT-=dt;if(u.panicT<=0){u.stress=Math.min(u.stress,55);u.goalIsOrder=false;u.thought='Okay… okay. Breathe. Getting back in it.';bark(u,"I'm okay… I'm okay.")}}
  u.percT-=dt;if(u.percT<=0){u.percT=.3+rand()*.12;perceive(u)}
  if(u.target&&!u.target.alive)u.target=null;
  if(u.inVeh){const v=u.inVeh;u.x=v.x;u.y=v.y;u.f=0;u.moving=true;aimTick(u,dt);if(v.type!=='gun'&&v.type!=='medic'&&!u.driving&&!u.crewOf)combatTick(u,dt);return}
  if(u.draggedBy){u.moving=false;combatTick(u,dt);return}
  if(u.healT>0){u.healT-=dt;u.moving=false;
    if((u.healMode==='aid'||u.healMode==='self')&&now-(u.shotAt?.t??-99)<1&&coverOf(u,u.shotAt.x,u.shotAt.y)<.45){const m=u.healMode==='aid'?u.aidT:null;if(m){if(m.healMode==='recv'){m.healT=0;m.healMode=''}m.aidBy=null;u.aidT=null}u.healT=0;u.healMode='';u.thinkT=0;u.thought=m?`Rounds coming in — can't work on ${m.name} like this. Cover first!`:'Rounds coming in — no time to patch up.';bark(u,'Taking fire!')}
    if(u.healMode==='aid'&&(!u.aidT||!u.aidT.alive)){u.healT=0;u.healMode=''}if(u.healT<=0&&u.healMode)finishHeal(u);if(u.healMode==='recv'&&u.healT<=0)u.healMode=''}
  if(u.player){playerTick(u,dt);return}
  u.thinkT-=dt;if(u.thinkT<=0){u.thinkT=rr(.5,.8);think(u)}
  if(u.atAim>0){u.atAim-=dt;u.moving=false;if(u.target)u.aim=turnTo(u.aim,Math.atan2(u.target.y-u.y,u.target.x-u.x),dt*4);
    if(u.atAim<=0&&u.target&&u.target.alive&&u.target.type){fireRocket(u,u.target);u.rockets--}return}
  if(u.healT<=0&&!(u.panicT>0&&u.panicKind==='cower'))stepMove(u,dt);else u.moving=false;
  if(u.dragging&&u.dragTo){const v=u.dragTo,m=u.dragging;if(m.alive&&v.alive&&!v.moving&&!v.disabled&&v.seats.length<v.cap&&hyp(v.x-u.x,v.y-u.y)<3.2*T){u.dragTo=null;u.dragTries=0;m.inVeh=v;v.seats.push(m);m.draggedBy=null;m.aidBy=null;u.dragging=null;u.aidT=null;stopUnit(u);u.thought=`Got ${m.name} on the truck.`;u.thinkT=0}}
  if(u.dragging){const m=u.dragging;if(!m.alive){releaseDrag(u)}else{const mx=u.x-Math.cos(u.mvAng)*13,my=u.y-Math.sin(u.mvAng)*13;if(cost[u.f][tileOf(mx,my)]){m.x=mx;m.y=my}else{m.x=u.x;m.y=u.y}m.f=u.f;m.aim=u.mvAng+Math.PI;
    if(!u.path&&!u.pathPending){const v=u.dragTo,dv=v?hyp(v.x-u.x,v.y-u.y):1e9;
      if(v&&v.alive&&!v.moving&&v.seats.length<v.cap&&dv<4.5*T){u.dragTo=null;u.dragTries=0;m.inVeh=v;v.seats.push(m);m.draggedBy=null;m.aidBy=null;u.dragging=null;u.aidT=null;u.thought=`Got ${m.name} on the truck. Driver — go!`}
      // the truck moved: keep hauling toward it rather than dropping them in the dirt
      else if(v&&v.alive&&v.seats.length<v.cap&&dv<30*T&&(u.dragTries=(u.dragTries||0)+1)<5){setGoal(u,0,nearW(0,v.x,v.y,3),false);u.thought=`The truck moved — still hauling ${m.name} to it.`}
      else{u.dragTo=null;u.dragTries=0;releaseDrag(u);u.dragDone=true}u.thinkT=0}}}
  aimTick(u,dt);combatTick(u,dt)}
function aimTick(u,dt){
  if(u.dragging){u.aim=turnTo(u.aim,u.mvAng+Math.PI,dt*6);if(u.target){const ta=Math.atan2(u.target.y-u.y,u.target.x-u.x);u.gunAng=turnTo(u.gunAng??u.aim,u.aim+clamp(angDiff(ta,u.aim),-1.5,1.5),dt*4)}else u.gunAng=u.aim;return}
  if(u.down){if(u.target)u.gunAng=turnTo(u.gunAng??u.aim,Math.atan2(u.target.y-u.y,u.target.x-u.x),dt*3);return}
  let want=null;
  if(u.target)want=Math.atan2(u.target.y-u.y,u.target.x-u.x);
  else if(u.suppPt&&now-u.suppPt.t<3)want=Math.atan2(u.suppPt.y-u.y,u.suppPt.x-u.x);
  else if(u.heardAt&&now-u.heardAt.t<4)want=Math.atan2(u.heardAt.y-u.y,u.heardAt.x-u.x);
  else if(u.moving)want=u.mvAng;else if(u.lookAng!=null)want=u.lookAng;
  if(want!=null)u.aim=turnTo(u.aim,want,dt*(u.target?4.5:3))}
function combatTick(u,dt){
  u.cool-=dt;
  if(u.reload>0){u.reload-=dt;if(!u.magOut&&1-u.reload/(u.reloadMax||2.4)>.24&&u.wep.key!=='shotgun'){u.magOut=1;const c=Math.cos(u.aim),s2=Math.sin(u.aim);addP(8,u.x+c*5-s2*12.5,u.y+s2*5+c*12.5,u.f,{vx:-s2*60+c*20,vy:c*60+s2*20,vz:30,z:8,life:3,size:1})}if(u.reload<=0){const n=Math.min(u.wep.mag-u.mag,u.reserve);u.mag+=n;u.reserve-=n}return}
  if(u.blind>0||u.down===2||(u.inVeh&&u.down)||u.panicT>0||u.healT>0||(u.dragging&&u.wep!==WEP.pistol)||(now<(u.sprint||0)&&u.path)||u.doorOp&&u.doorOp.plan!=='quiet')return;
  const t=u.target;let ax,ay;
  if(t){if(t.type==='gun')return;if(t.type==='tank'&&(t.mgDead||u.wep===WEP.pistol||hyp(t.x-u.x,t.y-u.y)>22*T))return;ax=t.x;ay=t.y;if(hyp(ax-u.x,ay-u.y)>wRange(u)*T)return;if(u.cool<=0&&!canSee(u.inVeh?{x:u.x,y:u.y,f:0}:u,t)){u.target=null;return}
    // don't waste rounds on someone fully behind hard cover; peek and fire every few seconds (that exposes you too). MGs suppress anyway.
    if(u.role!=='lmg'&&ducked(t,u)){const alt=u.vis.find(e=>e!==t&&!e.type&&!e.down&&e.alive&&hyp(e.x-u.x,e.y-u.y)<u.wep.range*T&&!ducked(e,u));if(alt){u.target=alt;return}u.duckW=(u.duckOn===t?u.duckW||0:0)+dt;u.duckOn=t;u.waitT=(u.waitT||0)+dt;if(u.waitT<(u.peekAt||3))return;u.waitT=0;u.peekAt=rr(2,5)}}
  else if(u.suppPt&&now-u.suppPt.t<3&&los(u.x,u.y,u.suppPt.x,u.suppPt.y,u.f)){ax=u.suppPt.x+rr(-T,T);ay=u.suppPt.y+rr(-T,T)}else return;
  const ga=u.down||u.dragging;if(ga)u.gunAng=u.gunAng??u.aim;
  if(Math.abs(angDiff(Math.atan2(ay-u.y,ax-u.x),ga?u.gunAng:u.aim))>.14||u.cool>0)return;
  if(u.mag<=0){if(u.reserve>0){u.reload=u.reloadMax=2.4;u.magOut=0;if(rand()<.5)bark(u,pick(VL.reload))}else if(rand()<.02)bark(u,"I'm dry!");return}
  const w=u.wep;u.mag--;const hd=u.vis.length>=3&&u.vis.filter(e=>!e.type&&!e.down).length>=3;
  // facing a group: machine gunners hold the trigger down, everyone else shortens their pauses
  if(u.burst<=0)u.burst=hd&&w===WEP.lmg?ri(12,25):ri(w.burst[0],w.burst[1])+(hd?1:0);u.burst--;u.cool=(u.burst>0?w.rof:rr(w.pause[0],w.pause[1])*(hd?(w===WEP.lmg?.35:.7):1)+w.rof)*(u.down?2:1);
  shoot(u,t,ax,ay)}

// ================= COMBAT =================
function hitChance(sh,t,dT,w,pellet){
  let p=pellet?clamp(1-dT/w.range,.04,.85):w.acc*(sh.skill||1)*clamp(1-(dT/(w.range*(sh.role&&roofSniper(sh)?1.25:1)))*(w===WEP.marks?.3:.9),.06,1);
  if(!pellet&&dT<8)p=Math.min(.95,p*(1+(8-dT)/8*2.4));
  p*=1-Math.min(sh.stress||0,110)/200;if(sh.moving)p*=sh.type?.75:sh.player?(now<(sh.sprint||0)?.3:.75):dT<6?.7:.4;if(sh.player)p*=1.6;if(sh.wounds&&(hasW(sh,'armL')||hasW(sh,'armR')))p*=.75;if(sh.down)p*=.45;if(sh.recoverT>0)p*=.6;
  if(t.type)return Math.min(.95,p*2.2);
  if(t.moving)p*=t.boost>0?.55:.8;if(t.down)p*=.7;let c=coverOf(t,sh.x,sh.y);if(sh.f>t.f)c*=.6;if(dT<6)c*=.45+dT/11;if(sh.type)c*=.65;else if(dT>4&&now-(t.lastShot??-99)>1.2)c=c>=.7?1:Math.min(.9,c+.2);p*=c>=1?0:1-Math.min(.92,c*1.3);
  return p}
function pickPart(sh,w){const r=rand(),hp=.06+(sh.skill||1)*.04+(w===WEP.marks?.12:0);return r<hp?'head':r<.55?'torso':pick(['armL','armR','legL','legR'])}
// distance from a soldier's centre to the muzzle of each gun as drawn (gun offset + barrel length x hold scale)
const MUZ={rifle:22.6,smg:18,shotgun:20,lmg:25.5,marks:26.5,pistol:14};
function segDist(px,py,x0,y0,x1,y1){const lx=x1-x0,ly=y1-y0,L2=lx*lx+ly*ly||1,k=clamp(((px-x0)*lx+(py-y0)*ly)/L2,0,1);return hyp(x0+lx*k-px,y0+ly*k-py)}
function shoot(sh,t,ax,ay){
  const w=sh.wep,a0=Math.atan2(ay-sh.y,ax-sh.x),d=hyp(ax-sh.x,ay-sh.y),dT=d/T,off=sh.type==='turret'?8:sh.type?20:sh.down?13:(MUZ[w.key]||20),mx=sh.x+Math.cos(a0)*off,my=sh.y+Math.sin(a0)*off;
  muzzles.push({x:mx,y:my,a:a0,f:sh.f,life:.05,sh});sh.lastShot=now;noise(sh.x,sh.y,sh.f,sh.team,w===WEP.marks?1.4:1);sfx(w.snd,sh.x,sh.y);
  if(!sh.type&&rand()<.5)addP(5,sh.x,sh.y,sh.f,{vx:Math.cos(a0+1.6)*rr(30,60),vy:Math.sin(a0+1.6)*rr(30,60),vz:rr(40,90),z:8,life:1,size:1.2});
  if(t&&t.type){t.hitT=now;t.heat=(t.heat||0)+1}
  if(sh.wep===WEP.marks&&t&&!t.type&&t.alive&&!sh.type)addCall(t,'sniper',sh.x+rr(-2,2)*T,sh.y+rr(-2,2)*T,{});
  if(t&&!t.type&&t.alive){t.shotAt={x:sh.x,y:sh.y,t:now};for(const o of units)if(o!==t&&o.alive&&o.team===t.team&&!o.inVeh&&Math.abs(o.x-t.x)<2.5*T&&Math.abs(o.y-t.y)<2.5*T)o.shotAt=t.shotAt;if(canSee(t,sh)){sh.seenT[t.team]=now;intel(t.team,sh)}}
  const pel=w.pellets||1;let dead=false;
  for(let p=0;p<pel;p++){let hit=false,ex,ey;
    if(t&&!dead&&t.alive)hit=rand()<hitChance(sh,t,dT,w,pel>1);
    if(hit){ex=t.x+rr(-2,2);ey=t.y+rr(-2,2);
      if(t.type){if(t.type==='tank'){if(!t.mgDead&&rand()<.2){t.mgHp-=w.dmg;if(t.mgHp<=0)knockMG(t,sh)}}else if(t.type!=='gun')dmgVeh(t,w.dmg*.18,sh)}
      else{const part=pickPart(sh,w),mult=part==='head'?4:part==='torso'?1:.55;let gore=1;if(part==='head')gore=(w===WEP.shotgun&&dT<5)?3:2;else if(w===WEP.shotgun&&dT<2.5)gore=2;
        if(damageUnit(t,w.dmg*mult*rr(.85,1.15),part,sh,gore,a0,w))dead=true}}
    else{const ma=a0+rr(-1,1)*(w.spread*2+.04),md=d+rr(-T,T*4),e=rayEnd(sh.x,sh.y,sh.x+Math.cos(ma)*md,sh.y+Math.sin(ma)*md,sh.f);ex=e.x;ey=e.y;
      if(e.hit||rand()<.25)addP(7,ex,ey,sh.f,{life:.5,size:3});
      if(t&&!t.type&&t.alive)t.stress=Math.min(130,t.stress+w.supp/pel*.6/t.nerve);
      if(!t)suppressNear(ex,ey,sh.team,w.supp*.4);
      // the one you're playing hears rounds snap past their head
      if(ctrl&&ctrl.alive&&sh.team!==ctrl.team&&segDist(ctrl.x,ctrl.y,mx,my,ex,ey)<1.6*T&&rand()<.7)sfx('whizz')}
    if(p<3)tracers.push({x0:mx,y0:my,x1:ex,y1:ey,life:.07,f:sh.f,sh})}}
function suppressNear(x,y,team,s){for(const u of units)if(u.alive&&u.team!==team&&hyp(u.x-x,u.y-y)<2.5*T)u.stress=Math.min(130,u.stress+s/u.nerve)}
function noise(x,y,f,team,loud){
  const b=bld[tileOf(x,y)],R=(28*loud*T)**2;let marked=false;
  for(const u of units){if(!u.alive||u.team===team)continue;const d2=(u.x-x)**2+(u.y-y)**2;if(d2>R)continue;if(!u.target){const er=Math.sqrt(d2)*.22;u.heardAt={x:x+rr(-er,er),y:y+rr(-er,er),t:now}}if(b>=0&&!marked){teams[u.team].heardBld.set(b,now);marked=true}}}
function addWound(t,part){if(t.wounds.length<7)t.wounds.push({part,band:false,ox:rr(-1,1),oy:rr(-1,1),r:rr(.8,1.2),a:rr(0,3)})}
function damageUnit(t,dmg,part,src,gore,ang){
  if(!t.alive)return false;t.hp-=dmg;t.lastHit=now;if(t===ctrl)sfx('thud');t.stress=Math.min(130,t.stress+12/t.nerve);addWound(t,part);
  bloodSpray(t.x,t.y,t.f,ang,part==='head'?16:10,1.2);bloodSplat(t.f,t.x,t.y,ang,part==='head'?2:1);addP(1,t.x,t.y,t.f,{vx:Math.cos(ang)*30,vy:Math.sin(ang)*30,z:8,vz:20,life:.25,size:4,col:'#7a1410'});
  if(t.hp<=0){const desc=gore>=3?`${t.name}'s head come apart from a point-blank shotgun blast`:gore>=2?(part==='head'?`${t.name} take a round through the head`:`${t.name} get torn open by buckshot`):t.down?`${t.name} get finished off while down`:`${t.name} get shot in the ${PARTN[part]} and drop`;
    kill(t,src,gore,desc,ang,part==='head'&&gore>=3?'headless':'body');return true}
  if(t.hp<25)setDown(t);else bark(t,t.hp<45?pick(['MEDIC!',"I'm hit bad!",`My ${PARTN[part]}!`]):pick(["I'm hit!",`Ah— my ${PARTN[part]}!`,'Took one!']),1);
  witness(t,.5,'');return false}
function kill(t,src,gore,desc,ang,style){if(src&&src.x!=null&&src!==t)t.killer=src;if(src&&!src.type&&src.alive&&src.team!==t.team&&src.x!=null&&rand()<.45)bark(src,pick(VL.kill));
  if(!t.alive)return;
  for(const o of units)if(o.alive&&o!==t&&o.team===t.team&&(o.aidT===t||o.dragging===t||t.aidBy===o)){o.shockT=now;o.trauma=`watched ${t.name} die under my hands`;o.traumaLvl=3}
  if(t.prim)swapWep(t,false);teams[t.team].lost++;t.alive=false;t.hp=0;t.path=null;t.deathNote=`Killed in action — ${desc.replace(t.name+"'s ",'their ').replace(t.name+' ','')}.`;
  releaseDrag(t);if(t.draggedBy){t.draggedBy.dragging=null;t.draggedBy=null}
  if(t.inVeh){const v=t.inVeh;v.seats=v.seats.filter(x=>x!==t);t.inVeh=null}
  if(src&&src.team!==t.team){src.kills=(src.kills||0)+1;src.lastKillT=now;teams[src.team].points+=15;teams[src.team].kills++;if(src.stress!=null&&!src.type)src.stress=Math.min(130,src.stress+6/src.nerve)}
  const spr=bakeCorpse(t,gore,ang,style);
  if(style==='headless')headBurst(t.x+Math.cos(ang)*4,t.y+Math.sin(ang)*4,t.f,ang);
  if(style==='gib'||style==='limbs')gibBurst(t.x,t.y,t.f,style==='gib'?1:.5);
  corpses.push({x:t.x,y:t.y,f:t.f,team:t.team,ammo:Math.floor(t.reserve*.8)+t.mag,frags:t.frags,med:t.medkits,spr});
  // keep memory bounded: the oldest bodies get pressed flat into the ground layer
  const live=corpses.filter(k=>k.spr);if(live.length>200){const k=live[0];withDecal(k.f,k.x,k.y,g=>g.drawImage(k.spr,k.x-40,k.y-40,80,80));k.spr=null}
  witness(t,gore,desc);
  const sq=t.sq;if(sq.leader===t){const nl=sq.members.find(m=>m.alive);sq.leader=nl||null;if(nl)radio(t.team,`${sq.name}: ${t.name} is down! ${nl.name} taking command.`,t.x,t.y,'bad');else radio(t.team,`Command: Lost contact with ${sq.name}. Squad presumed KIA.`,t.x,t.y,'bad')}
  else radioRL(sq,'kia',6,`${sq.name}-1: Man down! ${t.name} is KIA.`,t.x,t.y,'bad')}
// shock comes from what people see: a normal death rattles them, a brutal one can break them
const WIT=[3,10,22,40];
function witness(v,level,desc){
  const base=level<1?WIT[0]:WIT[Math.min(3,Math.round(level))],R=24*T;
  for(const o of units){if(!o.alive||o===v||o.inVeh)continue;const d=hyp(o.x-v.x,o.y-v.y);if(d>R)continue;if(d>2.5*T&&!canSee(o,v))continue;
    const same=o.team===v.team;if(same&&level>=2&&d<6*T)o.shockT=now;let s=base*(same?1:.3)*(1.15-d/R)/o.nerve;if(level>=1&&!same&&o.brave>.6)s*=.5;o.stress=Math.min(130,o.stress+s);
    if(level>=1&&s>6){if(same&&level>=o.traumaLvl){o.trauma='watched '+desc;o.traumaLvl=level}
      if(rand()<.4)bark(o,same?(level>=3?pick(['OH GOD!','Jesus Christ!','No no NO!','What the hell—','Holy—']):pick(['Man down!',`${v.name}!`,`They got ${v.name}!`,'Damn it!'])):pick(['Got one!','Tango down!','Scratch one!']))}}}

// ================= GRENADES / EXPLOSIONS =================
// the grenade only leaves the hand at the release point of the throw animation
function throwNade(u,kind,tx,ty){u.throwT=now;u.throwKind=kind;u.throwPend={kind,tx,ty,at:now+.56}}
function spawnNade(u,kind,tx,ty){const d=hyp(tx-u.x,ty-u.y),tf=clamp(d/220,.4,1.1),g=420;
  nades.push({x:u.x,y:u.y,z:12,vx:(tx-u.x)/tf*.92,vy:(ty-u.y)/tf*.92,vz:.5*g*tf,f:u.f,kind,fuse:kind==='flash'?1.4:kind==='smoke'?1.1:2.4,src:u,team:u.team})}
function updateNades(dt){
  for(let k=nades.length-1;k>=0;k--){const g=nades[k];g.fuse-=dt;
    const nx=g.x+g.vx*dt,ny=g.y+g.vy*dt;if(blocksSight(g.f,tileOf(nx,g.y)))g.vx*=-.4;else g.x=nx;if(blocksSight(g.f,tileOf(g.x,ny)))g.vy*=-.4;else g.y=ny;
    g.spin=(g.spin||0)+dt*(g.z>.5?14:hyp(g.vx,g.vy)*.08);g.vz-=420*dt;g.z+=g.vz*dt;if(g.z<0){g.z=0;g.vz*=-.3;g.vx*=.55;g.vy*=.55}
    if(g.f>0&&!cell[g.f][tileOf(g.x,g.y)])g.f=0;
    if(g.fuse<=0){nades.splice(k,1);if(g.kind==='frag')explode(g.x,g.y,g.f,3.4,150,g.src,'a frag');else if(g.kind==='smoke')popSmoke(g.x,g.y,g.f);else flashBang(g)}}
  for(let k=smokes.length-1;k>=0;k--)if(now-smokes[k].t0>smokes[k].life)smokes.splice(k,1)}
function flashBang(g){
  booms.push({x:g.x,y:g.y,r:7*T,t:0,max:.35,flash:true,f:g.f});noise(g.x,g.y,g.f,g.team,1.3);sfx('flash',g.x,g.y);
  for(const u of units){if(!u.alive||u.inVeh||u.f!==g.f||u===g.src)continue;const d=hyp(u.x-g.x,u.y-g.y);if(d>7*T||!los(g.x,g.y,u.x,u.y,g.f))continue;
    const facing=Math.abs(angDiff(Math.atan2(g.y-u.y,g.x-u.x),u.aim))<1.3;u.blind=Math.max(u.blind,(facing?4:2)*(1.2-d/(7*T)));u.stress=Math.min(130,u.stress+10/u.nerve);u.target=null;
    if(u.team!==g.team)bark(u,pick(["I can't see!",'My eyes!','Argh—']))}}
function explode(x,y,f,R,D,src,kindName,quiet){
  const Rw=R*T;if(!quiet){booms.push({x,y,r:Rw,t:0,max:.7,f});scorch(f,x,y,Rw*.6);sfx('boom',x,y);
    for(let k=0;k<18;k++){const a=rr(0,6.28),s=rr(20,150);addP(3,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rr(.2,.5),size:rr(3,7)})}
    for(let k=0;k<14;k++){const a=rr(0,6.28),s=rr(5,40);addP(2,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rr(1.5,3.5),size:rr(5,12)})}
    for(let k=0;k<12;k++){const a=rr(0,6.28),s=rr(60,240);addP(4,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,vz:rr(50,200),z:2,life:2,size:rr(1,2.5)})}
    noise(x,y,f,src?src.team:-1,2)}
  for(const u of units){if(!u.alive||u.inVeh)continue;const d=hyp(u.x-x,u.y-y);
    if(d<14*T)u.stress=Math.min(130,u.stress+6*(1-d/(14*T))/u.nerve);
    if(u.f!==f||d>Rw)continue;if(d>T*.8&&!los(x,y,u.x,u.y,f))continue;
    const dmg=D*Math.pow(1-d/Rw,1.1),ang=Math.atan2(u.y-y,u.x-x);
    if(dmg>=u.hp){const gib=d<Rw*.35,lim=!gib&&d<Rw*.65;kill(u,src,gib?3:2,gib?`${u.name} get torn apart by ${kindName}`:lim?`${u.name} lose a limb to ${kindName}`:`${u.name} get cut down by shrapnel from ${kindName}`,ang,gib?'gib':lim?'limbs':'body')}
    else{u.hp-=dmg;u.stress=Math.min(130,u.stress+15/u.nerve);addWound(u,pick(['torso','legL','legR','armL','armR']));bloodSpray(u.x,u.y,u.f,ang,6,1.2);if(u.hp<25)setDown(u);else bark(u,pick(['AAGH!','My leg—!','MEDIC!']));witness(u,.5,'')}}
  for(const v of vehicles){if(!v.alive||f!==0||v===skipVeh)continue;const d=hyp(v.x-x,v.y-y);if(d<Rw+12)dmgVeh(v,D*(v.type==='tank'?2.4:1.6)*(1-d/(Rw+12)),src)}
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const i=tileOf(x+dx*T,y+dy*T);if(cell[f][i]===C_DOOR)door[f][i]=1}
  damageWalls(x,y,f,Rw,D*(kindName==='a frag'?.25:kindName==='mortar fire'?.6:1));damageStructs(x,y,f,Rw,D*(kindName==='a frag'?.5:1))}
const wallHP={};
function damageWalls(x,y,f,Rw,D){const cx=Math.floor(x/T),cy=Math.floor(y/T),r=Math.ceil(Rw/T);
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const tx=cx+dx,ty=cy+dy;if(tx<0||ty<0||tx>=W||ty>=H)continue;const i=ty*W+tx,c=cell[f][i];if((c!==C_WALL&&c!==C_WIN)||bld[i]<0)continue;
    const d=hyp(tcx(i)-x,tcy(i)-y);if(d>Rw)continue;const k=f*N+i;wallHP[k]=(wallHP[k]??110)-D*(1-d/Rw);if(wallHP[k]<=0)breachWall(f,i)}}
function strikeAt(x,y,R,D,src,kind){const i=tileOf(x,y),b=bld[i];if(b<0)return explode(x,y,0,R,D,src,kind);const top=tileTop[i];explode(x,y,top,R,D,src,kind);for(let f=0;f<top;f++)explode(x,y,f,R*.7,D*.5,src,kind,true)}

// ================= VEHICLES =================
function mkVeh(team,type,i){
  const v={id:UID++,type,team,x:tcx(i),y:tcy(i),f:0,ang:team?Math.PI/2:-Math.PI/2,turret:team?Math.PI/2:-Math.PI/2,alive:true,hp:type==='tank'?1100:type==='medic'?600:type==='gun'?600:type==='turret'?350:380,path:null,pi:0,pathPending:false,dest:null,
    task:'wait',seats:[],cap:type==='jeep'?6:type==='medic'?4:type==='gun'?4:0,speed:type==='tank'?24:type==='medic'?60:type==='gun'?52:type==='turret'?0:65,waitT:0,cool:0,mg:0,mgBurst:0,vis:[],percT:0,target:null,mgT:null,seenT:[-99,-99],base:i,
    wep:type==='gun'||type==='turret'?WEP.hmg:WEP.coax,skill:1,stress:0,moving:false,kills:0,lastShot:-99,burn:0,playerT:-999,name:type==='tank'?'Tank':type==='gun'?'Gun truck':type==='turret'?'MG nest':'Jeep'};
  v.maxhp=v.hp;v.mgHp=220;vehicles.push(v);
  // every vehicle is driven by an engineer you never see, until it's knocked out
  if(type!=='turret'){const tm=teams[team],ms=tm.motor||(tm.motor={id:-1,team,name:'MOTOR',members:[],leader:null,order:null,orderStamp:0,orderT:-99,playerT:-1e9,rl:{},motor:true});const d=mkUnit(team,ms,'eng',v.x,v.y);d.inVeh=v;d.driving=v;v.driver=d;d.thought=`Driving the ${VNAME[type]}.`;
    if(type==='medic'){const c=mkUnit(team,ms,'medic',v.x,v.y);c.inVeh=v;c.crewOf=v;v.crew=c;c.corps=true;c.medkits=12;c.maxHp=c.hp=500;c.thought='Riding in the back of the medevac.'}}
  return v}
// a freshly knocked-out vehicle shrugs off most damage for 15s, so its crew has a real chance to fix it
function dmgVeh(v,a,src){if(!v.alive||a<=0)return;v.hitT=now;if(v.disabled&&now-(v.disT??-99)<15)a*=.2;v.hp-=a;if(v.hp<=0){if((v.type==='jeep'||v.type==='gun'||v.type==='medic')&&!v.disabled){v.hp=v.maxhp*.5;disableVeh(v,src)}else destroyVeh(v,src)}}
// rocket / tank-shell hits. tank: 6 to kill. medevac: 2. truck: 1 disables (all aboard get out), 2 wrecks it for good.
// gun truck: 1 knocks out the gun, 2 disables it (all aboard get out), 3 wrecks it.
// medevac: 3 hits knock it out (everyone climbs out), a 4th wrecks it
const HITS={tank:4,medic:3,turret:1};let skipVeh=null;
function vehHit(v,src){if(!v.alive)return;
  if(v.type==='jeep'){if(v.disabled)return destroyVeh(v,src);v.hp=v.maxhp*.3;return disableVeh(v,src)}
  if(v.type==='gun'){if(v.disabled)return destroyVeh(v,src);
    if(!v.gunDead){v.gunDead=true;v.mgT=null;v.hp=v.maxhp*.6;for(let k=0;k<14;k++)addP(3,v.x,v.y,0,{vx:rr(-80,80),vy:rr(-80,80),life:rr(.2,.5),size:rr(2,4)});
      radio(0,v.team===0?`Gun truck: We're hit — the gun is gone! Still rolling.`:`${src&&src.sq&&src.sq.name?src.sq.name+'-1':'Command'}: Knocked out the gun on their armored truck!`,v.x,v.y,v.team===0?'bad':'cmd');return}
    v.hp=v.maxhp*.5;return disableVeh(v,src)}
  dmgVeh(v,v.maxhp/(HITS[v.type]||1)+1,src)}
const VNAME={jeep:'truck',gun:'gun truck',medic:'medevac truck',tank:'tank',turret:'MG nest'};
function disableVeh(v,src){v.disabled=true;v.disT=now;v.moving=false;v.path=null;v.dest=null;v.rep=0;v.fixer=null;v.mgT=null;sfx('boom',v.x,v.y);
  for(let k=0;k<16;k++)addP(3,v.x,v.y,0,{vx:rr(-90,90),vy:rr(-90,90),life:rr(.2,.6),size:rr(3,6)});
  const n=v.seats.length+(v.crew&&v.crew.alive&&v.crew.inVeh===v?1:0);
  if(v.type==='gun')unloadGun(v);
  else if(v.type==='medic'){for(const p of v.seats){p.inVeh=null;const i=nearW(0,v.x+rr(-T,T),v.y+rr(-T,T),5);p.x=tcx(i);p.y=tcy(i);p.f=0;stopUnit(p);p.healed=false;p.treatT=0;p.thought='The medevac got hit — I got thrown clear.'}v.seats=[];
    const c=v.crew;if(c&&c.alive&&c.inVeh===v){c.inVeh=null;const i=nearW(0,v.x+rr(-T,T),v.y+rr(-T,T),5);c.x=tcx(i);c.y=tcy(i);c.f=0;stopUnit(c);c.thought='Truck is dead. Treating the wounded right here.'}}
  else unload(v);v.task='disabled';
  const dr=v.driver;if(dr&&dr.alive&&dr.inVeh===v){dr.inVeh=null;dr.driving=null;const i=nearW(0,v.x+rr(-T,T),v.y+rr(-T,T),5);dr.x=tcx(i);dr.y=tcy(i);dr.f=0;stopUnit(dr);dr.thought="Engine's dead — I'm out. Let's see if I can get her running.";dr.myVeh=v}
  radio(0,v.team===0?`Motor pool: Our ${VNAME[v.type]} is knocked out at ${grid(v.x,v.y)}${n?` — all ${n} aboard got out`:''}. Needs repairs.`:`${src&&src.sq&&src.sq.name?src.sq.name+'-1':'Command'}: Enemy ${VNAME[v.type]} disabled at ${grid(v.x,v.y)}!`,v.x,v.y,v.team===0?'bad':'cmd')}
// a soldier standing next to a disabled truck fixes it in 15s; one more hit wrecks it for good
function disabledTick(v,dt){v.moving=false;if(rand()<.15)addP(2,v.x+rr(-6,6),v.y+rr(-6,6),0,{vx:rr(-6,6),vy:rr(-12,-4),life:rr(1.5,3),size:rr(4,8)});
  const f=v.fixer;if(!(f&&f.alive&&!f.down&&now-v.fixT<1.5&&hyp(f.x-v.x,f.y-v.y)<3.4*T))return;v.rep+=dt*(f.spec?5:f.role==='eng'?3:1);
  if(v.rep>=15){v.disabled=false;v.fixer=null;if(f.role==='eng'&&(f===v.driver||!(v.driver&&v.driver.alive))){f.inVeh=v;f.driving=v;v.driver=f;stopUnit(f)}v.hp=v.maxhp*.6;v.task=v.type==='gun'?'hold':v.type==='medic'?'wait':'return';v.path=null;v.dest=null;f.thought=`Got the ${VNAME[v.type]} running again.`;bark(f,"She's running!");
    radio(0,v.team===0?`Motor pool: ${VNAME[v.type][0].toUpperCase()+VNAME[v.type].slice(1)} at ${grid(v.x,v.y)} repaired.`:`Intercept: Vanta got a ${VNAME[v.type]} running again at ${grid(v.x,v.y)}.`,v.x,v.y,'sup')}}
// a driver whose vehicle is gone joins the nearest squad as its engineer
function motorJoin(u){if(now-(u.lastCombat)<5||(u.myVeh&&u.myVeh.alive&&u.myVeh.disabled))return false;u.walkT=u.walkT||now;if(now-u.walkT<12)return false;let best=null,bd=1e9;
  for(const q of teams[u.team].squads){const m=q.members.filter(x=>x.alive&&!x.down);if(!m.length)continue;const d=hyp(m[0].x-u.x,m[0].y-u.y);if(d<bd){bd=d;best=q}}
  if(!best)return false;u.sq.members.splice(u.sq.members.indexOf(u),1);best.members.push(u);u.sq=best;u.orderStamp=-1;u.walkT=0;u.thought=`No vehicle to drive. Joining ${best.name} as their engineer.`;return true}
// engineers (and a vehicle's own driver) work under distant fire; only enemies close by or fresh hits stop them. Riflemen only fix in quiet moments.
function repairThink(u){if(u.role==='medic'||u.role==='marks'||u.f!==0||u.recoverT>0||u.c4op||u.manning)return false;
  const eng=u.role==='eng',near=u.vis.some(e=>!e.type&&!e.down&&hyp(e.x-u.x,e.y-u.y)<9*T);
  if(eng?(near||now-u.lastHit<3):(u.vis.length||now-u.lastCombat<8))return false;
  for(const v of vehicles){if(!v.alive||!v.disabled||v.team!==u.team)continue;const d=hyp(v.x-u.x,v.y-u.y);if(d>(u.myVeh===v?80:eng?(BIG?55:40):14)*T)continue;
    if(v.fixer&&v.fixer!==u&&v.fixer.role!=='eng'&&u.role==='eng')v.fixer=null; // an engineer takes over from a rifleman
    if(v.fixer&&v.fixer!==u&&v.fixer.alive&&!v.fixer.down&&now-v.fixT<3)continue;v.fixer=u;v.fixT=now;
    if(d<3*T){stopUnit(u);u.building='fix';u.buildT=now;u.lookAng=Math.atan2(v.y-u.y,v.x-u.x);u.thought=`Patching up the ${VNAME[v.type]} — ${Math.max(1,Math.ceil((15-v.rep)/(u.role==='eng'?3:1)))}s and she'll run.`}
    else if(!u.path&&!u.pathPending){setGoal(u,0,nearW(0,v.x,v.y,4),false);u.thought=`Our ${VNAME[v.type]} is knocked out ${m15(d)}m away. Going to fix it.`}
    return true}
  if(u.role==='eng'){let best=null,bd=25*T;for(const st of structs){if(st.team!==u.team||st.hp>=st.maxhp*.85||st.f!==0)continue;const d=hyp(st.x-u.x,st.y-u.y);if(d<bd){bd=d;best=st}}
    for(const v of vehicles){if(v.type!=='turret'||!v.alive||v.team!==u.team||v.hp>=v.maxhp*.85)continue;const d=hyp(v.x-u.x,v.y-u.y);if(d<bd){bd=d;best=v}}
    if(best){const nm=best.kind?SNAME[best.kind]:'MG nest';if(bd<1.8*T){stopUnit(u);u.building='fix';u.buildT=now;best.hp=Math.min(best.maxhp,best.hp+(u.spec?30:16));u.lookAng=Math.atan2(best.y-u.y,best.x-u.x);u.thought=`Patching up the ${nm}.`}
      else if(!u.path&&!u.pathPending){setGoal(u,0,nearW(0,best.x,best.y,2),false);u.thought=`Our ${nm} is shot up. Going to fix it.`}return true}}
  return false}
function destroyVeh(v,src){
  v.alive=false;v.burn=40;booms.push({x:v.x,y:v.y,r:4*T,t:0,max:.9,f:0});scorch(0,v.x,v.y,3*T);sfx('boom',v.x,v.y);
  for(let k=0;k<24;k++){const a=rr(0,6.28),s=rr(30,200);addP(3,v.x,v.y,0,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rr(.3,.8),size:rr(4,9)})}
  if(src&&src.team!==v.team)teams[src.team].points+=v.type==='tank'?120:40;
  const dr=[v.driver,v.crew].filter(x=>x&&x.alive&&x.inVeh===v);for(const p of[...v.seats,...dr]){p.inVeh=null;p.driving=null;if(rand()<.6)kill(p,src,3,`${p.name} burn alive in the jeep`,rr(0,6.28),rand()<.5?'gib':'limbs');else{p.hp=rr(10,30);addWound(p,'legL');const i=nearW(0,v.x,v.y,4);p.x=tcx(i);p.y=tcy(i);p.goal=null;p.path=null;p.goalIsOrder=false;setDown(p)}}
  v.seats=[];radio(v.team,`${v.type==='tank'?'Armor':'Motor pool'}: We lost a ${v.type} at ${grid(v.x,v.y)}!`,v.x,v.y,'bad')}
function driveVeh(v,dt){
  if(!v.path||v.pi>=v.path.length){v.moving=false;return true}
  const n=v.path[v.pi],tx=tcx(n),ty=tcy(n),a=Math.atan2(ty-v.y,tx-v.x);v.ang=turnTo(v.ang,a,dt*(v.type==='tank'?1.1:2.5));
  const sp=Math.abs(angDiff(a,v.ang))<.5?v.speed:v.speed*.25;v.x+=Math.cos(v.ang)*sp*dt;v.y+=Math.sin(v.ang)*sp*dt;v.moving=true;
  {const cs=structAt.get(tileOf(v.x,v.y));if(cs&&(cs.kind==='wire'||(cs.kind==='bags'&&v.type==='tank')))removeStruct(cs)}
  if(hyp(tx-v.x,ty-v.y)<T*.9)v.pi++;return false}
function vehSetDest(v,i){if(i<0)return;v.dest=i;v.path=null;requestPath(v)}
function updateVeh(v,dt){
  if(!v.alive){if(v.burn>0){v.burn-=dt;if(rand()<.4)addP(2,v.x+rr(-8,8),v.y+rr(-8,8),0,{vx:rr(-8,8),vy:rr(-14,-4),life:rr(2,4),size:rr(6,12)});if(rand()<.25)addP(3,v.x+rr(-6,6),v.y+rr(-6,6),0,{vx:rr(-10,10),vy:rr(-10,10),life:.4,size:rr(3,6)})}return}
  if(v.type!=='turret')for(const u of units){const dx=u.x-v.x,dy=u.y-v.y;if(dx>26||dx<-26||dy>26||dy<-26||!u.alive||u.inVeh||u.f!==0)continue;const d=hyp(dx,dy);if(d<26&&d>.1)tryMove(u,dx/d*(26-d),dy/d*(26-d))}
  if(v.disabled){disabledTick(v,dt);return}
  if(v.type==='jeep')jeepTick(v,dt);else if(v.type==='medic')medTick(v,dt);else if(v.type==='gun')gunTick(v,dt);else if(v.type==='turret')turretTick(v,dt);else tankTick(v,dt)}
// gun truck: carries a squad up under armour with an MG on top, drops them near the objective, then stays as fire support
function unloadGun(v){const sq=v.seats[0]&&v.seats[0].sq;for(const p of v.seats){p.inVeh=null;const i=nearW(0,v.x+rr(-T,T),v.y+rr(-T,T),5);p.x=tcx(i);p.y=tcy(i);p.f=0;p.goal=null;p.path=null;p.goalIsOrder=false;p.thought='Out of the gun truck. Moving up behind it.'}
  v.seats=[];if(sq&&sq.order)issueOrder(sq,sq.order)}
function gunTick(v,dt){v.mg-=dt;v.percT-=dt;
  if(v.gunDead&&rand()<.1)addP(2,v.x-Math.cos(v.ang)*6,v.y-Math.sin(v.ang)*6,0,{vx:rr(-6,6),vy:rr(-12,-4),life:rr(1,2),size:rr(3,6)});
  if(v.percT<=0){v.percT=.35;let mt=null,md=26*T;for(const e of units){if(!e.alive||e.team===v.team||e.inVeh||(e.down&&now-(e.lastShot??-99)>3))continue;const d=hyp(e.x-v.x,e.y-v.y);if(d>md||!canSee(v,e))continue;e.seenT[v.team]=now;intel(v.team,e);md=d;mt=e}v.mgT=v.gunDead?null:mt}
  if(v.mgT&&!v.mgT.alive)v.mgT=null;
  if(v.mgT){const a=Math.atan2(v.mgT.y-v.y,v.mgT.x-v.x);v.turret=turnTo(v.turret,a,dt*2.5);
    if(v.mg<=0&&Math.abs(angDiff(a,v.turret))<.1){if(v.mgBurst<=0)v.mgBurst=ri(5,10);v.mgBurst--;v.mg=v.mgBurst>0?.09:rr(.8,1.6);shoot(v,v.mgT,v.mgT.x,v.mgT.y)}}
  else v.turret=turnTo(v.turret,v.ang,dt*1.5);
  if(v.pathPending)return;
  if(v.task==='drive'){const hot=v.mgT&&hyp(v.mgT.x-v.x,v.mgT.y-v.y)<14*T;if(!v.path||driveVeh(v,dt)||hot||v.gunDead){v.moving=false;v.path=null;if(v.seats.length){unloadGun(v);radio(v.team,`Gun truck: Squad dismounting at ${grid(v.x,v.y)}. Gun stays on overwatch.`,v.x,v.y,'sup')}v.task='hold'}}
  else{v.moving=false;if(v.dest!=null){if(!v.path)requestPath(v);else if(driveVeh(v,dt)){v.dest=null;v.path=null}}}}
function jeepTick(v,dt){
  const tm=teams[v.team];
  if(v.task==='wait'){v.waitT+=dt;v.moving=false;const pc=v.seats.length;
    if(pc&&(pc>=v.cap||v.waitT>12)){let sx=0,sy=0,n=0;for(const p of v.seats)if(p.goal){sx+=tcx(p.goal.i);sy+=tcy(p.goal.i);n++}
      if(!n){sx=points[1].x;sy=points[1].y;n=1}sx/=n;sy/=n;const bx=tcx(v.base),by=tcy(v.base),dl=hyp(bx-sx,by-sy)||1;sx+=(bx-sx)/dl*10*T;sy+=(by-sy)/dl*10*T;
      vehSetDest(v,nearV(sx,sy));v.task='drive';radio(v.team,`Motor pool: Jeep rolling out with ${pc} aboard, heading for ${grid(sx,sy)}.`,v.x,v.y)}}
  else if(v.task==='drive'){
    let hot=false;for(const c of tm.intel.values())if(now-c.t<4&&hyp(c.x-v.x,c.y-v.y)<11*T){hot=true;break}
    if(v.pathPending&&!hot)return;
    if(!v.path&&!v.pathPending&&hyp(v.x-tcx(v.base),v.y-tcy(v.base))<6*T)v.noRideT=now+60; // route failed: stop offering rides for a while
    if((!v.path&&!v.pathPending)||driveVeh(v,dt)||v.hp<v.maxhp*.55||hot){if(hot||v.hp<v.maxhp*.55)radio(v.team,`Jeep driver: Taking fire! Everybody out!`,v.x,v.y,'bad');unload(v)}}
  else if(v.task==='return'){if(v.dest==null&&!v.pathPending&&!v.path)vehSetDest(v,v.base);if(driveVeh(v,dt)&&!v.pathPending){v.task='wait';v.waitT=0}}}
function medTick(v,dt){const tm=teams[v.team],c=v.crew,cOk=c&&c.alive&&!c.down,cIn=cOk&&c.inVeh===v;
  // braver than before: only enemies right on top of it, or real damage, make it pull out
  v.heat=Math.max(0,(v.heat||0)-dt*1.2);
  // pull out if enemies are on top of it, it's badly hurt, or it's been taking steady fire for a few seconds
  const hot=()=>threatsNear(v.team,v.x,v.y,6*T).length>1||(now-(v.hitT??-99)<2&&v.hp<v.maxhp*.6)||v.heat>6;
  // the crew medic treats whoever's aboard, one at a time, while in or right beside the truck. No aid station any more.
  if(v.seats.length&&cOk&&(cIn||hyp(c.x-v.x,c.y-v.y)<5*T&&!c.dragging)){let left=0;for(const p of v.seats){if(p.healed)continue;p.treatT=(p.treatT||0)+dt;
      if(p.treatT>=(c.corps?5:8)){p.healed=true;for(const w of p.wounds)w.band=true;p.down=0;p.hp=p.maxHp;p.thought=`${c.name} patched me up in the back of the medevac.`}else left++}
    if(cIn)c.thought=left?`Working on ${left} in the back${v.moving?' while we drive':''}.`:'Everyone back here is patched.'}
  if(v.task==='wait'){v.moving=false;if(hot()){retreatVeh(v);return}if(now<(v.nextT||0))return;v.nextT=now+3;if(cOk&&!cIn)return;
    let best=null,bd=1e9;for(const u of units){if(!u.alive||u.team!==v.team||!u.down||u.inVeh)continue;if(v.avoid&&now-v.avoid.t<30&&hyp(u.x-v.avoid.x,u.y-v.avoid.y)<12*T)continue;const d=hyp(u.x-v.x,u.y-v.y);if(d<bd){bd=d;best=u}}
    if(!best)return;const i=nearV(best.x,best.y-tm.fwd*6*T);if(i<0||threatsNear(v.team,tcx(i),tcy(i),7*T).length>1)return;
    if(hyp(tcx(i)-v.x,tcy(i)-v.y)<4*T){v.task='stage';v.waitT=0;return}vehSetDest(v,i);v.task='drive'}
  else if(v.task==='drive'){if(hot()){retreatVeh(v);return}if(v.pathPending)return;if(!v.path||driveVeh(v,dt)){v.task='stage';v.waitT=0;v.path=null;v.dest=null}}
  else if(v.task==='stage'){v.moving=false;v.waitT+=dt;
    // full, or nobody left to collect: drive the wounded somewhere safe (a medic tent if one's close) and drop them off
    if(v.seats.length&&(cIn||!cOk)&&!units.some(u=>u.alive&&u.dragTo===v)&&(v.seats.length>=v.cap||!units.some(u=>u.alive&&u.team===v.team&&u.down&&!u.inVeh&&!u.draggedBy&&hyp(u.x-v.x,u.y-v.y)<22*T))){
      const tn=nearTent(v.team,v.x,v.y,30*T);let i=tn?nearV(tn.x,tn.y):-1;for(let k=1;i<0&&k<=4;k++){const j=nearV(v.x,v.y-tm.fwd*k*7*T);if(j>=0&&!threatsNear(v.team,tcx(j),tcy(j),10*T).length)i=j}
      if(i<0)i=nearV(v.x,v.y-tm.fwd*20*T);if(i>=0){vehSetDest(v,i);v.task='toTent';v.tent=tn;return}}
    if(cIn&&v.waitT>(c.corps?.2:1.5)&&v.seats.length<v.cap&&units.some(u=>u.alive&&u.team===v.team&&u.down&&!u.inVeh&&!u.draggedBy&&hyp(u.x-v.x,u.y-v.y)<22*T)){c.inVeh=null;const i=nearW(0,v.x+rr(-T,T),v.y+rr(-T,T),4);c.x=tcx(i);c.y=tcy(i);c.f=0;stopUnit(c);c.thought="Medevac medic, hopping out. Who's hurt?";bark(c,'Medic! Who needs me?',1)}
    if(hot()){retreatVeh(v);return}
    if(v.waitT>40&&!v.seats.length&&(!cOk||cIn)&&!units.some(u=>u.alive&&u.dragTo===v)){v.task='wait';v.nextT=now+4}}
  else if(v.task==='toTent'){if(v.pathPending)return;if(!v.path||driveVeh(v,dt)||!structs.includes(v.tent)){v.path=null;v.dest=null;const tn=v.tent;
    for(const p of v.seats){p.inVeh=null;p.healed=false;p.treatT=0;for(const w of p.wounds)w.band=true;p.down=0;p.hp=p.maxHp;p.recoverT=0;const i=nearW(0,(tn||v).x+rr(-1.5,1.5)*T,(tn||v).y+rr(-1.5,1.5)*T,3);p.x=tcx(i);p.y=tcy(i);p.f=0;stopUnit(p);p.aidBy=null;p.draggedBy=null;p.orderStamp=-1;p.thought='Dropped off patched up and on my feet. Back to my squad.'}v.seats=[];v.task='wait';v.nextT=now+3}}
  else if(v.task==='retreat'){if(v.pathPending)return;if(!v.path||driveVeh(v,dt)){v.task='wait';v.nextT=now+6;v.path=null;v.dest=null}}}
function retreatVeh(v){v.avoid={x:v.x,y:v.y,t:now};v.heat=0;const i=nearV(v.x,v.y-teams[v.team].fwd*14*T);v.task='retreat';if(i>=0)vehSetDest(v,i)}
// the medevac's own medic: fetch the downed near the truck and drag them in, then climb back aboard
// a medevac whose medic was killed sits empty: the nearest free medic goes and takes over as its crew
function joinMedevac(u){if(u.down||u.f!==0||u.player||u.dragging||now-u.lastCombat<5)return false;let best=null,bd=40*T;
  for(const v of vehicles){if(!v.alive||v.type!=='medic'||v.team!==u.team||(v.crew&&v.crew.alive))continue;if(v.crewClaim&&v.crewClaim!==u&&v.crewClaim.alive&&!v.crewClaim.down)continue;const d=hyp(v.x-u.x,v.y-u.y);if(d<bd){bd=d;best=v}}
  if(!best)return false;best.crewClaim=u;
  if(bd<2.5*T&&!best.moving){u.inVeh=best;u.crewOf=best;best.crew=u;best.crewClaim=null;u.corps=true;u.maxHp=u.hp=500;u.medkits=Math.max(u.medkits,12);stopUnit(u);u.thought="The medevac's medic is gone. I'm taking over the truck.";if(u.team===0)radio(0,`Command: ${u.name} has taken over as the medevac's medic.`,best.x,best.y,'cmd');return true}
  if(!u.path&&!u.pathPending)setGoal(u,0,nearW(0,best.x,best.y,3),false);u.thought=`The medevac has no medic — heading over to crew it (${m15(bd)}m).`;return true}
function crewThink(u){const v=u.crewOf;if(u.inVeh)return false;if(!v.alive){u.crewOf=null;return false}if(v.disabled)return false;if(u.dragging)return false;
  if(v.task==='stage'&&v.seats.length<v.cap){let best=null,bd=1e9;
    for(const m of units){if(!m.alive||m.team!==u.team||!m.down||m.inVeh||m.draggedBy||(m.aidBy&&m.aidBy!==u&&m.aidBy.alive))continue;if(hyp(m.x-v.x,m.y-v.y)>22*T)continue;const dd=hyp(m.x-u.x,m.y-u.y);if(dd<bd){bd=dd;best=m}}
    if(best){best.aidBy=u;u.aidT=best;if(bd<1.6*T&&best.f===u.f){u.dragging=best;best.draggedBy=u;u.dragTo=v;setGoal(u,0,nearW(0,v.x,v.y,4),false);u.thought=`Got ${best.name}. Dragging them to the medevac.`;bark(u,pick(VL.revive));return true}
      if(!u.path&&!u.pathPending||u.goal&&u.goal.i!==tileOf(best.x,best.y))setGoal(u,best.f,tileOf(best.x,best.y),false);u.boost=Math.max(u.boost,.8);u.thought=`${best.name} is down ${m15(bd)}m from the truck — going to get them.`;return true}}
  if(hyp(v.x-u.x,v.y-u.y)<2.5*T&&!v.moving){u.inVeh=v;stopUnit(u);u.thought=v.seats.length?'Back in the medevac, working on the wounded.':'Back in the medevac.';return true}
  if(!u.path&&!u.pathPending)setGoal(u,0,nearW(0,v.x,v.y,4),false);u.thought=v.seats.length?'Back to the truck — patients need me.':'Heading back to the medevac.';return true}
function unload(v){for(const p of v.seats){p.inVeh=null;p.jeepT=now+40;const i=nearW(0,v.x+rr(-T,T),v.y+rr(-T,T),5);p.x=tcx(i);p.y=tcy(i);p.f=0;p.goal=null;p.path=null;p.goalIsOrder=false;p.thought='Out of the jeep. Moving up on foot.'}
  v.seats=[];v.task='return';v.path=null;v.dest=null}
function tankTick(v,dt){
  if(v.mgDead&&rand()<.12)addP(2,v.x+Math.cos(v.turret)*6,v.y+Math.sin(v.turret)*6,0,{vx:rr(-6,6),vy:rr(-12,-4),life:rr(1,2),size:rr(3,6)});
  v.cool-=dt;v.mg-=dt;v.percT-=dt;
  if(v.percT<=0){v.percT=.35;let bt=null,bd=1e9,mt=null,md=1e9;
    let atNear=null;for(const e of units){if(!e.alive||e.team===v.team||e.inVeh)continue;const d=hyp(e.x-v.x,e.y-v.y);if(d>24*T||!canSee(v,e))continue;e.seenT[v.team]=now;intel(v.team,e);if(d<md){md=d;mt=e}const pd=e.rockets>0&&!e.down?d-15*T:d;if(pd<bd){bd=pd;bt=e}if(e.rockets>0&&!e.down&&d<22*T&&(!atNear||d<hyp(atNear.x-v.x,atNear.y-v.y)))atNear=e}
    // a launcher team inside rocket range: back the tank out to 28 tiles, still firing
    if(atNear&&now>(v.revT||0)&&!v.disabled){const dx=v.x-atNear.x,dy=v.y-atNear.y,dl=hyp(dx,dy)||1,i=nearV(v.x+dx/dl*10*T,v.y+dy/dl*10*T);if(i>=0){vehSetDest(v,i);v.revT=now+8}}
    for(const e of vehicles){if(!e.alive||e.team===v.team||e.type==='medic')continue;const d=hyp(e.x-v.x,e.y-v.y);if(d>30*T||!canSee(v,e))continue;e.seenT[v.team]=now;intel(v.team,e);if(d-30*T<bd){bd=d-30*T;bt=e}}
    v.target=bt;v.mgT=md<20*T?mt:null}
  if(v.target&&!v.target.alive)v.target=null;if(v.mgT&&!v.mgT.alive)v.mgT=null;
  if(v.target){const a=Math.atan2(v.target.y-v.y,v.target.x-v.x);v.turret=turnTo(v.turret,a,dt*.9);
    if(v.cool<=0&&Math.abs(angDiff(a,v.turret))<.05){v.cool=v.mgDead?7:9;fireShell(v,v.target)}}
  else v.turret=turnTo(v.turret,v.ang,dt*.6);
  if(v.mgT&&!v.mgDead&&v.mg<=0){if(v.mgBurst<=0)v.mgBurst=ri(5,10);v.mgBurst--;v.mg=v.mgBurst>0?.09:rr(.8,1.6);shoot(v,v.mgT,v.mgT.x,v.mgT.y)}
  const engage=v.target&&hyp(v.target.x-v.x,v.target.y-v.y)<26*T&&now>(v.revT||0)-2;
  if(!engage&&v.dest!=null){if(!v.path&&!v.pathPending)requestPath(v);if(driveVeh(v,dt)&&v.path){v.dest=null;v.path=null}}else v.moving=false}
function fireShell(v,t){
  const bx=v.x+Math.cos(v.turret)*26,by=v.y+Math.sin(v.turret)*26;muzzles.push({x:bx,y:by,a:v.turret,f:0,life:.12,big:true,sh:v});sfx('cannon',v.x,v.y);
  for(let k=0;k<8;k++)addP(2,bx,by,0,{vx:Math.cos(v.turret)*rr(10,60)+rr(-20,20),vy:Math.sin(v.turret)*rr(10,60)+rr(-20,20),life:rr(1,2),size:rr(5,9)});
  const hit=rand()<.75,px=t.x+(hit?0:rr(-1.5,1.5)*T),py=t.y+(hit?0:rr(-1.5,1.5)*T);noise(v.x,v.y,0,v.team,2);
  shells.push({x0:bx,y0:by,x:bx,y:by,tx:px,ty:py,f:t.f||0,t:0,dur:hyp(px-bx,py-by)/900,src:v,veh:t.type&&hit?t:null})}
function fireRocket(u,t){const a=Math.atan2(t.y-u.y,t.x-u.x)+rr(-.075,.075);rockets.push({x:u.x,y:u.y,a,f:u.f,life:2.4,team:u.team,src:u});sfx('rocket',u.x,u.y);
  for(let k=0;k<8;k++)addP(2,u.x-Math.cos(a)*10,u.y-Math.sin(a)*10,u.f,{vx:-Math.cos(a)*rr(30,80)+rr(-20,20),vy:-Math.sin(a)*rr(30,80)+rr(-20,20),life:rr(1,2),size:rr(4,8)});noise(u.x,u.y,u.f,u.team,1.6)}
function updateRockets(dt){
  for(let k=rockets.length-1;k>=0;k--){const r=rockets[k];r.life-=dt;let boom=r.life<=0;
    for(let s=0;s<3&&!boom;s++){r.x+=Math.cos(r.a)*100*dt;r.y+=Math.sin(r.a)*100*dt;if(blocksSight(r.f,tileOf(r.x,r.y)))boom=true;
      for(const v of vehicles)if(v.alive&&v.team!==r.team&&hyp(v.x-r.x,v.y-r.y)<22){vehHit(v,r.src);skipVeh=v;boom=true;break}}
    if(rand()<.8)addP(2,r.x,r.y,r.f,{vx:rr(-6,6),vy:rr(-6,6),life:rr(.6,1.2),size:rr(3,5)});
    if(r.f>0&&!cell[r.f][tileOf(r.x,r.y)])r.f=0;
    if(boom){rockets.splice(k,1);explode(r.x,r.y,r.f,1.8,130,r.src,'a rocket');skipVeh=null}}}
function updateShells(dt){for(let k=shells.length-1;k>=0;k--){const s=shells[k];s.t+=dt;const p=Math.min(1,s.t/s.dur);s.x=s.x0+(s.tx-s.x0)*p;s.y=s.y0+(s.ty-s.y0)*p;
  if(p>=1){shells.splice(k,1);if(s.veh){vehHit(s.veh,s.src);skipVeh=s.veh}explode(s.tx,s.ty,s.f,2.6,230,s.src,'a tank shell');skipVeh=null}}}

// ================= COMMAND (support for both sides is decided by staff AI) =================
function issueOrder(sq,o){sq.order=o;sq.orderStamp++;sq.orderT=now;for(const m of sq.members)if(m.alive){m.goalIsOrder=false;m.orderStamp=-1}}
const ptNear=(x,y)=>{let b=null,bd=26*T;for(const p of points){const d=hyp(p.x-x,p.y-y);if(d<bd){bd=d;b=p}}return b};
function playerOrder(sq,wx,wy){
  sq.playerT=now;const b=bld[tileOf(wx,wy)],P=ptNear(wx,wy);
  if(b>=0){const B=buildings[b];issueOrder(sq,{type:'clear',bld:b,x:(B.bx+B.bw/2)*T,y:(B.by+B.bh/2)*T,pt:P?P.id:null});radio(0,`${sq.name}-1: Copy, clearing the ${B.floors}-story ${bName(B).toLowerCase()} at ${grid(wx,wy)}.`,wx,wy,'cmd')}
  else{issueOrder(sq,{type:'move',x:wx,y:wy,pt:P?P.id:null});radio(0,`${sq.name}-1: Copy, moving to ${P?`point ${P.n}`:grid(wx,wy)}.`,wx,wy,'cmd')}}
function pickObjective(team,sq){
  const m=sq.members.filter(x=>x.alive);let cx=0,cy=0;for(const u of m){cx+=u.x;cy+=u.y}cx/=m.length||1;cy/=m.length||1;
  const dsp=desperation(team);
  if(rand()<.32-dsp*.25){const S=frontSector(team,cx,cy);if(S)return{type:'move',x:S.cx+rr(-3,3)*T,y:S.cy+rr(-3,3)*T,pt:null,sec:S.id}}
  let P=null,bs=-1e9;
  for(const p of points){let s=rand()*1.5-hyp(p.x-cx,p.y-cy)/T*.03;if(p.owner!==team)s+=3+(p.owner===1-team?dsp*3:0);else if([...teams[team].intel.values()].some(c=>now-c.t<15&&hyp(c.x-p.x,c.y-p.y)<20*T))s+=2.5;else s-=2;
    for(const o of teams[team].squads)if(o!==sq&&o.order&&o.order.pt===p.id&&o.members.some(x=>x.alive))s-=1.7;if(s>bs){bs=s;P=p}}
  if(rand()<.35)return{type:'move',x:P.x+rr(-5,5)*T,y:P.y+rr(-5,5)*T,pt:P.id};
  const near=buildings.filter(b=>hyp((b.bx+b.bw/2)*T-P.x,(b.by+b.bh/2)*T-P.y)<18*T&&b.id!==sq.lastBld&&!hotBld(team,b.id));
  if(!near.length)return{type:'move',x:P.x,y:P.y,pt:P.id};
  const b=pick(near);sq.lastBld=b.id;return{type:'clear',bld:b.id,x:(b.bx+b.bw/2)*T,y:(b.by+b.bh/2)*T,pt:P.id}}
function findCluster(team){const arr=[...teams[team].intel.values()].filter(c=>now-c.t<10&&!c.veh&&c.ref.alive);let best=null,bc=0;
  for(const a of arr){let n=0,sx=0,sy=0;for(const b of arr)if(hyp(a.x-b.x,a.y-b.y)<5*T){n++;sx+=b.x;sy+=b.y}if(n>bc){bc=n;best={x:sx/n,y:sy/n,n}}}return best}
function friendliesNear(team,x,y,r){let n=0;for(const u of units)if(u.alive&&u.team===team&&hyp(u.x-x,u.y-y)<r)n++;return n}
function aiOrders(team,announce){
  for(const sq of teams[team].squads){const m=sq.members.filter(x=>x.alive);if(!m.length)continue;if(team===0&&now-sq.playerT<180)continue;const age=now-sq.orderT;
    // a squad that hasn't fought in a minute, sitting on ground we already own, moves on sooner
    if(sq.plan)continue;
    if(sq.order&&sq.order.type==='clear'&&!m.some(x=>x.role==='shotgun'&&!x.down)){const c=m[0];let br=null,bd=30*T;
      for(const q of teams[team].squads){if(q===sq||q.plan||(q.order&&q.order.type==='clear'))continue;for(const x of q.members){if(!x.alive||x.down||x.role!=='shotgun'||x.c4op)continue;const d=hyp(x.x-c.x,x.y-c.y);if(d<bd){bd=d;br=x}}}
      if(br){br.sq.members.splice(br.sq.members.indexOf(br),1);sq.members.push(br);br.sq=sq;br.orderStamp=-1;br.flankT=now+90;br.thought=`${sq.name} needs a breacher on their building. On my way.`;
        if(team===0)radio(0,`${sq.name}-1: Need a breacher to lead us in — ${br.name}, you're with us.`,c.x,c.y,'cmd')}}
    // quiet and sitting on our own ground: move on, unless they're the one squad garrisoning that point
    const quiet=m.every(x=>now-x.lastCombat>60)&&sq.order&&(sq.order.pt==null||(points[sq.order.pt].owner===team&&teams[team].squads.some(q=>q!==sq&&q.id<sq.id&&q.order&&q.order.pt===sq.order.pt&&q.members.some(x=>x.alive))));
    if(!sq.order||age>rr(100,160)*(1-desperation(team)*.6)||(m.length<=2&&age>40)||(quiet&&age>50)){const o=pickObjective(team,sq);issueOrder(sq,o)}}}
// planned assaults: gather 2-3 squads out of sight, soften the point up, then hit it from different sides at once
function planTick(team){const tm=teams[team],pl=tm.plan,live=q=>q.members.some(m=>m.alive&&!m.down);
  if(pl){const sqs=pl.sqs.filter(live),P=points[pl.pt];
    if(!sqs.length||now-pl.t>220||(pl.phase==='go'&&now-pl.goT>90)){for(const q of pl.sqs)q.plan=null;tm.plan=null;return}
    if(pl.phase==='gather'){
      if(!pl.spotted){const D=teams[1-team];let n=0;for(const c of D.intel.values())if(now-c.t<8&&!c.veh&&hyp(c.x-pl.sx,c.y-pl.sy)<14*T)n++;
        if(n>=4){pl.spotted=true;radio(0,team===1?`Intercept: Vanta is massing near ${grid(pl.sx,pl.sy)} — looks like an assault on point ${P.n}!`:`Command: They've spotted our staging area. Move fast.`,pl.sx,pl.sy,'bad');
          if(P.owner===1-team){const q=D.squads.filter(q=>!q.plan&&live(q)&&!(q.id===undefined)&&!(1-team===0&&now-q.playerT<180)).sort((a,b)=>hyp(a.leader?a.leader.x-P.x:0,a.leader?a.leader.y-P.y:0)-hyp(b.leader?b.leader.x-P.x:0,b.leader?b.leader.y-P.y:0))[0];
            if(q)issueOrder(q,{type:'move',x:P.x,y:P.y,pt:P.id})}}}
      let ready=0,tot=0;for(const q of sqs)for(const m of q.members)if(m.alive&&!m.down){tot++;if(hyp(m.x-pl.sx,m.y-pl.sy)<10*T)ready++}
      if(ready>=tot*.7||now-pl.t>80){pl.phase='go';pl.goT=now;tm.req={x:P.x,y:P.y,sq:'Command',t:now};const base=Math.atan2(P.y-pl.sy,P.x-pl.sx);
        sqs.forEach((q,k)=>{const a=base+Math.PI+(k-(sqs.length-1)/2)*1.1,i=nearW(0,P.x+Math.cos(a)*5*T,P.y+Math.sin(a)*5*T,8);issueOrder(q,{type:'move',x:i>=0?tcx(i):P.x,y:i>=0?tcy(i):P.y,pt:P.id})});
        if(team===0)radio(0,`Command: Assault on point ${P.n} — ${sqs.map(q=>q.name).join(', ')}, GO GO GO!`,P.x,P.y,'cmd')}}
    return}
  if(now<(tm.planT??100))return;tm.planT=now+rr(110,190);
  const free=tm.squads.filter(q=>!q.plan&&live(q)&&q.members.filter(m=>m.alive&&!m.down).length>=3&&!(team===0&&now-q.playerT<180));if(free.length<3)return;
  const cen=q=>{const m=q.members.filter(x=>x.alive);return{x:m.reduce((a,x)=>a+x.x,0)/m.length,y:m.reduce((a,x)=>a+x.y,0)/m.length}};
  const tg=points.filter(p=>p.owner!==team);if(!tg.length)return;const fc=free.map(cen),fx=fc.reduce((a,c)=>a+c.x,0)/fc.length,fy=fc.reduce((a,c)=>a+c.y,0)/fc.length;
  const P=tg.sort((a,b)=>hyp(a.x-fx,a.y-fy)-hyp(b.x-fx,b.y-fy))[ri(0,Math.min(1,tg.length-1))];let sx=P.x,sy=P.y-tm.fwd*24*T;
  for(let k=0;k<4&&threatsNear(team,sx,sy,12*T).length;k++)sy-=tm.fwd*6*T;const si=nearW(0,clamp(sx,6*T,MW-6*T),clamp(sy,6*T,MH-6*T),10);if(si<0)return;
  const sqs=free.map((q,k)=>[q,hyp(fc[k].x-tcx(si),fc[k].y-tcy(si))]).sort((a,b)=>a[1]-b[1]).slice(0,ri(2,3)).map(a=>a[0]);
  const plan={pt:P.id,sx:tcx(si),sy:tcy(si),sqs,phase:'gather',t:now};tm.plan=plan;
  sqs.forEach((q,k)=>{q.plan=plan;const i=nearW(0,plan.sx+(k-1)*4*T,plan.sy,6);issueOrder(q,{type:'move',x:i>=0?tcx(i):plan.sx,y:i>=0?tcy(i):plan.sy,pt:null})});
  if(team===0)radio(0,`Command: ${sqs.map(q=>q.name).join(', ')} — form up at ${grid(plan.sx,plan.sy)}. We hit point ${P.n} together.`,plan.sx,plan.sy,'cmd')}
function aiTanks(team){for(const v of vehicles)if(v.alive&&v.team===team&&v.type==='tank'&&v.dest==null&&!v.target&&now-v.playerT>90&&!v.disabled){const cl=findCluster(team),p=pick(points.filter(p=>p.owner!==team))||points[1],tx=cl?cl.x:p.x,ty=cl?cl.y:p.y;
  // stand off: stop about 20 tiles short of the target, on our own side, and shell from there
  const bx=tcx(v.base),by=tcy(v.base),d=hyp(bx-tx,by-ty)||1;vehSetDest(v,nearV(tx+(bx-tx)/d*20*T,ty+(by-ty)/d*20*T))}}
const INCOME=5;
// extra armour fund, only for tanks, so mortar and reinforcement spending can't starve armour forever
const budget=(tm,type)=>tm.points+(type==='tank'?tm.armor||0:0);
const atCount=team=>units.filter(u=>u.alive&&!u.down&&u.team===team&&u.role==='at'&&u.rockets>0).length;
// what this team's command wants to buy, most urgent first; p = chance it goes ahead on a given check
function wantSpend(team){
  const tm=teams[team],al=alive(team),W2=[],myAT=atCount(team);
  const hasTank=vehicles.some(v=>v.alive&&v.team===team&&v.type==='tank'),enemyTank=vehicles.some(v=>v.alive&&v.team!==team&&v.type==='tank');
  const et=[...tm.intel.values()].find(c=>c.veh==='tank'&&now-c.t<15&&c.ref.alive);
  if(enemyTank&&myAT<4&&al<=tm.cap-3)W2.push({type:'reinf',at:true,p:.9,why:`enemy armour on the field and only ${myAT} AT left`});
  if(et&&friendliesNear(team,et.x,et.y,8*T)===0)W2.push({type:'air',x:et.x,y:et.y,p:.3,why:'enemy armor spotted'});
  // fewer launchers of our own = more reason to bring our own armour
  if(!hasTank&&now>120)W2.push({type:'tank',p:clamp(.25+(4-myAT)*.15+(enemyTank?.2:0),.2,.9),why:myAT<2?'almost no anti-tank left':enemyTank?'match their armour':'armour to break the line'});
  if(al<=tm.cap-4&&now>90&&!vehicles.some(v=>v.alive&&v.team===team&&v.type==='gun'&&!v.disabled))W2.push({type:'gun',p:.5,why:'an armored gun truck to carry a squad in'});
  if(al<=tm.cap-4)W2.push({type:'reinf',p:.75,why:`down to ${al} soldiers`});
  if(!vehicles.some(v=>v.alive&&v.team===team&&v.type==='medic'))W2.push({type:'medevac',p:1,why:'no medevac truck'});
  const req=tm.req&&now-tm.req.t<25?tm.req:null,cl=req||findCluster(team);
  if(cl&&friendliesNear(team,cl.x,cl.y,6*T)===0){const why=req?`${req.sq} requested it`:`${cl.n} hostiles bunched up`,d=desperation(team);
    if(cl.n>=5-Math.round(d*2))W2.push({type:'air',x:cl.x,y:cl.y,p:.25+d*.25,why,clr:1});
    if(cl.n>=3)W2.push({type:'mortar',x:cl.x,y:cl.y,p:.22,why,clr:1})}
  for(const sq of tm.squads){const m=sq.members.filter(x=>x.alive);if(m.length<3)continue;const fr=m.reduce((a,u)=>a+(u.mag+u.reserve)/(u.wep.mag+u.wep.res),0)/m.length;
    if(fr<.35){const l=sq.leader||m[0];if(!crates.some(c=>c.team===team&&hyp(c.x-l.x,c.y-l.y)<20*T)){W2.push({type:'supply',x:l.x,y:l.y,p:1,why:`${sq.name} is running dry`});break}}}
  return W2}
function aiSpend(team){const tm=teams[team];
  for(const w of wantSpend(team)){if(budget(tm,w.type)<SUPPORT[w.type].cost||rand()>w.p)continue;if(w.clr)tm.req=null;return callSupport(team,w.type,w.x,w.y,w.why,w.at)}}
// the commander picks the reinforcement mix: launchers against armour, a medic if short, a sniper if none,
// breachers when enemies are holed up in buildings, an engineer if vehicles need fixing, MGs against big numbers
function reinfRoles(team,n){const tm=teams[team],al=units.filter(u=>u.alive&&u.team===team),c=r=>al.filter(u=>u.role===r).length;
  const armour=vehicles.filter(v=>v.alive&&v.team!==team&&(v.type==='tank'||v.type==='gun')).length,hotB=(tm.calls||[]).filter(q=>q.kind==='bld'&&now-q.t<40).length,
    broken=vehicles.some(v=>v.alive&&v.team===team&&v.disabled),foes=[...tm.intel.values()].filter(q=>now-q.t<15&&!q.veh).length;
  const want={at:armour?Math.max(.5,(3+armour*2)-atCount(team))*1.5:.6,medic:al.length>c('medic')*8?2.5:.4,marks:c('marks')<2?2:.3,shotgun:hotB?1.5+hotB:.7,eng:broken?2:c('eng')<1?.6:.1,lmg:foes>12?2.5:1.1,rifle:2.6};
  const roles=['leader'];for(let k=1;k<n;k++){const r=wpick(want);roles.push(r);want[r]*=r==='rifle'?.7:.4}return roles}
const ROLE_SHORT={at:'AT',medic:'medic',marks:'sniper',shotgun:'breacher',eng:'engineer',lmg:'MG',rifle:'rifle',leader:'lead'};
function mixText(roles){const n={};for(const r of roles.slice(1))n[r]=(n[r]||0)+1;return Object.entries(n).map(([r,k])=>`${k} ${ROLE_SHORT[r]}`).join(', ')}
function callSupport(team,type,x,y,why,at){
  const ok=doSupport(team,type,x,y,why,at);if(ok)teams[team].buys.push({t:now,k:at?'reinfAT':type});if(ok&&team===0){const tm=teams[0],ls=tm.squads.filter(q=>q.leader&&q.leader.alive);
    const by=why&&why.endsWith(' requested it')?why.split(' ')[0]+'-1':ls.length?pick(ls).name+'-1':'Command';supLog(type,x,y,by)}return ok}
const SUPNAME={gun:'a gun truck',reinfAT:'anti-tank reinforcements',reinf:'reinforcements',supply:'a supply drop',medevac:'a medevac truck',mortar:'mortars',air:'an airstrike',tank:'a TANK'};
function supLog(type,x,y,by){const el=document.getElementById('supFeed');if(!el)return;const d=document.createElement('div');d.born=performance.now();
  d.textContent=`${String(Math.floor(now/60)).padStart(2,'0')}:${String(Math.floor(now%60)).padStart(2,'0')}  ${by} called ${SUPNAME[type]}${x!=null&&(type==='mortar'||type==='air')?' on '+grid(x,y):''}`;
  if(type==='tank'||type==='reinfAT')d.className='tank';if(x!=null)d.onclick=()=>{cam.x=x;cam.y=y;clampCam()};el.appendChild(d);while(el.children.length>4)el.removeChild(el.firstChild)}
const airWarn=[];
// jets overhead: everyone near the target (both sides) scrambles, some lose it
function airFear(cx,cy){for(const u of units){if(!u.alive||u.inVeh||u.down||u.player||u.crewOf)continue;const d=hyp(u.x-cx,u.y-cy);if(d>16*T)continue;
  u.stress=Math.min(130,u.stress+10+40*(1-d/(16*T))/u.nerve);if(now<(u.airT||0))continue;u.airT=now+4;bark(u,pick(['AIRSTRIKE!','Jets! Get down!','Incoming air — MOVE!','Take cover!']),1);
  if(u.f===0&&!u.manning){if(rand()<.25*(1.5-u.nerve)){u.trauma='jets screaming in overhead';startPanic(u)}else if(retreatFrom(u,cx,cy,13*T,'Jets inbound — getting clear of the strike zone!'))u.airFleeT=now+6}}}
function doSupport(team,type,x,y,why,at){
  const tm=teams[team],s=SUPPORT[type];if(budget(tm,type)<s.cost)return false;
  if(type==='gun'){const n=Math.min(4,tm.cap-alive(team));if(n<3)return false;tm.points-=s.cost;const v=mkVeh(team,'gun',nearV(rr(.2,.8)*W*T,tm.base.y)),sq=spawnSquad(team,v.x,v.y,n,false,false,reinfRoles(team,n));
    for(const m of sq.members){m.inVeh=v;v.seats.push(m);stopUnit(m)}issueOrder(sq,pickObjective(team,sq));const o=sq.order,bx=v.x,by=v.y,dl=hyp(bx-o.x,by-o.y)||1;
    vehSetDest(v,nearV(o.x+(bx-o.x)/dl*10*T,o.y+(by-o.y)/dl*10*T));v.task='drive';radio(team,`Gun truck: ${sq.name} mounted up, rolling for ${o.pt!=null?'point '+points[o.pt].n:grid(o.x,o.y)}.`,v.x,v.y,'sup');return true}
  if(type==='reinf'){const n=Math.min(6,tm.cap-alive(team));if(n<3)return false;tm.points-=s.cost;const mix=reinfRoles(team,n),sq=spawnSquad(team,rr(14,W-14)*T,tm.base.y,n,false,false,mix);issueOrder(sq,pickObjective(team,sq));
    radio(team,`Command: Reinforcements arrived — ${sq.name} (${mixText(mix)}) heading for ${sq.order.pt!=null?'point '+points[sq.order.pt].n:grid(sq.order.x,sq.order.y)}.`,sq.leader.x,sq.leader.y,'sup');return true}
  if(type==='tank'){const a=Math.min(tm.armor||0,s.cost);tm.armor-=a;tm.points-=s.cost-a}else tm.points-=s.cost;
  if(type==='mortar'){for(let k=0;k<5;k++)strikes.push({t:now+4+k*.6+rr(0,.3),x:x+rr(-4,4)*T,y:y+rr(-4,4)*T,R:2,D:120,team,kind:'mortar fire',warn:{x,y,r:4.5*T}});radio(team,`Command: Mortars on ${grid(x,y)} — ${why}. Splash in 4.`,x,y,'sup')}
  else if(type==='air'){const base=(rand()<.5?0:Math.PI)+rr(-.35,.35),tJ=now+3.5,runs=[];
    // wave 1, the original run: one jet from our side, nine bombs in a tight line along its path
    {const dx0=x-tm.base.x,dy0=y-tm.base.y,dl=hyp(dx0,dy0)||1,dx=dx0/dl,dy=dy0/dl;
      for(let k=-4;k<=4;k++)strikes.push({t:tJ+1.4+(k+4)*.07,x:x+dx*k*1.7*T,y:y+dy*k*1.7*T,R:3,D:300,team,kind:'the airstrike',crater:1});
      planes.push({x0:x-dx*70*T,y0:y-dy*70*T,x1:x+dx*70*T,y1:y+dy*70*T,t0:tJ,dur:2.8,team,cx:x,cy:y});runs.push({x0:x-dx*8*T,y0:y-dy*8*T,x1:x+dx*8*T,y1:y+dy*8*T})}
    // waves 2 and 3: two strafing passes side by side, same direction, guns only
    for(const[off,t0]of[[3.6,3],[-3.6,5]]){const dx=Math.cos(base),dy=Math.sin(base),px=-dy*off*T,py=dx*off*T,L=8*T,x0=x+px-dx*L,y0=y+py-dy*L,x1=x+px+dx*L,y1=y+py+dy*L;
      for(let q=0;q<36;q++){const p=q/35,w=rr(-3.8,3.8)*T;strikes.push({t:tJ+t0+1+p*.55,x:x0+(x1-x0)*p-dy*w+dx*rr(-.6,.6)*T,y:y0+(y1-y0)*p+dx*w+dy*rr(-.6,.6)*T,R:1.2,D:75,team,kind:'cannon fire from the jet',strafe:1,dx,dy})}
      planes.push({x0:x+px-dx*70*T,y0:y+py-dy*70*T,x1:x+px+dx*70*T,y1:y+py+dy*70*T,t0:tJ+t0,dur:2.6,team,cx:x,cy:y});runs.push({x0,y0,x1,y1})}
    // wave 4: the bomber, six heavy bombs spaced well apart
    const ab=base+Math.PI/2+rr(-.3,.3),bx=Math.cos(ab),by=Math.sin(ab);
    for(let q=0;q<6;q++){const o=(q-2.5)*3.6*T;strikes.push({t:tJ+8.9+q*.16,x:x+bx*o,y:y+by*o,R:5.6,D:540,team,kind:'the airstrike',crater:1,big:1})}
    planes.push({x0:x-bx*70*T,y0:y-by*70*T,x1:x+bx*70*T,y1:y+by*70*T,t0:tJ+7.5,dur:2.8,team,bomber:1,cx:x,cy:y});runs.push({x0:x-bx*10*T,y0:y-by*10*T,x1:x+bx*10*T,y1:y+by*10*T});
    // the danger band is for you to see; the soldiers on the ground only react once a jet is actually on them
    for(const r of runs)airWarn.push({...r,t:tJ+10.5,team});
    radio(team,`Hammer-1: Inbound on ${grid(x,y)} — bombing run, two gun runs, then the heavies. ${why}.`,x,y,'sup')}
  else if(type==='medevac'){const v=mkVeh(team,'medic',nearV(W*.4*T,tm.base.y));radio(team,'Medevac: Replacement ambulance at the aid station.',v.x,v.y,'sup')}
  else if(type==='supply'){drops.push({x,y,t:now+3,team});radio(team,`Logistics: Supply crate dropping on ${grid(x,y)} — ${why}.`,x,y,'sup')}
  else if(type==='tank'){const i=nearV(W*T/2,tm.base.y),v=mkVeh(team,'tank',i);vehSetDest(v,nearV(points[1].x,points[1].y));radio(team,`Armor-1: Tank on the field, rolling out.`,v.x,v.y,'sup')}
  return true}
function updateStrikes(){
  for(let k=strikes.length-1;k>=0;k--){const s=strikes[k];if(now>=s.t){strikes.splice(k,1);
    // gun runs are bullets, not bombs: dust kicks and wounds, no fireball
    if(s.strafe){explode(s.x,s.y,0,s.R,s.D,{team:s.team,kills:0},s.kind,true);for(let q=0;q<5;q++)addP(7,s.x+rr(-4,4),s.y+rr(-4,4),0,{vx:rr(-20,20),vy:rr(-20,20),life:rr(.6,1.2),size:rr(4,8)});sfx('rifle',s.x,s.y)}
    else strikeAt(s.x,s.y,s.R,s.D,{team:s.team,kills:0},s.kind);if(s.crater)crater(s.x,s.y,s.R);if(s.big)bigBlast(s.x,s.y);if(s.strafe&&!s.gun){const k=1/(1+(hyp(s.x-cam.x,s.y-cam.y)*cam.z/520)**2);shake=Math.max(shake,3*k)}if(s.strafe)tracers.push({x0:s.x-(s.dx||0)*120+rr(-6,6),y0:s.y-(s.dy||0)*120+rr(-6,6),x1:s.x,y1:s.y,life:.08,f:0})}}
  for(let k=airWarn.length-1;k>=0;k--)if(now>airWarn[k].t)airWarn.splice(k,1)
  for(let k=drops.length-1;k>=0;k--){const d=drops[k];if(now>=d.t){drops.splice(k,1);crates.push({x:d.x,y:d.y,team:d.team,stock:8})}}
  for(let k=planes.length-1;k>=0;k--){const p=planes[k];if(!p.snd&&now>=p.t0){p.snd=1;sfx('jet',(p.x0+p.x1)/2,(p.y0+p.y1)/2)}
    // nobody on the ground knows it's an airstrike until the jet is actually on top of them
    if(p.cx!=null&&!p.feared&&now>=p.t0){const q=(now-p.t0)/p.dur;if(hyp(p.x0+(p.x1-p.x0)*q-p.cx,p.y0+(p.y1-p.y0)*q-p.cy)<24*T){p.feared=1;airFear(p.cx,p.cy)}}if(now>p.t0+p.dur)planes.splice(k,1)}}
function leaderTick(){
  for(const tm of teams)for(const sq of tm.squads){const l=sq.leader;if(!l||!l.alive)continue;
    const al=sq.members.filter(m=>m.alive),eng=al.filter(m=>m.target&&!m.target.type).length;
    if(eng>=2){const cl=findCluster(tm.id);if(cl&&cl.n>=3&&hyp(cl.x-l.x,cl.y-l.y)<35*T){tm.req={x:cl.x,y:cl.y,n:cl.n,t:now,sq:sq.name};radioRL(sq,'req',40,`${sq.name}-1: Pinned by ${cl.n} hostiles at ${grid(cl.x,cl.y)}! Requesting fire mission!`,cl.x,cl.y,'req')}}}}
function pointTick(){
  for(const p of points){const n=[0,0];for(const u of units)if(u.alive&&!u.down&&hyp(u.x-p.x,u.y-p.y)<p.r)n[u.team]++;
    p.cont=n[0]>0&&n[1]>0;const was=p.owner;
    if(n[0]&&!n[1])p.prog=Math.min(100,p.prog+4+n[0]*1.5);else if(n[1]&&!n[0])p.prog=Math.max(-100,p.prog-4-n[1]*1.5);
    if(p.prog>=100)p.owner=0;else if(p.prog<=-100)p.owner=1;else if((p.owner===0&&p.prog<=0)||(p.owner===1&&p.prog>=0))p.owner=-1;
    if(p.owner!==was){if(p.owner===0)radio(0,`Command: Point ${p.n} — ${p.name} — is ours.`,p.x,p.y,'cmd');else if(p.owner===1)radio(0,`Command: We've lost point ${p.n} — ${p.name}.`,p.x,p.y,'bad');else if(was===0)radio(0,`Command: Point ${p.n} is contested — we're losing it!`,p.x,p.y,'bad')}
    if(p.owner>=0)teams[p.owner].score++}}

// ================= SECTORS / DESPERATION =================
const sectors=[],sectorOf=new Uint8Array(N);let terrC=null,terrDirty=true,overlay=false;
function genSectors(){const nx=BIG?12:9,ny=BIG?9:6;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)sectors.push({id:sectors.length,sx:(i+.5)*W/nx+rr(-6,6),sy:(j+.5)*H/ny+rr(-5,5),owner:-1,prog:0,cx:0,cy:0,n:0});
  for(let t=0;t<N;t++){const x=t%W,y=(t/W)|0;let b=0,bd=1e9;for(const q of sectors){const d=(x-q.sx)**2+(y-q.sy)**2;if(d<bd){bd=d;b=q.id}}sectorOf[t]=b;const S=sectors[b];S.cx+=x;S.cy+=y;S.n++}
  for(const q of sectors){q.cx=(q.cx/q.n+.5)*T;q.cy=(q.cy/q.n+.5)*T;if(q.cy<24*T){q.owner=1;q.prog=-100;q.home=1}else if(q.cy>MH-24*T){q.owner=0;q.prog=100;q.home=1}}terrC=mkC(W,H)}
// every held sector trickles score, so fighting over open ground between points matters
function sectorTick(){const n=sectors.map(()=>[0,0]);for(const u of units)if(u.alive&&!u.down&&!u.inVeh)n[sectorOf[tileOf(u.x,u.y)]][u.team]++;
  for(const q of sectors){const[a,b]=n[q.id],was=q.owner;if(a&&!b)q.prog=Math.min(100,q.prog+2+a);else if(b&&!a)q.prog=Math.max(-100,q.prog-2-b);
    if(q.prog>=100)q.owner=0;else if(q.prog<=-100)q.owner=1;else if((q.owner===0&&q.prog<=0)||(q.owner===1&&q.prog>=0))q.owner=-1;if(q.owner!==was)terrDirty=true;if(q.owner>=0&&!q.home)teams[q.owner].scoreF+=.04}
  for(const tm of teams){const k=Math.floor(tm.scoreF);tm.score+=k;tm.scoreF-=k}}
function drawTerritory(){const g=terrC.getContext('2d'),im=g.createImageData(W,H),d=im.data;
  for(let t=0;t<N;t++){const o=sectors[sectorOf[t]].owner;if(o<0)continue;let edge=false;for(const dd of[1,-1,W,-W]){const j=t+dd;if(j>=0&&j<N&&sectors[sectorOf[j]].owner!==o){edge=true;break}}
    const c=o===0?[63,193,201]:[232,116,42];d[t*4]=c[0];d[t*4+1]=c[1];d[t*4+2]=c[2];d[t*4+3]=edge?190:50}
  g.putImageData(im,0,0);terrDirty=false}
function frontSector(team,cx,cy){let best=null,bs=-1e9;
  for(const q of sectors){if(q.owner===team)continue;if(!sectors.some(o=>o.owner===team&&hyp(o.cx-q.cx,o.cy-q.cy)<46*T))continue;
    let s=rand()-hyp(q.cx-cx,q.cy-cy)/T*.03+(q.owner===1-team?1:.5);for(const o of teams[team].squads)if(o.order&&o.order.sec===q.id&&o.members.some(m=>m.alive))s-=2;if(s>bs){bs=s;best=q}}return best}
// the closer the enemy is to winning, the harder a side pushes
function desperation(team){const en=teams[1-team].score/WIN_SCORE,me=teams[team].score/WIN_SCORE;return clamp((en-.45)*2,0,1)*(en>me?1:.3)}
function desperationTick(){for(const tm of teams){const lv=desperation(tm.id)>.5?1:0;if(lv>tm.despLvl){radio(0,tm.id===0?'Command: Vanta is close to victory. Every squad — push, NOW!':'Intercept: Vanta command just ordered an all-out assault. Brace!',null,null,'bad');for(const sq of tm.squads)sq.orderT=-999}tm.despLvl=lv}}

// ================= RADIO =================
const logEl=document.getElementById('log');let radioSndT=0;
const radioSeen={};
function radio(team,text,x,y,cls){if(team!==0||cls==='sup'||/^(Motor pool|Jeep driver|Aid station|Medevac|Gun truck):/.test(text))return;
  {const k=text.slice(0,22);if(now-(radioSeen[k]??-99)<30)return;radioSeen[k]=now}const d=document.createElement('div');d.textContent=text;if(cls)d.className=cls;d.born=performance.now();
  if(x!=null)d.onclick=()=>{cam.x=x;cam.y=y;clampCam()};logEl.appendChild(d);while(logEl.children.length>5)logEl.removeChild(logEl.firstChild);
  if(performance.now()-radioSndT>1200){radioSndT=performance.now();sfx('radio')}}
function radioRL(sq,key,cd,text,x,y,cls){if(key==='contact'||key==='kia'||key==='down')return;if(now-(sq.rl[key]??-999)<cd)return;sq.rl[key]=now;radio(sq.team,text,x,y,cls)}

// ================= AUDIO (synthesized) =================
let AC=null,master=null,noiseBuf=null,muted=false,sndTok=10,lastTokT=0;
function initAudio(){if(AC)return;try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return}
  master=AC.createGain();master.gain.value=.5;const comp=AC.createDynamicsCompressor();comp.threshold.value=-20;comp.ratio.value=6;master.connect(comp);comp.connect(AC.destination);
  noiseBuf=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=rand()*2-1;
  const src=AC.createBufferSource();src.buffer=noiseBuf;src.loop=true;const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=320;const g=AC.createGain();g.gain.value=.03;src.connect(lp);lp.connect(g);g.connect(master);src.start();
  const lfo=AC.createOscillator();lfo.frequency.value=.07;const lg=AC.createGain();lg.gain.value=.02;lfo.connect(lg);lg.connect(g.gain);lfo.start();updSnd()}
function nzs(t,dur,g,type,f0,f1,q){const s=AC.createBufferSource();s.buffer=noiseBuf;const fl=AC.createBiquadFilter();fl.type=type;fl.frequency.setValueAtTime(f0,t);if(f1)fl.frequency.exponentialRampToValueAtTime(f1,t+dur);if(q)fl.Q.value=q;
  const e=AC.createGain();e.gain.setValueAtTime(.0001,t);e.gain.linearRampToValueAtTime(g,t+.004);e.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(fl);fl.connect(e);e.connect(master);s.start(t,rand()*1.5);s.stop(t+dur+.05)}
function osc(t,dur,g,type,f0,f1){const o=AC.createOscillator();o.type=type;o.frequency.setValueAtTime(f0,t);if(f1)o.frequency.exponentialRampToValueAtTime(f1,t+dur);const e=AC.createGain();e.gain.setValueAtTime(g,t);e.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(e);e.connect(master);o.start(t);o.stop(t+dur+.02)}
const GUNS={rifle:1,smg:1,shotgun:1,lmg:1,pistol:1};
function sfx(kind,x,y){
  if(!AC||muted||speed===0||AC.state!=='running')return;
  let v=1;if(x!=null){const d=hyp(x-cam.x,y-cam.y)*cam.z;v=1/(1+(d/380)**2)*(.45+.55*Math.min(1,cam.z))}if(v<.015)return;
  // far-off gunfire is thinned out; anything close (and everything when zoomed in) always plays
  if(GUNS[kind]&&v<.45){const r=performance.now(),zi=cam.z>1.2;sndTok=Math.min(zi?40:12,sndTok+(r-lastTokT)*(zi?.08:.025));lastTokT=r;if(sndTok<1)return;sndTok--}
  const t=AC.currentTime,muff=300+9000*v,far=1-v;
  switch(kind){
    case'rifle':nzs(t,.09+far*.35,.5*v,'lowpass',muff*1.2,muff*.3);osc(t,.08,.3*v,'sine',160,45);break;
    case'smg':nzs(t,.045+far*.2,.2*v,'lowpass',muff*1.6,muff*.5);osc(t,.025,.06*v,'square',700,300);break;
    case'pistol':nzs(t,.05+far*.2,.2*v,'lowpass',muff*1.5,muff*.5);osc(t,.04,.12*v,'sine',320,90);break;
    // shotgun: a fat low boom, then the pump racking back and forward
    case'shotgun':nzs(t,.3+far*.5,.85*v,'lowpass',muff*.55,muff*.1);osc(t,.22,.6*v,'sine',85,28);nzs(t,.04,.35*v,'highpass',1800);
      if(v>.12){nzs(t+.42,.045,.32*v,'bandpass',2400,null,4);nzs(t+.47,.03,.18*v,'bandpass',900,null,3);nzs(t+.6,.05,.36*v,'bandpass',1900,null,4);nzs(t+.64,.03,.2*v,'bandpass',1100,null,3)}break;
    case'lmg':nzs(t,.1+far*.35,.5*v,'lowpass',muff,muff*.25);osc(t,.07,.28*v,'sine',140,40);break;
    // sniper: a sharp supersonic crack, a heavy thump, and an echo rolling off the buildings
    case'marks':nzs(t,.035,.9*v,'highpass',2600);nzs(t,.3+far*.6,.8*v,'lowpass',muff*1.2,muff*.2);osc(t,.16,.55*v,'sine',150,35);nzs(t+.22+far*.25,.7,.22*Math.max(v,.25),'lowpass',900,180);nzs(t+.5+far*.3,.6,.1*Math.max(v,.25),'lowpass',600,150);break;
    case'boom':nzs(t,1.5+far,1.1*v,'lowpass',Math.min(1800,muff),60);osc(t,.9,.9*v,'sine',75,24);break;
    case'cannon':nzs(t,1.2+far,1*v,'lowpass',Math.min(2200,muff),70);osc(t,.6,.9*v,'sine',90,30);break;
    case'flash':nzs(t,.25,.9*v,'highpass',800);if(v>.4)osc(t,2.2,.1*v,'sine',3400,3300);break;
    case'rocket':nzs(t,.9,.45*v,'bandpass',600,2400,2);break;
    case'jet':nzs(t,3.2,.55,'lowpass',300,2500);nzs(t+1.2,2,.45,'bandpass',1800,400,1);break;
    case'radio':osc(t,.05,.035,'square',1400);osc(t+.06,.05,.035,'square',1000);break;
    case'smoke':nzs(t,1.6,.16*v,'bandpass',3200,1800,1.5);nzs(t,.08,.25*v,'highpass',1500);break;
    case'bomb':nzs(t,2.8+far,1.5*v,'lowpass',Math.min(1500,muff),35);osc(t,1.6,1.3*v,'sine',58,16);nzs(t+.12,3.4,.55*Math.max(v,.2),'lowpass',320,40);osc(t+.05,.5,.6*v,'triangle',120,30);break;
    case'whizz':{const f0=rr(2400,3800);nzs(t,.16,.32,'bandpass',f0,f0*.35,7);nzs(t,.018,.18,'highpass',4200);break}
    case'thud':osc(t,.12,.4,'sine',140,50);nzs(t,.08,.3,'lowpass',900,200);break;
    case'door':osc(t,.25,.04*v,'sawtooth',220,120);break}}
let eng=null,stepT=0,pStep=0;
function ambientTick(dt){if(!AC||AC.state!=='running')return;
  if(!eng){const mk=(type,f,lp)=>{const o=AC.createOscillator();o.type=type;o.frequency.value=f;const fl=AC.createBiquadFilter();fl.type='lowpass';fl.frequency.value=lp;const g=AC.createGain();g.gain.value=0;o.connect(fl);fl.connect(g);g.connect(master);o.start();return{o,g}};
    const tr=AC.createBufferSource();tr.buffer=noiseBuf;tr.loop=true;const tf=AC.createBiquadFilter();tf.type='bandpass';tf.frequency.value=420;tf.Q.value=1.5;const tg=AC.createGain();tg.gain.value=0;tr.connect(tf);tf.connect(tg);tg.connect(master);tr.start();
    eng={tank:mk('sawtooth',34,180),truck:mk('sawtooth',62,520),track:{g:tg}}}
  const z=clamp((cam.z-.65)/.9,0,1),on=!muted&&speed>0&&z>0,hw=cw/2/cam.z,hh=ch/2/cam.z,vis=e=>Math.abs(e.x-cam.x)<hw+60&&Math.abs(e.y-cam.y)<hh+60,t=AC.currentTime;
  let tk=0,tkm=0,tr=0,trm=0;if(on)for(const v of vehicles){if(!v.alive||!vis(v))continue;const k=1/(1+(hyp(v.x-cam.x,v.y-cam.y)*cam.z/450)**2);if(v.type==='tank'){tk=Math.max(tk,k);if(v.moving)tkm=Math.max(tkm,k)}else if(!v.disabled){tr=Math.max(tr,k*(v.moving?1:.35));if(v.moving)trm=1}}
  eng.tank.g.gain.setTargetAtTime(on?(tk*.12+tkm*.16)*z:0,t,.25);eng.tank.o.frequency.setTargetAtTime(tkm?44:32,t,.4);eng.track.g.gain.setTargetAtTime(on?tkm*.2*z:0,t,.2);
  eng.truck.g.gain.setTargetAtTime(on?tr*.2*z:0,t,.25);eng.truck.o.frequency.setTargetAtTime(trm?78:55,t,.5);
  // footsteps of soldiers moving on screen
  // your own footsteps, always
  if(ctrl&&ctrl.alive&&ctrl.moving&&!muted&&speed>0){pStep-=dt*speed;if(pStep<=0){const fast=now<(ctrl.sprint||0);pStep=fast?.27:.4;nzs(t,.05,fast?.16:.11,'bandpass',rr(240,420),null,2.2)}}
  if(!on||z<.25)return;stepT-=dt*speed;if(stepT>0)return;stepT=.07;const mv=units.filter(u=>u.alive&&u.moving&&!u.inVeh&&!u.down&&vis(u));if(!mv.length)return;
  const u=pick(mv),k=1/(1+(hyp(u.x-cam.x,u.y-cam.y)*cam.z/260)**2),fast=now<(u.sprint||0)||u.boost>0;if(rand()>Math.min(1,mv.length/(fast?3:5)))return;
  nzs(t,.03,(fast?.07:.045)*k*z,'bandpass',rr(260,620),null,2.5)}
function updSnd(){const b=document.getElementById('sndB');b.textContent=!AC||muted?'SOUND OFF':'SOUND ON';b.classList.toggle('on',!!AC&&!muted)}

// ================= PARTICLES / DECALS =================
const BLOODC=['#5a0606','#6e0a0a','#480404','#7a1010'];
function addP(type,x,y,f,o){if(particles.length>3000)return;particles.push({type,x,y,f,z:o.z||0,vx:o.vx||0,vy:o.vy||0,vz:o.vz||0,life:o.life||1,max:o.life||1,size:o.size||2,col:o.col})}
// an exit spatter thrown along the bullet's path: streaks on the ground, and on a wall if there's one right behind
function bloodSplat(f,x,y,ang,amt){withDecal(f,x,y,g=>{for(let k=0;k<6+amt*4;k++){const a=ang+rr(-.45,.45),d=rr(3,10+amt*7),px=x+Math.cos(a)*d,py=y+Math.sin(a)*d;g.globalAlpha=rr(.5,.9);g.fillStyle=pick(BLOODC);g.beginPath();g.ellipse(px,py,rr(1,2.6)*(1+amt*.3),rr(.5,1.1),a,0,7);g.fill()}g.globalAlpha=1});
  for(let d=T*.6;d<1.6*T;d+=T*.4){const wx=x+Math.cos(ang)*d,wy=y+Math.sin(ang)*d;if(blocksSight(f,tileOf(wx,wy))){withDecal(f,wx,wy,g=>{for(let k=0;k<7+amt*3;k++){g.globalAlpha=rr(.45,.85);g.fillStyle=pick(BLOODC);const px=wx-Math.cos(ang)*rr(1,4)+rr(-4,4),py=wy-Math.sin(ang)*rr(1,4)+rr(-4,4);g.beginPath();g.arc(px,py,rr(.8,2.4),0,7);g.fill();g.fillRect(px-.4,py,.8,rr(2,6))}g.globalAlpha=1});break}}}
function bloodSpray(x,y,f,ang,n,force){for(let k=0;k<n;k++){const a=ang+rr(-.5,.5),s=rr(40,150)*force;addP(0,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,z:rr(6,12),vz:rr(10,80),life:2,size:rr(1,2.2)})}}
function headBurst(x,y,f,ang){
  for(let k=0;k<50;k++){const a=ang+rr(-.7,.7),s=rr(60,280);addP(0,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,z:12,vz:rr(20,140),life:2,size:rr(1,2.6)})}
  for(let k=0;k<10;k++){const a=ang+rr(-.6,.6),s=rr(60,200);addP(1,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,z:12,vz:rr(40,140),life:2,size:rr(1,2),col:'#d2c8b6'})}
  for(let k=0;k<7;k++){const a=ang+rr(-.6,.6),s=rr(40,180);addP(1,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,z:12,vz:rr(40,120),life:2,size:rr(1.6,3),col:'#8a3a3a'})}}
function gibBurst(x,y,f,k0){
  for(let k=0;k<60*k0;k++){const a=rr(0,6.28),s=rr(40,260);addP(0,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,z:8,vz:rr(30,200),life:2,size:rr(1,2.8)})}
  for(let k=0;k<12*k0;k++){const a=rr(0,6.28),s=rr(40,200);addP(1,x,y,f,{vx:Math.cos(a)*s,vy:Math.sin(a)*s,z:8,vz:rr(60,220),life:2,size:rr(2,4.5),col:pick(['#5a0d0d','#7a2a2a','#8c4a45','#3b0606'])})}}
let groundDX=null;
function withDecal(f,x,y,fn){const i=tileOf(x,y),b=bld[i];let g,ox=0,oy=0;if(b<0)g=groundDX;else{const B=buildings[b];const lv=Math.max(0,Math.min(f,tileTop[i]));if(!B.xD[lv]){const d=mkC(B.bw*T,B.bh*T);B.cD[lv]=d;B.xD[lv]=d.getContext('2d')}g=B.xD[lv];(B.used||(B.used={}))[lv]=1;ox=B.bx*T;oy=B.by*T}
  g.save();g.translate(-ox,-oy);fn(g);g.restore()}
function splatDot(f,x,y,s){withDecal(f,x,y,g=>{g.globalAlpha=rr(.55,.95);g.fillStyle=pick(BLOODC);g.beginPath();g.arc(x,y,s,0,7);g.fill();if(rand()<.3){g.beginPath();g.ellipse(x+rr(-3,3),y+rr(-3,3),s*rr(1,2.2),s*.6,rr(0,3),0,7);g.fill()}g.globalAlpha=1})}
function splatChunk(f,x,y,s,col){splatDot(f,x,y,s*1.6);withDecal(f,x,y,g=>{g.fillStyle=col||'#6a1a1a';g.beginPath();g.ellipse(x,y,s,s*.7,rr(0,3),0,7);g.fill()})}
function scorch(f,x,y,r){withDecal(f,x,y,g=>{const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(54,44,33,.6)');gr.addColorStop(.6,'rgba(62,51,39,.32)');gr.addColorStop(1,'rgba(62,51,39,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill()})}
function updateParticles(dt){
  for(let k=particles.length-1;k>=0;k--){const p=particles[k];p.life-=dt;
    if(p.type<=1||p.type===4||p.type===5||p.type===8){p.vz-=520*dt;p.z+=p.vz*dt;const nx=p.x+p.vx*dt,ny=p.y+p.vy*dt;if(blocksSight(p.f,tileOf(nx,ny))){p.vx=p.vy=0;if(p.type<=1)p.z=0}else{p.x=nx;p.y=ny}
      if(p.f>0&&!cell[p.f][tileOf(p.x,p.y)])p.f=0;
      if(p.z<=0){if(p.type===8){const mx=p.x,my=p.y,ma=rr(0,3);withDecal(p.f,mx,my,g=>{g.save();g.translate(mx,my);g.rotate(ma);g.fillStyle='#262826';g.fillRect(-.8,-1.5,1.6,3);g.restore()});p.life=0}else if(p.type===0)splatDot(p.f,p.x,p.y,p.size*rr(.8,1.6));else if(p.type===1)splatChunk(p.f,p.x,p.y,p.size,p.col);if(p.type<=1)p.life=0;else{p.z=0;p.vz=0;p.vx*=.5;p.vy*=.5}}}
    else{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.97;p.vy*=.97;if(p.type===2)p.size+=dt*10}
    if(p.life<=0){particles[k]=particles[particles.length-1];particles.pop()}}
  for(let k=tracers.length-1;k>=0;k--)if((tracers[k].life-=dt)<=0)tracers.splice(k,1);
  for(let k=muzzles.length-1;k>=0;k--)if((muzzles[k].life-=dt)<=0)muzzles.splice(k,1);
  for(let k=booms.length-1;k>=0;k--)if((booms[k].t+=dt)>=booms[k].max)booms.splice(k,1)}

// ================= FIGURES =================
// prims: [0,x1,y1,x2,y2,w,col] limb  [1,x,y,r,col] circle  [2,x,y,w,h,r,col] rounded rect — all get a dark outline
const OUT='#0d0e0d';
function P(g,list){g.lineCap='round';g.lineJoin='round';
  for(const p of list){g.fillStyle=g.strokeStyle=OUT;if(p[0]===0){g.lineWidth=p[5]+1.8;g.beginPath();g.moveTo(p[1],p[2]);g.lineTo(p[3],p[4]);g.stroke()}else if(p[0]===1){g.beginPath();g.arc(p[1],p[2],p[3]+.9,0,7);g.fill()}else{g.beginPath();g.roundRect(p[1]-.9,p[2]-.9,p[3]+1.8,p[4]+1.8,p[5]+.9);g.fill()}}
  for(const p of list){if(p[0]===0){g.strokeStyle=p[6];g.lineWidth=p[5];g.beginPath();g.moveTo(p[1],p[2]);g.lineTo(p[3],p[4]);g.stroke();g.strokeStyle='rgba(255,255,255,.08)';g.lineWidth=p[5]*.35;g.beginPath();g.moveTo(p[1],p[2]-p[5]*.2);g.lineTo(p[3],p[4]-p[5]*.2);g.stroke()}
    else if(p[0]===1){g.fillStyle=p[4];g.beginPath();g.arc(p[1],p[2],p[3],0,7);g.fill()}else{g.fillStyle=p[6];g.beginPath();g.roundRect(p[1],p[2],p[3],p[4],p[5]);g.fill()}}}
// wounds: blood soaked into cloth (soft, irregular, no flicker) or a bandage wrapped across the limb
function stain(g,x,y,w,s=1){const a=w.a;s*=1.3;g.fillStyle='rgba(92,10,8,.68)';g.beginPath();g.ellipse(x+Math.cos(a)*.6*s,y+Math.sin(a)*.6*s,1.7*s*w.r,1.1*s*w.r,a,0,7);g.fill();
  g.strokeStyle='rgba(105,10,8,.85)';g.lineWidth=.45;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*2.6*s,y+Math.sin(a)*2.6*s);g.moveTo(x,y);g.lineTo(x+Math.cos(a+.5)*1.7*s,y+Math.sin(a+.5)*1.7*s);g.stroke();
  g.fillStyle='#7a1410';g.beginPath();g.arc(x,y,.75*s,0,7);g.fill();g.fillStyle='#3a0806';g.beginPath();g.arc(x,y,.42*s,0,7);g.fill()}
function wrap(g,x1,y1,x2,y2,t,lw,w){const x=x1+(x2-x1)*t,y=y1+(y2-y1)*t,a=Math.atan2(y2-y1,x2-x1),nx=-Math.sin(a),ny=Math.cos(a),ux=Math.cos(a),uy=Math.sin(a),L=lw*.55+.3;
  g.lineCap='butt';g.strokeStyle='#ded8c9';g.lineWidth=1.1;g.beginPath();for(const k of[-.6,.6]){g.moveTo(x+ux*k-nx*L,y+uy*k-ny*L);g.lineTo(x+ux*k+nx*L,y+uy*k+ny*L)}g.stroke();
  g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=.3;g.beginPath();g.moveTo(x-nx*L,y-ny*L);g.lineTo(x+nx*L,y+ny*L);g.stroke();
  g.fillStyle='rgba(150,25,20,.65)';g.beginPath();g.arc(x+nx*w.oy*.5,y+ny*w.oy*.5,.5,0,7);g.fill();g.lineCap='round'}
function torsoWound(g,w,s=1){if(w.band){g.strokeStyle='rgba(222,216,201,.95)';g.lineWidth=1.05;g.lineCap='butt';g.beginPath();g.moveTo(-4.5,-6.2);g.lineTo(2.5,6.2);g.moveTo(-1.5,-6.4);g.lineTo(4.5,5.2);g.stroke();g.lineCap='round';g.fillStyle='rgba(140,30,25,.5)';g.beginPath();g.arc(w.ox*2,w.oy*2.5,.8,0,7);g.fill()}else stain(g,w.ox*3,w.oy*3.5,w,1.3*s)}
// body lying along +x, head at +x
function figure(g,o){if(LOOK.style==='square')return figure2(g,o);if(isM())return figureM(g,o);
  const c=o.c,p=o.pose,miss=o.miss||{},seg={};
  const limb=(key,sx,sy,a1,a2,L1,L2,w1,w2,col,isLeg)=>{
    const ex=sx+Math.cos(a1)*L1,ey=sy+Math.sin(a1)*L1,hx=ex+Math.cos(a1+a2)*L2,hy=ey+Math.sin(a1+a2)*L2;
    if(miss[key]){const mx=sx+Math.cos(a1)*3.2,my=sy+Math.sin(a1)*3.2;P(g,[[0,sx,sy,mx,my,w1,col]]);g.fillStyle='#6e0b0b';g.beginPath();g.arc(mx,my,w1*.62,0,7);g.fill();g.fillStyle='#e3d9c6';g.beginPath();g.arc(mx,my,.9,0,7);g.fill();return}
    const end=isLeg?[0,hx,hy,hx+Math.cos(a1+a2)*3.2,hy+Math.sin(a1+a2)*3.2,4.4,'#171716']:[1,hx,hy,1.9,'#1d1d1b'];
    P(g,[[0,sx,sy,ex,ey,w1,col],[0,ex,ey,hx,hy,w2,col],end]);seg[key]=[sx,sy,ex,ey,w1]};
  limb('legL',-6,-3.2,Math.PI+p.lL,p.lL2,9,8.5,4.6,4.2,c.cloth,1);limb('legR',-6,3.2,Math.PI+p.lR,p.lR2,9,8.5,4.6,4.2,c.cloth,1);
  if(!o.noArms){limb('armL',5.5,-6.2,p.aL,p.aL2,7,6.5,3.8,3.4,c.cloth,0);limb('armR',5.5,6.2,p.aR,p.aR2,7,6.5,3.8,3.4,c.cloth,0)}
  P(g,[[2,-8,-6.6,16,13.2,4,c.armor]]);g.fillStyle='rgba(0,0,0,.28)';g.fillRect(-7.5,-6,1.6,12);g.fillStyle='rgba(0,0,0,.22)';g.fillRect(0,-4.5,3,3.3);g.fillRect(0,1.2,3,3.3);g.fillRect(-5,-4.5,3,3.3);g.fillRect(-5,1.2,3,3.3);
  g.fillStyle=c.accent;g.globalAlpha=.75;g.fillRect(3.5,-6.6,3,1.6);g.fillRect(3.5,5,3,1.6);g.globalAlpha=1;
  if(o.medic){g.fillStyle='#e8e4da';g.fillRect(3,-7.2,4,2.6);g.fillStyle='#b0201c';g.fillRect(4.6,-7.2,.9,2.6);g.fillRect(3,-6.3,4,.8)}
  if(o.headless){g.fillStyle='#4a0606';g.beginPath();g.arc(9,0,3.4,0,7);g.fill();g.fillStyle='#8a1c1c';g.beginPath();g.arc(9.4,0,1.9,0,7);g.fill();g.fillStyle='#e3d9c6';g.beginPath();g.arc(9.6,.2,.8,0,7);g.fill()}
  else if(o.helmet)P(g,[[1,11.5,0,4.4,c.helm]]);
  else{P(g,[[1,11.5,0,3.9,o.skin]]);g.fillStyle='#211a14';g.beginPath();g.arc(11,0,3.6,Math.PI*.55,Math.PI*1.45);g.fill()}
  for(const w of o.wounds||[]){if(miss[w.part]||(w.part==='head'&&o.headless))continue;
    if(w.part==='torso'){torsoWound(g,w,1.2);continue}if(w.part==='head'){if(!w.band)stain(g,12,1.5,w,1.2);continue}
    const s=seg[w.part];if(!s)continue;if(w.band)wrap(g,s[0],s[1],s[2],s[3],.5,s[4],w);else stain(g,(s[0]+s[2])/2,(s[1]+s[3])/2,w,1.2)}}
function loose(g,x,y,a,type,c){if(isM()){const ti=TEAMC.indexOf(c),q=palFor(ti<0?0:ti),leg=type[0]==='l',L1=leg?8.6:7,L2=leg?8:6.5,bend=rr(-1.5,1.5);g.save();g.translate(x,y);g.rotate(a);
    drawShapes(g,[sL(0,0,L1,0,leg?3.7:3,q.uni),sL(L1,0,L1+L2,bend,leg?3.2:2.6,q.uni),leg?sL(L1+L2,bend,L1+L2+3,bend,3,'#1c1d1a'):sC(L1+L2,bend,1.05,'#2a2a26')],LOOK.style);
    g.fillStyle='#6e0b0b';g.beginPath();g.arc(0,0,leg?1.9:1.6,0,7);g.fill();g.fillStyle='#e3d9c6';g.beginPath();g.arc(0,0,.7,0,7);g.fill();g.restore();return}
  g.save();g.translate(x,y);g.rotate(a);const leg=type[0]==='l';
  P(g,[[0,0,0,leg?9:7,0,leg?4.6:3.8,c.cloth],[0,leg?9:7,0,(leg?9:7)+(leg?8:6),rr(-2,2),leg?4.2:3.4,c.cloth],leg?[0,17,0,20,0,4.4,'#171716']:[1,13,0,1.9,'#1d1d1b']]);
  g.fillStyle='#6e0b0b';g.beginPath();g.arc(0,0,2.6,0,7);g.fill();g.fillStyle='#e3d9c6';g.beginPath();g.arc(0,0,.9,0,7);g.fill();g.restore()}
function corpsePose(){return{aL:-Math.PI/2+rr(-1.2,1),aL2:rr(-1.3,1.3),aR:Math.PI/2+rr(-1,1.2),aR2:rr(-1.3,1.3),lL:-rr(.05,.5),lL2:rr(-.7,.7),lR:rr(.05,.5),lR2:rr(-.7,.7)}}
const CSP=2.5;
function bakeCorpse(u,gore,ang,style){
  const c=TEAMC[u.team],rot=ang+rr(-.5,.5),miss={},parts=[],headless=style==='headless',gib=style==='gib',seed=u.id;
  if(style==='limbs')for(const t of shuffle(['armL','armR','legL','legR']).slice(0,ri(1,2)))miss[t]=1;
  if(gib)for(const t of shuffle(['armL','armR','legL','legR']).slice(0,ri(2,4))){const a=rr(0,6.28),d=rr(14,30);parts.push([Math.cos(a)*d,Math.sin(a)*d,rr(0,6.28),t])}
  else for(const t in miss){const a=rr(0,6.28),d=rr(14,26);parts.push([Math.cos(a)*d,Math.sin(a)*d,rr(0,6.28),t])}
  withDecal(u.f,u.x,u.y,g=>{g.save();g.translate(u.x,u.y);
    const pool=(px,py,r)=>{const gr=g.createRadialGradient(px,py,0,px,py,r);gr.addColorStop(0,'rgba(60,4,4,.92)');gr.addColorStop(.7,'rgba(70,6,6,.55)');gr.addColorStop(1,'rgba(70,6,6,0)');g.fillStyle=gr;g.beginPath();g.arc(px,py,r,0,7);g.fill()};
    if(gib){pool(0,0,30);for(let k=0;k<16;k++){g.fillStyle=pick(['#5a0d0d','#7a2a2a','#3b0606','#8c4a45']);g.beginPath();g.arc(rr(-22,22),rr(-22,22),rr(1.2,3),0,7);g.fill()}}
    else{g.save();g.rotate(rot);pool(4,0,gore>=2?20:14);for(const w of u.wounds)if(!w.band)pool(w.part==='head'?11:w.part[0]==='l'?-10:w.part[0]==='a'?6:0,w.part.endsWith('L')?-6:w.part.endsWith('R')?6:0,rr(6,10));
      if(headless||gore>=2)for(let k=0;k<(headless?60:22);k++){const d=rr(10,headless?52:32),a=rr(-.45,.45);g.fillStyle=headless&&rand()<.12?'#cfc6b4':pick(BLOODC);g.globalAlpha=rr(.5,.95);g.beginPath();g.arc(Math.cos(a)*d,Math.sin(a)*d,rr(.6,headless?2.6:1.8),0,7);g.fill()}
      g.globalAlpha=1;g.restore()}
    for(const q of parts)pool(q[0],q[1],7);g.restore()});
  // bodies go into the ground layer (cheaper than one image per body)
  withDecal(u.f,u.x,u.y,g=>{g.save();g.translate(u.x,u.y);
  g.save();g.rotate(rot);
  figure(g,gib?{c,skin:u.skin,helmet:false,headless:rand()<.6,miss:{armL:1,armR:1,legL:1,legR:1},pose:corpsePose(),wounds:u.wounds,medic:u.role==='medic',role:u.role,seed}
    :{c,skin:u.skin,helmet:!headless,headless,miss,pose:corpsePose(),wounds:u.wounds,medic:u.role==='medic',role:u.role,seed});
  g.restore();
  for(const q of parts)loose(g,q[0],q[1],q[2],q[3],c);
  g.save();g.translate(rr(-14,14),rr(-14,14));g.rotate(rr(0,6.28));gunPrims(g,u.wep.key);g.restore();
  g.restore()});
  return null}
function pistolPrims(g){g.strokeStyle='rgba(0,0,0,.75)';g.lineWidth=.35;g.fillStyle='#2c2f2e';g.beginPath();g.roundRect(-1,-.85,7.4,1.7,.45);g.fill();g.stroke();
  g.fillStyle='#3d3833';g.beginPath();g.roundRect(-1.3,-.75,2.8,1.5,.45);g.fill();g.stroke();g.fillStyle='rgba(255,255,255,.2)';g.fillRect(1.8,-.4,3.8,.3);g.fillStyle='#151716';g.fillRect(5.7,-.3,.7,.6)}
function gunPrims(g,k){if(k==='pistol')return pistolPrims(g);if(LOOK.gun==='square')return gun2(g,k);if(LOOK.gun==='hybrid')return gunH(g,k);if(LOOK.gun!=='classic')return gunM(g,k,LOOK.gun);
  if(k==='smg')P(g,[[2,-1,-1.2,4,2.4,1,'#5d625f'],[2,2,-1.4,6,2.8,.8,'#4e5351'],[0,8,0,10,0,1.3,'#6f7470']]);
  else if(k==='shotgun')P(g,[[2,-3,-1.3,5,2.6,1,'#3a2a1c'],[2,2,-1.4,6,2.8,.8,'#4e5351'],[2,8,-1.2,3,2.4,.6,'#3a2a1c'],[0,8,0,13,0,2,'#6f7470']]);
  else if(k==='lmg')P(g,[[2,10.3,-4.4,1.3,2.8,.4,'#4e5351'],[2,-3,-1.5,5,3,1,'#5d625f'],[2,2,-1.8,9,3.6,.8,'#4e5351'],[2,4,1.5,4,4,.6,'#3b3d30'],[0,11,0,16,0,1.8,'#6f7470'],[0,14,0,15.5,2.5,.7,'#6f7470'],[0,14,0,15.5,-2.5,.7,'#6f7470']]);
  else if(k==='marks')P(g,[[2,-4,-1.2,6,2.4,1,'#2f2a22'],[2,2,-1.3,8,2.6,.8,'#4e5351'],[2,3.5,-2.7,5,1.8,.8,'#252827'],[0,10,0,19,0,1.1,'#6f7470']]);
  else P(g,[[2,-3,-1.3,5,2.6,1,'#5d625f'],[2,2,-1.5,8,3,.8,'#4e5351'],[0,10,0,13,0,1.4,'#6f7470']])}
function packDecor(u,c){
  if(u.role==='leader'){ctx.strokeStyle='#151515';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(-9,-3.5);ctx.lineTo(-17,-8);ctx.stroke();ctx.fillStyle='#151515';ctx.beginPath();ctx.arc(-17,-8,.9,0,7);ctx.fill()}
  if(u.role==='medic'){ctx.fillStyle='#e8e4da';ctx.fillRect(-9.5,-2.5,4,5);ctx.fillStyle='#b0201c';ctx.fillRect(-8,-2.5,1,5);ctx.fillRect(-9.5,-.5,4,1)}
  if(u.role==='at'&&u.rockets>0)P(ctx,[[0,-9,-3.8,8,-3.8,3.6,'#3b4130']])}
function vestDecor(u,c){
  if(u.role==='lmg'){ctx.strokeStyle='#b0903a';ctx.lineWidth=1.3;ctx.setLineDash([1,1]);ctx.beginPath();ctx.moveTo(-4,-6);ctx.lineTo(3,5.5);ctx.stroke();ctx.setLineDash([])}
  if(u.role==='shotgun'){ctx.fillStyle='#8a2e1e';for(let k=0;k<5;k++)ctx.fillRect(-4+k*1.6,-5.4,1,2.2)}
  if(u.role==='medic'){ctx.fillStyle='#e8e4da';ctx.fillRect(-2,-8.6,3.4,2.4);ctx.fillStyle='#b0201c';ctx.fillRect(-.7,-8.6,.8,2.4);ctx.fillRect(-2,-7.8,3.4,.8)}}
function helmet(u,c,x,y){
  P(ctx,[[1,x,y,4.4,u.role==='medic'?'#5a5f58':c.helm]]);ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(x,y,3.3,0,7);ctx.stroke();
  if(u.role==='medic'){ctx.fillStyle='#e8e4da';ctx.beginPath();ctx.arc(x,y,2.6,0,7);ctx.fill();ctx.fillStyle='#b0201c';ctx.fillRect(x-.5,y-1.8,1,3.6);ctx.fillRect(x-1.8,y-.5,3.6,1)}
  else{ctx.fillStyle=c.accent;ctx.fillRect(x-3.3,y-.6,4,1.2)}
  if(u.role==='leader'){ctx.strokeStyle=c.accent;ctx.lineWidth=.9;ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.stroke()}
  if(u.role==='shotgun'){ctx.fillStyle='#111';ctx.fillRect(x+2.2,y-2.8,1.6,5.6)}
  ctx.fillStyle='rgba(255,255,255,.13)';ctx.beginPath();ctx.arc(x+.9,y-1.3,1.5,0,7);ctx.fill();
  const hw=hasW(u,'head');if(hw){if(hw.band){ctx.strokeStyle='#d6cfbd';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(x,y,4.9,1.9,4.4);ctx.stroke()}else stain(ctx,x-2,y+2.6,hw,.8)}}
function limbW(u,part,a,b,lw){const w=hasW(u,part);if(!w)return;if(w.band)wrap(ctx,a[0],a[1],b[0],b[1],.5,lw,w);else stain(ctx,(a[0]+b[0])/2,(a[1]+b[1])/2,w,.8)}
function drawSeated(u,c){
  ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(0,0,17,9,0,0,7);ctx.fill();
  const dragged=!!u.draggedBy,armed=u.down===1&&!dragged,lg=u.legs||{lL:-.25,lL2:.1,lR:.25,lR2:-.1};
  ctx.save();ctx.rotate(Math.PI);ctx.translate(-2,0);
  figure(ctx,{c,skin:u.skin,helmet:true,wounds:u.wounds,medic:u.role==='medic',role:u.role,noArms:true,pose:{lL:-lg.lL,lL2:lg.lL2,lR:-lg.lR,lR2:lg.lR2}});
  ctx.restore();
  // unit frame: legs toward +x, shoulders at (-3.5,±6.2), chest around (1,0)
  const RS=[-3.5,6.2],LS=[-3.5,-6.2];let RH,LH,ga=0;
  const j1=lg.a1??0,j2=lg.a2??0,j3=lg.a3??0,j4=lg.a4??0;
  if(armed){ga=clamp(angDiff(u.gunAng??u.aim,u.aim),-2.3,2.3);RH=[RS[0]+Math.cos(ga)*11,RS[1]+Math.sin(ga)*11];LH=[1.2+j1,-1.2+j2*.6]}
  else if(dragged){RH=[-11+j1,7+j2];LH=[-11+j3,-7+j4]}
  else{RH=[1.6+j1,1.4+j2*.7];LH=[.6+j3,-1.6+j4*.6]}
  const RE=ik(RS,RH,6.2,1),LE=ik(LS,LH,6.2,-1);
  armSeg(u,RS,RE,RH,'armR');armSeg(u,LS,LE,LH,'armL');
  if(armed){ctx.save();ctx.translate(RH[0],RH[1]);ctx.rotate(ga);const gp=WGRIP[u.wep.key]||WGRIP.rifle;ctx.translate(-gp[0],-gp[1]);gunPrims(ctx,u.wep.key);ctx.restore()}
  glove(RH);glove(LH)}
function armSeg(u,S,E,Hd,part){if(isM()){const pl=palFor(u.team);drawShapes(ctx,[sL(S[0],S[1],E[0],E[1],3,pl.uni),sL(E[0],E[1],Hd[0],Hd[1],2.6,pl.uni)],LOOK.style)}else if(LOOK.style==='square'){const c=TEAMC2[u.team];quadLimb(ctx,S[0],S[1],E[0],E[1],3.4,3,c.uni);quadLimb(ctx,E[0],E[1],Hd[0],Hd[1],3,2.6,c.uni)}
  else{const c=TEAMC[u.team];P(ctx,[[0,...S,...E,3.6,c.cloth],[0,...E,...Hd,3.2,c.cloth]])}limbW(u,part,S,E,3.4)}
function glove(h){if(isM()){drawShapes(ctx,[sC(h[0],h[1],1.1,'#2a2a26')],LOOK.style);return}if(LOOK.style==='square'){ctx.fillStyle='#262622';ctx.beginPath();ctx.arc(h[0],h[1],1.05,0,7);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.6)';ctx.lineWidth=.4;ctx.stroke()}else P(ctx,[[1,h[0],h[1],1.15,'#1b1b19']])}
// two-bone arm: elbow from shoulder, hand and upper-arm length; side +1 bends to the soldier's right, -1 to the left
function ik(s,h,L,side){const dx=h[0]-s[0],dy=h[1]-s[1],d0=hyp(dx,dy)||.01,d=Math.min(d0,2*L-.01),a=Math.sqrt(Math.max(0,L*L-(d/2)**2));return[s[0]+dx/2-dy/d0*a*side,s[1]+dy/2+dx/d0*a*side]}
const WGRIP={pistol:[.2,0],rifle:[3.2,1.6],smg:[2.6,1.6],shotgun:[2.8,1.8],lmg:[3.2,2.4],marks:[3,1.8]};
const WSUP={rifle:[10,.9],smg:[6.2,.9],shotgun:[9.2,.9],lmg:[10.9,-3.4],marks:[10.5,.9]};
function tf(p,gx,gy,rot,sc){const c=Math.cos(rot),s=Math.sin(rot),x=p[0]*sc,y=p[1]*sc;return[gx+x*c-y*s,gy+x*s+y*c]}
// where the gun sits and where both hands go, for every standing state (shared by both art styles)
// top-down guns don't show a magazine; it only appears while reloading: on the gun, in the hand, then flying away
function drawNade(g,x,y,kind,a,sc){g.save();g.translate(x,y);g.rotate(a);g.scale(sc,sc);g.strokeStyle='rgba(0,0,0,.7)';g.lineWidth=.3;
  if(kind==='smoke'){g.fillStyle='#5d6650';g.beginPath();g.roundRect(-1.2,-2.1,2.4,4.2,.7);g.fill();g.stroke();g.fillStyle='#c9c4b4';g.fillRect(-1.2,-.4,2.4,.8);g.fillStyle='#2b2e2c';g.fillRect(-.5,-2.7,1,.7)}
  else if(kind==='flash'){g.fillStyle='#6f7670';g.beginPath();g.roundRect(-1.1,-2,2.2,4,.6);g.fill();g.stroke();g.fillStyle='#2b2e2c';g.fillRect(-1.1,-.6,2.2,.45);g.fillRect(-1.1,.6,2.2,.45);g.fillStyle='#c9b04a';g.fillRect(-.5,-2.6,1,.7)}
  else{g.fillStyle='#4a5634';g.beginPath();g.arc(0,.3,1.6,0,7);g.fill();g.stroke();g.strokeStyle='rgba(0,0,0,.35)';g.beginPath();g.moveTo(-1.6,.3);g.lineTo(1.6,.3);g.moveTo(0,-1.3);g.lineTo(0,1.9);g.stroke();
    g.fillStyle='#5a5d55';g.fillRect(-.6,-1.9,1.2,.8);g.fillStyle='#8a8d84';g.fillRect(.45,-1.8,.4,2.4)}
  g.restore()}
function drawMagFx(A,k){if(A.wr){ctx.save();ctx.translate(A.wr[0],A.wr[1]);ctx.rotate(-.6+Math.sin(now*7)*.5);ctx.fillStyle='#8a8d84';ctx.fillRect(0,-.45,4.6,.9);ctx.strokeStyle='#8a8d84';ctx.lineWidth=.9;ctx.beginPath();ctx.arc(5.3,0,1.15,.75,5.55);ctx.stroke();ctx.restore()}if(A.pis){ctx.save();ctx.translate(A.pis[0],A.pis[1]);ctx.rotate(A.pis[2]);ctx.translate(-WGRIP.pistol[0],-WGRIP.pistol[1]);pistolPrims(ctx);ctx.restore()}if(A.nade)drawNade(ctx,A.nade[0],A.nade[1],A.nadeKind,A.rot,.85);if(k==='lmg'||k==='shotgun')return;const mg=(x,y,a,al)=>{ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.globalAlpha=al;ctx.fillStyle='#2a2d2b';ctx.strokeStyle='rgba(0,0,0,.7)';ctx.lineWidth=.35;ctx.beginPath();ctx.roundRect(-.85,-1.6,1.7,3.4,.5);ctx.fill();ctx.stroke();ctx.fillStyle='rgba(255,255,255,.15)';ctx.fillRect(-.6,-1.4,.4,2.8);ctx.restore()};
  if(A.magOn)mg(A.magOn[0],A.magOn[1],A.rot,1);if(A.mag)mg(A.mag[0],A.mag[1],A.rot+.4,1);if(A.fly)mg(A.fly.x,A.fly.y,A.rot+A.fly.t*5,1-A.fly.t*.6);ctx.globalAlpha=1}
function bodyFx(u){if(u.blind>0){const k=Math.min(1,u.blind/2);ctx.translate(Math.sin(now*1.4+u.id)*1.4*k,Math.cos(now*1.1+u.id)*k);ctx.rotate(Math.sin(now*1.2+u.id)*.16*k)}const ht=now-(u.lastHit??-99);if(ht>=0&&ht<.3)ctx.translate(-2.2*(1-ht/.3),0)}
function rotP(p,a){const c=Math.cos(a),s=Math.sin(a);return[p[0]*c-p[1]*s,p[0]*s+p[1]*c]}
// standing arm/gun pose shared by every style: fixed elbows, and the whole arms+gun group tilts for low ready
function armPose(u){
  const k=u.wep.key,sc=POSE.gunScale,ready=u.target||(u.suppPt&&now-u.suppPt.t<3)||u.atAim>0;
  let RS=POSE.rShoulder,LS=POSE.lShoulder,RE,RH,LE,LH,held=true,rot=0,gx0=POSE.gunX,gy0=POSE.gunY,mag=null,magOn=null,fly=null,nade=null,cover=false,pis=null;const throwing=u.throwT!=null&&now-u.throwT<.9;
  if(u.panicT>0&&u.panicKind==='cower'){held=false;cover=true;RE=[2.6,7.6];RH=[1.6,2.4];LE=[2.6,-7.6];LH=[1.6,-2.4]}
  else if(u.blind>0){held=false;const t=now*2.2+u.id;RE=[5,7];RH=[5.2+Math.sin(t)*.6,1.6+Math.cos(t*1.3)*.5];LE=[5,-7];LH=[5.2+Math.sin(t+2)*.6,-1.6+Math.cos(t*1.1)*.5]}
  else if(u.healT>0||u.dragging||(u.building&&now-u.buildT<1)){held=false;const T0=POSE.treatHand,t=now*2.4+u.id,wk=u.dragging?0:1;RH=[T0[0]+Math.cos(t)*1.1*wk,T0[1]+Math.sin(t)*.9*wk];LH=[T0[0]+Math.cos(t+Math.PI)*1.1*wk,-T0[1]+Math.sin(t+Math.PI)*.9*wk];RE=ik(RS,RH,POSE.armLen,1);LE=ik(LS,LH,POSE.armLen,-1);
    if(u.dragging&&u.wep===WEP.pistol){const a=clamp(angDiff(u.gunAng??u.aim,u.aim),-1.5,1.5);RH=[Math.cos(a)*9+1,Math.sin(a)*9+4];RE=ik(RS,RH,POSE.armLen,1);pis=[RH[0],RH[1],a]}}
  else{
    RE=POSE.rElbow;RH=POSE.rHand;LE=POSE.lElbow;LH=[POSE.lHand[0]*(u.wep.hand||12.5)/12.5,POSE.lHand[1]];
    if(k==='lmg'){LH=tf(WSUP.lmg,POSE.gunX,POSE.gunY,0,sc);LE=[7,-6.6];RE=[1.6,9.8];RH=[5.3,3.6]}
    if(throwing){const p=(now-u.throwT)/.9,grip=RH,KT=[[0,grip,RE],[.22,[2.4,-2.6],[3,4.6]],[.45,[-3.4,9],[-1.4,11.2]],[.62,[10.5,5.5],[5,9]],[.8,[8,2.6],[3.6,7.6]],[1,grip,RE]];
      let i=0;while(i<KT.length-2&&p>KT[i+1][0])i++;const a=KT[i],b=KT[i+1],t=clamp((p-a[0])/(b[0]-a[0]),0,1),e=t*t*(3-2*t),mx=(m,n)=>[m[0]+(n[0]-m[0])*e,m[1]+(n[1]-m[1])*e];
      RH=mx(a[1],b[1]);RE=mx(a[2],b[2]);if(p>=.2&&p<.62)nade=RH}
    if(u.panicT>0)rot=.6;else if(u.reload>0)rot=.35;else if(!ready&&!throwing)rot=POSE.lowReady;
    if(!ready&&!throwing&&!(u.reload>0)&&!(u.panicT>0)){const ox=POSE.idleX,oy=POSE.idleY;RH=[RH[0]+ox,RH[1]+oy];LH=[LH[0]+ox,LH[1]+oy];RE=[RE[0]+ox*.6,RE[1]+oy];LE=[LE[0]+ox*.6,LE[1]+oy];gx0+=ox;gy0+=oy}
    if(u.reload>0){const p=clamp(1-u.reload/(u.reloadMax||2.4),0,1),well=tf([6.2,2.8],POSE.gunX,POSE.gunY,0,sc);
      // keyframes [progress, hand, elbow]: hand to mag, rip it out and fling it right, grab a fresh one at the hip, seat it, slap, back on the grip
      const K=[[0,RH,RE],[.1,well,[3.6,7.9]],[.22,[5,12.5],[2.4,10.6]],[.3,[5,12.5],[2.4,10.6]],[.44,[-1.4,7.8],[-2.4,10.4]],[.62,well,[3.6,7.9]],[.72,[7,4.6],[3.8,8.4]],[.84,RH,RE],[1,RH,RE]];
      let i=0;while(i<K.length-2&&p>K[i+1][0])i++;const a=K[i],b=K[i+1],t=clamp((p-a[0])/(b[0]-a[0]),0,1),e=t*t*(3-2*t),mix=(m,n)=>[m[0]+(n[0]-m[0])*e,m[1]+(n[1]-m[1])*e];
      RH=mix(a[1],b[1]);RE=mix(a[2],b[2]);if(p<.1||(p>.62&&p<.74))magOn=well;if((p>=.1&&p<.22)||(p>=.44&&p<=.62))mag=RH;if(p>=.22&&p<.42){const ft=(p-.22)/.2;fly={x:5+ft*5,y:12.5+ft*8,t:ft}}}}
  if(rot){RS=rotP(RS,rot);LS=rotP(LS,rot);RE=rotP(RE,rot);RH=rotP(RH,rot);LE=rotP(LE,rot);LH=rotP(LH,rot);if(mag)mag=rotP(mag,rot);if(nade)nade=rotP(nade,rot);if(magOn)magOn=rotP(magOn,rot);if(fly){const f2=rotP([fly.x,fly.y],rot);fly={x:f2[0],y:f2[1],t:fly.t}}}
  const gp=rotP([gx0,gy0],rot);return{RS,LS,RE,RH,LE,LH,held,gx:gp[0],gy:gp[1],rot,mag,magOn,fly,nade,nadeKind:u.throwKind,cover,pis,wr:u.building&&now-u.buildT<1&&!u.dragging&&!(u.healT>0)?RH:null}}
// weapon-hold pose in the soldier's local frame (+x = facing). lab.html edits these live.
const POSE={gunX:1.5,gunY:.6,gunScale:1.2,rShoulder:[0,5.6],rElbow:[2.4,8.2],rHand:[5.6,2.3],lShoulder:[0,-5.6],lElbow:[5.6,-3.6],lHand:[10.5,-.3],lowReady:.22,idleX:-2.4,idleY:.2,armLen:6.4,treatHand:[9.5,2.4]};
// far out, people are just dots in their team colour: a ring for the selected one, a dim dot for the downed
const ZOOM_DOTS=.55;
function drawDots(inV){const r=Math.max(5,4.6/cam.z);
  for(const u of units){if(!u.alive||u.inVeh||!inV(u.x,u.y)||!drawable(u))continue;const c=TEAMC[u.team];
    ctx.globalAlpha=u.down?.45:1;ctx.fillStyle='rgba(16,15,13,.6)';ctx.beginPath();ctx.arc(u.x+r*.25,u.y+r*.3,r,0,7);ctx.fill();
    ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(u.x,u.y,r,0,7);ctx.fill();ctx.strokeStyle='rgba(22,20,17,.85)';ctx.lineWidth=r*.3;ctx.stroke();
    if(u===selUnit||u===ctrl){ctx.strokeStyle='#e8e2d0';ctx.lineWidth=r*.35;ctx.beginPath();ctx.arc(u.x,u.y,r*1.8,0,7);ctx.stroke()}}
  ctx.globalAlpha=1}
function drawSoldier(u){
  const z=cam.z,s=Math.max(1,.75/z),c=TEAMC[u.team];
  if(z<1.05&&selUnit!==u){ctx.save();ctx.translate(u.x,u.y);ctx.scale(s,s);
    if(selSquad===u.sq){ctx.strokeStyle=`rgba(${c.rgb},.75)`;ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,11,0,7);ctx.stroke()}
    ctx.rotate(u.aim);ctx.fillStyle='#0d0e0d';
    if(u.down){ctx.beginPath();ctx.ellipse(-3,0,11,5.5,0,0,7);ctx.fill();ctx.fillStyle=c.armor;ctx.beginPath();ctx.ellipse(-3,0,9.5,4.3,0,0,7);ctx.fill();ctx.fillStyle=c.helm;ctx.beginPath();ctx.arc(-10,0,3.2,0,7);ctx.fill();ctx.restore();return}
    if(!(u.healT>0||u.blind>0||u.dragging||u.panicT>0&&u.panicKind==='cower')){const L=u.wep.key==='marks'?18:14;ctx.fillRect(1,.2,L,2.8);ctx.fillStyle='#6f7470';ctx.fillRect(1.6,.8,L-1.2,1.6);ctx.fillStyle='#0d0e0d'}
    ctx.beginPath();ctx.ellipse(-.5,0,5.6,7.8,0,0,7);ctx.fill();ctx.fillStyle=c.armor;ctx.beginPath();ctx.ellipse(-.5,0,4.6,6.8,0,0,7);ctx.fill();
    ctx.fillStyle=c.helm;ctx.beginPath();ctx.arc(.5,0,3.6,0,7);ctx.fill();ctx.fillStyle=u.role==='medic'?'#b0201c':c.accent;ctx.fillRect(-2.5,-.6,4,1.2);
    if(openW(u).length){ctx.fillStyle='rgba(120,10,8,.8)';ctx.fillRect(-3,2,2.5,2.5)}ctx.restore();return}
  if(LOOK.style==='square')return drawSoldier2(u);if(isM())return drawSoldierM(u);ctx.save();ctx.translate(u.x,u.y);ctx.scale(s,s);
  if(selUnit===u||(selSquad===u.sq)){ctx.strokeStyle=selUnit===u?'rgba(255,255,255,.9)':`rgba(${c.rgb},.75)`;ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,13,0,7);ctx.stroke()}
  if(u.panicT>0){ctx.strokeStyle='rgba(217,72,59,.85)';ctx.lineWidth=1.2;ctx.setLineDash([2,2]);ctx.beginPath();ctx.arc(0,0,15,0,7);ctx.stroke();ctx.setLineDash([])}
  ctx.rotate(u.aim);
  if(u.down||(u.recoverT>0&&u.recoverT>u.recoverMax-5)){drawSeated(u,c);ctx.restore();return}
  bodyFx(u);
  const cower=u.panicT>0&&u.panicKind==='cower',kneel=u.healT>0||(u.dragging&&!u.moving),blind=u.blind>0,flee=u.panicT>0&&u.panicKind==='flee',drag=u.dragging;
  if(cower)ctx.translate(Math.sin(now*14+u.id)*.3,Math.cos(now*11+u.id)*.25);
  ctx.fillStyle='rgba(0,0,0,.32)';ctx.beginPath();ctx.ellipse(2,2.5,8,8,0,0,7);ctx.fill();
  const lw=hasW(u,'legL'),rw=hasW(u,'legR');
  if(u.moving&&!kneel&&!cower){const ph=Math.sin(now*8+u.id),stL=ph*4*(lw?.45:1),stR=-ph*4*(rw?.45:1),aL=[-1+stL,-3.4],aR=[-1+stR,3.4];
    P(ctx,[[0,-1,-3.2,...aL,3.6,c.cloth],[0,-1,3.2,...aR,3.6,c.cloth],[1,aL[0]+1.2,aL[1],1.9,'#161615'],[1,aR[0]+1.2,aR[1],1.9,'#161615']]);limbW(u,'legL',[-1,-3.2],aL,3.6);limbW(u,'legR',[-1,3.2],aR,3.6)}
  if(kneel||cower)P(ctx,[[0,-3,3,4,4,3.8,c.cloth],[1,4.6,4,1.9,'#161615']]);
  const held=!(cower||kneel||blind||drag);
  P(ctx,[[2,-10,-4.6,5,9.2,2,c.pack]]);packDecor(u,c);if(!held)P(ctx,[[0,-9,-5,4,5,2.2,'#1a1b1a']]);
  P(ctx,[[2,-5.6,-6.9,10.2,13.8,4,c.armor]]);ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(2,-4.4,2.4,3);ctx.fillRect(2,1.4,2.4,3);vestDecor(u,c);
  for(const w of u.wounds)if(w.part==='torso')torsoWound(ctx,w,.8);
  P(ctx,[[1,-.4,-6.6,2.4,c.armor],[1,-.4,6.6,2.4,c.armor]]);ctx.fillStyle=c.accent;ctx.fillRect(-1.6,-7.4,2.4,1.4);ctx.fillRect(-1.6,6,2.4,1.4);
  const A=armPose(u);
  P(ctx,[[0,...A.RS,...A.RE,3.6,c.cloth],[0,...A.RE,...A.RH,2.8,c.cloth],[0,...A.LS,...A.LE,3.6,c.cloth],[0,...A.LE,...A.LH,2.8,c.cloth]]);
  limbW(u,'armR',A.RS,A.RE,3.6);limbW(u,'armL',A.LS,A.LE,3.6);
  if(A.held){ctx.save();ctx.translate(A.gx,A.gy);ctx.rotate(A.rot);ctx.scale(POSE.gunScale,POSE.gunScale);gunPrims(ctx,u.wep.key);ctx.restore()}
  drawMagFx(A,u.wep.key);
  P(ctx,[[1,...A.RH,1.15,'#1b1b19'],[1,...A.LH,1.15,'#1b1b19']]);
  helmet(u,c,.5,0);
  if(A.cover)P(ctx,[[0,...A.RS,...A.RE,3.6,c.cloth],[0,...A.RE,...A.RH,2.8,c.cloth],[0,...A.LS,...A.LE,3.6,c.cloth],[0,...A.LE,...A.LH,2.8,c.cloth],[1,...A.RH,1.15,'#1b1b19'],[1,...A.LH,1.15,'#1b1b19']]);
  ctx.restore();
  if(blind){ctx.fillStyle='rgba(255,255,255,.8)';ctx.beginPath();ctx.arc(u.x,u.y-14*s,2.5*s,0,7);ctx.fill()}}


// ================= TEST ART STYLE ("new") =================
// flat matte shapes, hard angular edges, thin dark linework, class told apart by silhouette
const TEAMC2=[{uni:'#5a6670',vest:'#414c55',vestD:'#333d45',helm:'#4c5862',pack:'#3e4440',accent:'#4ccad3',veh:'#55625e',vehD:'#3f4a47',vehL:'#71807b'},
  {uni:'#71644f',vest:'#574c3c',vestD:'#463d30',helm:'#625744',pack:'#4a4536',accent:'#f07d30',veh:'#6a604c',vehD:'#4f4739',vehL:'#867a62'}];
const OL2='rgba(0,0,0,.55)';
function poly(g,pts,fill,stroke,lw){g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=lw||.6;g.stroke()}}
function quadLimb(g,x1,y1,x2,y2,w1,w2,col){const a=Math.atan2(y2-y1,x2-x1),nx=-Math.sin(a),ny=Math.cos(a);poly(g,[x1+nx*w1/2,y1+ny*w1/2,x2+nx*w2/2,y2+ny*w2/2,x2-nx*w2/2,y2-ny*w2/2,x1-nx*w1/2,y1-ny*w1/2],col,OL2,.5)}
function gun2(g,k){const M='#6d7370',D='#3b3f3d',L='#a3a9a5',WD='#6e4b2c',ol='rgba(0,0,0,.6)';
  const r=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);g.strokeStyle=ol;g.lineWidth=.35;g.strokeRect(x,y,w,h)},hl=(x1,x2,y)=>{g.strokeStyle=L;g.lineWidth=.4;g.beginPath();g.moveTo(x1,y);g.lineTo(x2,y);g.stroke()};
  if(k==='lmg'){poly(g,[-4.5,-1.5,1,-1.3,1,1.3,-4.5,1.8],D,ol,.35);r(1,-1.7,8.5,3.4,M);r(3,-5.3,4,3.5,'#4f5438');r(9.5,-.8,9,1.6,D);g.fillStyle='#202220';for(let x=10.4;x<15.5;x+=1.4)g.fillRect(x,-.4,.6,.8);
    r(18.5,-1.1,1.4,2.2,M);r(10.3,-4.3,1.3,2.7,D);poly(g,[2.6,1.7,4,1.7,3.6,3.6,2.4,3.6],D,ol,.35);g.strokeStyle='#b0903a';g.lineWidth=.8;g.setLineDash([.6,.5]);g.beginPath();g.moveTo(5,-1.7);g.lineTo(5,-1.9);g.stroke();g.setLineDash([]);hl(1.2,9.2,-1.6);return}
  if(k==='marks'){poly(g,[-5.5,-1.1,1,-.9,1,.9,-5.5,1.6],WD,ol,.35);r(1,-1,7.5,2,M);r(2,-.95,6,1.9,'#222524');g.fillStyle='#78aab8';g.fillRect(7.5,-.6,.5,1.2);g.fillRect(2,-.6,.4,1.2);r(8.5,-.35,11,.7,D);poly(g,[2.4,1,3.6,1,3.2,2.9,2.2,2.9],D,ol,.35);return}
  if(k==='shotgun'){poly(g,[-5,-1.2,1,-1,1,1,-5,1.7],WD,ol,.35);r(1,-1.1,4.5,2.2,M);r(5.5,-.85,9.5,.8,D);r(5.5,.1,8,.7,'#4a4e4c');r(7.5,-1.25,4,2.5,WD);g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=.3;g.beginPath();for(let x=8.1;x<11.5;x+=.8){g.moveTo(x,-1.2);g.lineTo(x,1.2)}g.stroke();poly(g,[2.2,1.1,3.4,1.1,3,2.9,2,2.9],D,ol,.35);hl(1.2,5.3,-1);return}
  if(k==='smg'){g.strokeStyle=D;g.lineWidth=.7;g.beginPath();g.moveTo(-3,-.9);g.lineTo(1,-.9);g.moveTo(-3,.9);g.lineTo(1,.9);g.moveTo(-3,-.9);g.lineTo(-3,.9);g.stroke();r(1,-1,6,2,M);poly(g,[2,1,3.2,1,2.8,2.7,1.8,2.7],D,ol,.35);r(7,-.45,3,.9,D);hl(1.2,6.8,-.9);return}
  poly(g,[-4.5,-1.1,1,-.95,1,.95,-4.5,1.6],D,ol,.35);r(1,-1.05,7,2.1,M);poly(g,[2.3,1,3.5,1,3.1,2.9,2.1,2.9],D,ol,.35);r(8,-1,4.5,2,D);
  g.strokeStyle='rgba(0,0,0,.45)';g.lineWidth=.3;g.beginPath();for(let x=8.8;x<12.3;x+=.9){g.moveTo(x,-.6);g.lineTo(x,.6)}g.stroke();r(12.5,-.4,3.6,.8,M);r(15.7,-.65,.8,1.3,D);hl(1.3,7.8,-.95)}
function pack2(u,c){const r=u.role;
  if(r==='medic'){poly(ctx,[-12,-5.6,-4.6,-5.6,-4.6,5.6,-12,5.6],'#d6d0c2',OL2,.5);ctx.fillStyle='#b3221d';ctx.fillRect(-9.2,-2.7,1.8,5.4);ctx.fillRect(-11,-.9,5.4,1.8);return}
  if(r==='marks'){poly(ctx,[-8.6,-3.8,-5,-3.8,-5,3.8,-8.6,3.8],'#4a4a38',OL2,.5);return}
  if(r==='lmg'){poly(ctx,[-11,-5,-4.6,-5,-4.6,4.6,-11,4.6],c.pack,OL2,.5);poly(ctx,[-10.2,.8,-6.4,.8,-6.4,6,-10.2,6],'#4f5438',OL2,.5);return}
  poly(ctx,[-10,-4.5,-4.6,-4.5,-4.6,4.5,-10,4.5],c.pack,OL2,.5);ctx.strokeStyle='rgba(0,0,0,.3)';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(-8,-4.5);ctx.lineTo(-8,4.5);ctx.stroke();
  if(r==='leader'){poly(ctx,[-10.6,-3,-7.4,-3,-7.4,1.2,-10.6,1.2],'#2f332c',OL2,.4);ctx.strokeStyle='#1a1a18';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(-9.6,-2.6);ctx.lineTo(-16.5,-7.5);ctx.stroke()}
  if(r==='at'&&u.rockets>0){poly(ctx,[-13.5,-7.6,7,-7.6,7,-4.3,-13.5,-4.3],'#55603a',OL2,.5);ctx.fillStyle='#262920';ctx.fillRect(-13.5,-7.6,1.6,3.3);ctx.fillRect(5.4,-7.6,1.6,3.3)}
  if(r==='smg'){ctx.fillStyle='#6b5a2a';ctx.fillRect(-9.6,1.6,3,2.4)}}
function torso2(u,c){
  poly(ctx,[-4.8,-7,2.2,-7.2,3.8,-5.2,3.8,5.2,2.2,7.2,-4.8,7,-5.8,4.6,-5.8,-4.6],c.uni,OL2,.6);
  poly(ctx,[-4,-5.3,2.3,-5.3,3.1,-3.6,3.1,3.6,2.3,5.3,-4,5.3],c.vest,'rgba(0,0,0,.35)',.4);
  poly(ctx,[-4,-5.3,2.3,-5.3,3.1,-3.6,-4,-3.6],'rgba(255,255,255,.07)');
  ctx.fillStyle=c.vestD;ctx.fillRect(1.3,-4.6,1.7,2.4);ctx.fillRect(1.3,-1.2,1.7,2.4);ctx.fillRect(1.3,2.2,1.7,2.4);
  ctx.fillStyle=c.accent;ctx.fillRect(-2.4,-7.7,2.6,1.1);
  const r=u.role;
  if(r==='medic'){for(const y of[-7.9,6.7]){ctx.fillStyle='#e9e4d8';ctx.fillRect(-3,y,3.4,1.3);ctx.fillStyle='#b3221d';ctx.fillRect(-1.6,y,.7,1.3)}}
  if(r==='leader'){ctx.strokeStyle=c.accent;ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(-2.6,-1.4);ctx.lineTo(-1.2,0);ctx.lineTo(-2.6,1.4);ctx.stroke()}
  if(r==='shotgun'){ctx.strokeStyle='#5a3d22';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(-4,-5);ctx.lineTo(2.5,5);ctx.stroke();ctx.fillStyle='#9a2e1e';for(let k=0;k<5;k++)ctx.fillRect(-3.4+k*1.3,-4+k*2-.4,.8,.8)}
  if(r==='lmg'){ctx.strokeStyle='#b0903a';ctx.lineWidth=1;ctx.setLineDash([.7,.5]);ctx.beginPath();ctx.moveTo(4,-2.2);ctx.lineTo(-1,-5.6);ctx.stroke();ctx.setLineDash([])}
  for(const w of u.wounds)if(w.part==='torso'){ctx.save();ctx.translate(-.5,0);torsoWound(ctx,w,.7);ctx.restore()}}
function head2(u,c){const r=u.role,x=.6,y=0;
  if(r==='marks'){ctx.fillStyle='#54563c';ctx.beginPath();ctx.arc(x,y,5.5,0,7);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.45)';ctx.lineWidth=.5;ctx.stroke();ctx.fillStyle='#63664a';ctx.beginPath();ctx.arc(x,y,3.3,0,7);ctx.fill();ctx.stroke()}
  else{ctx.fillStyle=r==='medic'?'#6a706a':c.helm;ctx.beginPath();ctx.arc(x,y,4.2,0,7);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.6)';ctx.lineWidth=.6;ctx.stroke();
    ctx.strokeStyle=c.accent;ctx.lineWidth=.9;ctx.beginPath();if(r==='leader')ctx.arc(x,y,3.3,0,7);else ctx.arc(x,y,3.3,1.9,4.4);ctx.stroke();
    if(r==='medic'){ctx.fillStyle='#e9e4d8';ctx.fillRect(x-.65,y-2.3,1.3,4.6);ctx.fillRect(x-2.3,y-.65,4.6,1.3);ctx.fillStyle='#b3221d';ctx.fillRect(x-.35,y-1.9,.7,3.8);ctx.fillRect(x-1.9,y-.35,3.8,.7)}
    if(r==='smg'){ctx.fillStyle='#161816';ctx.fillRect(x+2.3,y-2.7,1.5,5.4);ctx.fillStyle='rgba(120,170,190,.55)';ctx.fillRect(x+2.6,y-2.3,.9,1.7);ctx.fillRect(x+2.6,y+.6,.9,1.7)}
    ctx.fillStyle='rgba(255,255,255,.12)';ctx.beginPath();ctx.arc(x+.9,y-1.3,1.6,0,7);ctx.fill()}
  const hw=hasW(u,'head');if(hw){if(hw.band){ctx.strokeStyle='#ded8c9';ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,4.7,1.9,4.4);ctx.stroke()}else stain(ctx,x-2,y+2.6,hw,.7)}}
function drawSoldier2(u){
  const z=cam.z,s=Math.max(1,.75/z),c=TEAMC2[u.team],tc=TEAMC[u.team];ctx.save();ctx.translate(u.x,u.y);ctx.scale(s,s);
  if(selUnit===u||(selSquad===u.sq)){ctx.strokeStyle=selUnit===u?'rgba(255,255,255,.9)':`rgba(${tc.rgb},.75)`;ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(0,0,13,0,7);ctx.stroke()}
  if(u.panicT>0){ctx.strokeStyle='rgba(217,72,59,.85)';ctx.lineWidth=1.1;ctx.setLineDash([2,2]);ctx.beginPath();ctx.arc(0,0,15,0,7);ctx.stroke();ctx.setLineDash([])}
  ctx.rotate(u.aim);
  if(u.down||(u.recoverT>0&&u.recoverT>u.recoverMax-5)){drawSeated(u,tc);ctx.restore();return}
  bodyFx(u);
  const cower=u.panicT>0&&u.panicKind==='cower',kneel=u.healT>0||(u.dragging&&!u.moving);
  if(cower)ctx.translate(Math.sin(now*14+u.id)*.3,Math.cos(now*11+u.id)*.25);
  ctx.fillStyle='rgba(0,0,0,.26)';ctx.beginPath();ctx.ellipse(1.5,2,8.5,8.5,0,0,7);ctx.fill();
  if(u.moving&&!kneel&&!cower){const ph=Math.sin(now*8+u.id),lw=hasW(u,'legL'),rw=hasW(u,'legR'),stL=ph*4*(lw?.45:1),stR=-ph*4*(rw?.45:1);
    for(const[st,y,w]of[[stL,-3.1,lw],[stR,3.1,rw]]){quadLimb(ctx,-1,y,-1+st,y*1.05,3.4,3,c.uni);poly(ctx,[-1+st-.2,y-1.4,-1+st+2.6,y-1.2,-1+st+2.6,y+1.2,-1+st-.2,y+1.4],'#1c1d1a',OL2,.4);if(w){if(w.band)wrap(ctx,-1,y,-1+st,y,.5,3.4,w);else stain(ctx,-1+st*.5,y,w,.6)}}}
  if(kneel||cower){quadLimb(ctx,-2,3.2,4,3.8,3.6,3.2,c.uni);poly(ctx,[3.6,2.4,6,2.6,6,5,3.6,5.2],'#1c1d1a',OL2,.4)}
  const A=armPose(u);
  pack2(u,c);
  if(!A.held){ctx.save();ctx.translate(-6,-1.5);ctx.rotate(-.85);ctx.scale(.9,.9);gunPrims(ctx,u.wep.key);ctx.restore()}
  torso2(u,c);
  quadLimb(ctx,...A.RS,...A.RE,3.4,3,c.uni);quadLimb(ctx,...A.RE,...A.RH,3,2.6,c.uni);quadLimb(ctx,...A.LS,...A.LE,3.4,3,c.uni);quadLimb(ctx,...A.LE,...A.LH,3,2.6,c.uni);
  limbW(u,'armR',A.RS,A.RE,3.2);limbW(u,'armL',A.LS,A.LE,3.2);
  if(A.held){ctx.save();ctx.translate(A.gx,A.gy);ctx.rotate(A.rot);ctx.scale(POSE.gunScale,POSE.gunScale);gunPrims(ctx,u.wep.key);ctx.restore()}
  drawMagFx(A,u.wep.key);
  glove(A.RH);glove(A.LH);
  head2(u,c);
  ctx.restore();
  if(u.blind>0){ctx.fillStyle='rgba(255,255,255,.8)';ctx.beginPath();ctx.arc(u.x,u.y-14*s,2.5*s,0,7);ctx.fill()}}
// bodies (corpses and downed) in the new style; same joint layout as figure() so poses and wounds line up
function figure2(g,o){
  const ti=TEAMC.indexOf(o.c),c=TEAMC2[ti<0?0:ti],p=o.pose,miss=o.miss||{},seg={};
  const limb=(key,sx,sy,a1,a2,L1,L2,w1,w2,isLeg)=>{const ex=sx+Math.cos(a1)*L1,ey=sy+Math.sin(a1)*L1,hx=ex+Math.cos(a1+a2)*L2,hy=ey+Math.sin(a1+a2)*L2;
    if(miss[key]){const mx=sx+Math.cos(a1)*3.2,my=sy+Math.sin(a1)*3.2;quadLimb(g,sx,sy,mx,my,w1,w1,c.uni);g.fillStyle='#6e0b0b';g.beginPath();g.arc(mx,my,w1*.55,0,7);g.fill();g.fillStyle='#e3d9c6';g.beginPath();g.arc(mx,my,.8,0,7);g.fill();return}
    quadLimb(g,sx,sy,ex,ey,w1,w1*.9,c.uni);quadLimb(g,ex,ey,hx,hy,w2,w2*.85,c.uni);
    if(isLeg){const a=a1+a2,nx=-Math.sin(a),ny=Math.cos(a),bx=hx+Math.cos(a)*3.4,by=hy+Math.sin(a)*3.4;poly(g,[hx+nx*1.9,hy+ny*1.9,bx+nx*1.7,by+ny*1.7,bx-nx*1.7,by-ny*1.7,hx-nx*1.9,hy-ny*1.9],'#1c1d1a',OL2,.4)}
    else{g.fillStyle='#262622';g.beginPath();g.arc(hx,hy,1.4,0,7);g.fill()}
    seg[key]=[sx,sy,ex,ey,w1]};
  limb('legL',-6,-3.2,Math.PI+p.lL,p.lL2,9,8.5,4.4,4,1);limb('legR',-6,3.2,Math.PI+p.lR,p.lR2,9,8.5,4.4,4,1);
  if(!o.noArms){limb('armL',5.5,-6.2,p.aL,p.aL2,7,6.5,3.6,3.2,0);limb('armR',5.5,6.2,p.aR,p.aR2,7,6.5,3.6,3.2,0)}
  poly(g,[-8,-6.4,6,-6.8,7.4,-4.8,7.4,4.8,6,6.8,-8,6.4],c.uni,OL2,.6);poly(g,[-6.6,-5,5.4,-5.2,6.4,-3.6,6.4,3.6,5.4,5.2,-6.6,5],c.vest,'rgba(0,0,0,.35)',.4);
  g.fillStyle=c.vestD;g.fillRect(-.5,-4.4,2.6,2.6);g.fillRect(-.5,1.8,2.6,2.6);g.fillRect(-4.5,-4.4,2.6,2.6);g.fillRect(-4.5,1.8,2.6,2.6);
  g.fillStyle=c.accent;g.fillRect(3.4,-6.9,2.6,1.1);
  if(o.medic){g.fillStyle='#e9e4d8';g.fillRect(3,-7.3,3.6,1.5);g.fillStyle='#b3221d';g.fillRect(4.4,-7.3,.8,1.5)}
  if(o.headless){g.fillStyle='#4a0606';g.beginPath();g.arc(9,0,3.2,0,7);g.fill();g.fillStyle='#8a1c1c';g.beginPath();g.arc(9.4,0,1.8,0,7);g.fill();g.fillStyle='#e3d9c6';g.beginPath();g.arc(9.6,.2,.75,0,7);g.fill()}
  else if(o.helmet){g.fillStyle=c.helm;g.beginPath();g.arc(11.5,0,4.2,0,7);g.fill();g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=.6;g.stroke();g.strokeStyle=c.accent;g.lineWidth=.8;g.beginPath();g.arc(11.5,0,3.3,1.9,4.4);g.stroke()}
  else{g.fillStyle=o.skin;g.beginPath();g.arc(11.5,0,3.7,0,7);g.fill();g.strokeStyle='rgba(0,0,0,.5)';g.lineWidth=.5;g.stroke();g.fillStyle='#211a14';g.beginPath();g.arc(11,0,3.4,Math.PI*.55,Math.PI*1.45);g.fill()}
  for(const w of o.wounds||[]){if(miss[w.part]||(w.part==='head'&&o.headless))continue;
    if(w.part==='torso'){torsoWound(g,w,1);continue}if(w.part==='head'){if(!w.band)stain(g,12,1.5,w,1);continue}
    const sg=seg[w.part];if(!sg)continue;if(w.band)wrap(g,sg[0],sg[1],sg[2],sg[3],.5,sg[4],w);else stain(g,(sg[0]+sg[2])/2,(sg[1]+sg[3])/2,w,1)}}
// vehicles: boxy, hard-edged, panel lines instead of rounded blobs
function drawVeh2(v){
  const s=Math.max(1,.6/cam.z),c=TEAMC2[v.team],dead=!v.alive;ctx.save();ctx.translate(v.x,v.y);ctx.scale(s,s);ctx.rotate(v.ang);
  if(selSquad===v){ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,34,0,7);ctx.stroke()}
  const B=dead?'#2a2622':c.veh,BD=dead?'#1d1a17':c.vehD,BL=dead?'#33302b':c.vehL,glass=dead?'#151515':'#2c3c46';
  if(v.type==='tank'){
    poly(ctx,[-27,-15,24,-15,30,-10,30,10,24,15,-27,15],'rgba(0,0,0,.3)');ctx.save();ctx.translate(-3,-3);
    for(const y of[-19,14]){ctx.fillStyle='#1a1b19';ctx.fillRect(-28,y,57,5);ctx.fillStyle='#2b2c29';for(let x=-27;x<28;x+=3)ctx.fillRect(x,y,1.4,5)}
    poly(ctx,[-26,-14,22,-14,28,-9,28,9,22,14,-26,14],B,OL2,.8);poly(ctx,[22,-14,28,-9,28,9,22,14],BD,OL2,.5);
    ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=.6;ctx.beginPath();for(let x=-25;x<-14;x+=2){ctx.moveTo(x,-10);ctx.lineTo(x,10)}ctx.stroke();
    ctx.strokeStyle=BL;ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(-26,-14);ctx.lineTo(22,-14);ctx.stroke();
    ctx.rotate(angDiff(v.turret,v.ang));
    ctx.fillStyle=BD;ctx.fillRect(10,-1.5,24,3);ctx.strokeStyle=OL2;ctx.lineWidth=.5;ctx.strokeRect(10,-1.5,24,3);ctx.fillStyle=B;ctx.fillRect(33,-2.4,5,4.8);ctx.strokeRect(33,-2.4,5,4.8);
    poly(ctx,[-11,-9,4,-10,11,-5.5,11,5.5,4,10,-11,9,-13,5,-13,-5],B,OL2,.8);poly(ctx,[-11,-9,4,-10,11,-5.5,-11,-5.5],'rgba(255,255,255,.06)');
    ctx.fillStyle=BD;ctx.beginPath();ctx.arc(-4,3.5,3,0,7);ctx.fill();ctx.strokeStyle=OL2;ctx.stroke();if(!dead){ctx.fillStyle=c.accent;ctx.fillRect(-12,-8,1.6,16)}ctx.restore()}
  else{const med=v.type==='medic';
    poly(ctx,[-25,-11,24,-11,25,-6,25,6,24,11,-25,11],'rgba(0,0,0,.3)');ctx.save();ctx.translate(-2.5,-2.5);
    ctx.fillStyle='#141414';for(const x of[-17,-8,15])for(const y of[-13,9]){ctx.fillRect(x-4.5,y,9,4);ctx.fillStyle='#2a2a2a';for(let k=-4;k<4;k+=1.5)ctx.fillRect(x+k,y,.6,4);ctx.fillStyle='#141414'}
    ctx.fillStyle='#1f1f1c';ctx.fillRect(-25,-9,49,18);
    if(med){poly(ctx,[-26,-11.5,6,-11.5,6,11.5,-26,11.5],dead?'#2a2724':'#cdc8bb',OL2,.7);ctx.strokeStyle='rgba(0,0,0,.18)';ctx.lineWidth=.5;ctx.beginPath();for(let x=-22;x<6;x+=5){ctx.moveTo(x,-11.5);ctx.lineTo(x,11.5)}ctx.stroke();
      if(!dead){ctx.fillStyle='#b3221d';ctx.fillRect(-12.5,-1.6,9,3.2);ctx.fillRect(-9.6,-4.5,3.2,9);ctx.fillStyle='#c33';ctx.fillRect(4,-3,1.6,2.6);ctx.fillStyle='#36c';ctx.fillRect(4,.4,1.6,2.6)}}
    else{poly(ctx,[-26,-11,6,-11,6,11,-26,11],B,OL2,.7);poly(ctx,[-24,-9,4,-9,4,9,-24,9],BD);ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=.5;ctx.beginPath();for(let x=-21;x<4;x+=3){ctx.moveTo(x,-9);ctx.lineTo(x,9)}ctx.stroke();
      ctx.fillStyle=BL;ctx.fillRect(-26,-11,32,1);ctx.fillRect(-26,10,32,1);
      if(!dead&&v.type!=='gun')v.seats.forEach((p,k)=>{const[sx,sy]=SEATS[k%6],pc=TEAMC2[p.team];ctx.save();ctx.translate(sx,sy);ctx.rotate(angDiff(p.aim,v.ang));ctx.scale(.8,.8);
        poly(ctx,[-4.5,-6,2,-6,3.4,-4.4,3.4,4.4,2,6,-4.5,6],pc.uni,OL2,.5);ctx.save();ctx.translate(.5,.4);gunPrims(ctx,p.wep.key);ctx.restore();head2(p,pc);ctx.restore()})}
    poly(ctx,[7,-10.5,17,-10.5,21,-8.5,25,-6,25,6,21,8.5,17,10.5,7,10.5],B,OL2,.7);poly(ctx,[8,-9,15,-9,15,9,8,9],BL,'rgba(0,0,0,.3)',.4);
    poly(ctx,[15,-9,18.5,-8,18.5,8,15,9],glass,OL2,.4);if(!dead){ctx.strokeStyle='rgba(200,220,230,.35)';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(15.6,-6);ctx.lineTo(17.8,-2);ctx.stroke()}
    poly(ctx,[18.5,-8,25,-6,25,6,18.5,8],BD,OL2,.4);ctx.strokeStyle='rgba(0,0,0,.3)';ctx.lineWidth=.4;ctx.beginPath();for(let y=-4;y<=4;y+=2){ctx.moveTo(20,y);ctx.lineTo(24,y)}ctx.stroke();
    if(!dead){ctx.fillStyle='#d9d3b0';ctx.fillRect(24.4,-5,1,2);ctx.fillRect(24.4,3,1,2);ctx.fillStyle=c.accent;ctx.fillRect(9.5,-2,3,4)}
    ctx.fillStyle='#1a1a18';ctx.fillRect(14,-12.5,2,2);ctx.fillRect(14,10.5,2,2);ctx.restore()}
  ctx.restore();
  if(v.alive&&v.hp<v.maxhp&&cam.z>.5){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(v.x-18*s,v.y+24*s,36*s,3*s);ctx.fillStyle=v.hp<v.maxhp*.4?'#d9483b':'#c8b46a';ctx.fillRect(v.x-18*s,v.y+24*s,36*s*v.hp/v.maxhp,3*s)}}


// ================= LAB ART OPTIONS =================
// soldier styles: comic (one bold outline around the whole body), soft (no outlines, shaded), icon (bold team colours, big heads)
// suits: light infantry, heavy armour, militia. guns: chunky, sci-fi, wood & steel. vehicles: rugged technical, sci-fi armour, toy.
const sC=(x,y,r,col)=>({t:'c',x,y,r,col}),sE=(x,y,rx,ry,col,a)=>({t:'e',x,y,rx,ry,col,a:a||0}),sL=(x1,y1,x2,y2,w,col)=>({t:'l',x1,y1,x2,y2,w,col}),
  sR=(x,y,w,h,rad,col)=>({t:'r',x,y,w,h,rad,col}),sP=(pts,col)=>({t:'p',pts,col}),sA=(x,y,r,a0,a1,w,col)=>({t:'a',x,y,r,a0,a1,w,col});
const OUT2='#151716';
function shPath(g,s){g.beginPath();if(s.t==='c')g.arc(s.x,s.y,s.r,0,7);else if(s.t==='e')g.ellipse(s.x,s.y,s.rx,s.ry,s.a,0,7);else if(s.t==='r')g.roundRect(s.x,s.y,s.w,s.h,s.rad);else if(s.t==='rp'){const q=s.pts,n=q.length/2,P2=i=>[q[(i%n)*2],q[(i%n)*2+1]],a0=P2(0),a1=P2(1);g.moveTo((a0[0]+a1[0])/2,(a0[1]+a1[1])/2);for(let i=1;i<=n;i++){const a=P2(i),b=P2(i+1);g.arcTo(a[0],a[1],b[0],b[1],s.r)}g.closePath()}else{const q=s.pts;g.moveTo(q[0],q[1]);for(let i=2;i<q.length;i+=2)g.lineTo(q[i],q[i+1]);g.closePath()}}
function shLine(g,s){g.beginPath();g.moveTo(s.x1,s.y1);g.lineTo(s.x2,s.y2);g.stroke()}
// all shapes of one group are outlined together first, then filled, so a body reads as one silhouette instead of a pile of outlined parts
function shadeShape(g,s){
  if(s.t==='a')return;
  if(s.t==='l'){const a=Math.atan2(s.y2-s.y1,s.x2-s.x1),k=s.w*.28,nx=-Math.sin(a)*k,ny=Math.cos(a)*k;g.strokeStyle='rgba(0,0,0,.22)';g.lineWidth=s.w*.38;g.beginPath();g.moveTo(s.x1+nx,s.y1+ny);g.lineTo(s.x2+nx,s.y2+ny);g.stroke();return}
  if(s.t==='c'||s.t==='e'){const r=s.r||s.rx;if(r<1.6)return;const gr=g.createRadialGradient(s.x+r*.35,s.y-r*.35,r*.15,s.x,s.y,r*1.05);gr.addColorStop(0,'rgba(255,255,255,.1)');gr.addColorStop(.6,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.28)');g.fillStyle=gr;shPath(g,s);g.fill();return}
  let x0,y0,x1,y1;if(s.t==='r'){x0=s.x;y0=s.y;x1=s.x+s.w;y1=s.y+s.h}else{x0=y0=1e9;x1=y1=-1e9;for(let i=0;i<s.pts.length;i+=2){x0=Math.min(x0,s.pts[i]);x1=Math.max(x1,s.pts[i]);y0=Math.min(y0,s.pts[i+1]);y1=Math.max(y1,s.pts[i+1])}}
  if((x1-x0)*(y1-y0)<8)return;const gr=g.createLinearGradient(x1,y0,x0,y1);gr.addColorStop(0,'rgba(255,255,255,.08)');gr.addColorStop(.55,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.24)');g.fillStyle=gr;shPath(g,s);g.fill()}
function drawShapes(g,list,mode,ow){g.lineCap='round';g.lineJoin='round';
  if(mode==='comic'||mode==='blend'){const o=ow??(mode==='comic'?1.1:.5);g.strokeStyle=g.fillStyle=mode==='blend'?'#1c1e1d':OUT2;
    for(const s of list){if(s.t==='a')continue;if(s.t==='l'){g.lineWidth=s.w+2*o;shLine(g,s)}else{shPath(g,s);g.lineWidth=2*o;g.stroke();g.fill()}}}
  for(const s of list){if(s.t==='a'){g.strokeStyle=s.col;g.lineWidth=s.w;g.beginPath();g.arc(s.x,s.y,s.r,s.a0,s.a1);g.stroke();continue}
    if(s.t==='l'){g.strokeStyle=s.col;g.lineWidth=s.w;shLine(g,s)}else{g.fillStyle=s.col;shPath(g,s);g.fill();if(mode==='thin'){g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=ow??.4;g.stroke()}}
    if(mode==='blend'||(mode==='shade'&&s.t!=='l'))shadeShape(g,s)}
  if(mode==='soft')for(const s of list){if(s.t==='a')continue;
    if(s.t==='l'){g.strokeStyle='rgba(255,255,255,.13)';g.lineWidth=s.w*.38;g.beginPath();g.moveTo(s.x1,s.y1-s.w*.18);g.lineTo(s.x2,s.y2-s.w*.18);g.stroke()}
    else if(s.t==='c'||s.t==='e'){const rx=s.r||s.rx,ry=s.r||s.ry;g.fillStyle='rgba(255,255,255,.13)';g.beginPath();g.ellipse(s.x-rx*.25,s.y-ry*.25,rx*.6,ry*.6,s.a||0,0,7);g.fill();g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=.7;shPath(g,s);g.stroke()}
    else{g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=.7;shPath(g,s);g.stroke()}}}
const SUITPAL={light:[{uni:'#6c7870',vest:'#4f5a52',pack:'#55604f',helm:'#5a6860',acc:'#45c3cc'},{uni:'#8a7b5f',vest:'#6a5d45',pack:'#6c6150',helm:'#776a50',acc:'#ee7a2e'}],
  heavy:[{uni:'#30373b',vest:'#4a555c',pack:'#272c2f',helm:'#435058',acc:'#46d2dc'},{uni:'#3b342d',vest:'#5c5043',pack:'#2e2a25',helm:'#51463a',acc:'#ff8a33'}],
  militia:[{uni:'#56614f',vest:'#3d4636',pack:'#5b4f3a',helm:'#3a4238',acc:'#3aa9b2'},{uni:'#6f5b46',vest:'#4a3d2f',pack:'#5d5241',helm:'#4a3a2c',acc:'#d8682a'}]};
SUITPAL.raider=[{uni:'#4f5a55',vest:'#3a434a',pack:'#4d4636',helm:'#3f4a52',acc:'#46d2dc',cloth:'#6b6a55'},{uni:'#5e5244',vest:'#4a4038',pack:'#4e4535',helm:'#4d4338',acc:'#ff8a33',cloth:'#7a6a4e'}];
// grit: pull colours toward a dusty grey and scuff everything with seeded (non-flickering) dirt
function dusty(hex){if(!LOOK.grit||typeof hex!=='string'||hex[0]!=='#'||hex.length!==7)return hex;const n=parseInt(hex.slice(1),16);let r=n>>16,g=n>>8&255,b=n&255;const l=(r+g+b)/3;
  r+=(l-r)*.45;g+=(l-g)*.45;b+=(l-b)*.45;r+=(138-r)*.22;g+=(130-g)*.22;b+=(114-b)*.22;return'#'+((1<<24)|(Math.round(r)<<16)|(Math.round(g)<<8)|Math.round(b)).toString(16).slice(1)}
function srand(seed){let x=(seed*9301+49297)%233280;return()=>(x=(x*9301+49297)%233280)/233280}
function grime(g,seed,w,h,x0,y0,n=9){if(!LOOK.grit)return;const R=srand(seed);
  for(let k=0;k<n;k++){g.fillStyle=`rgba(${R()<.55?'150,140,115':'38,32,24'},${(.12+R()*.2).toFixed(2)})`;g.beginPath();g.arc(x0+R()*w,y0+R()*h,.35+R()*1.1,0,7);g.fill()}
  g.strokeStyle='rgba(20,16,12,.4)';g.lineWidth=.25;for(let k=0;k<n/3;k++){const x=x0+R()*w,y=y0+R()*h;g.beginPath();g.moveTo(x,y);g.lineTo(x+R()*2.4-1.2,y+R()*2.4-1.2);g.stroke()}
  g.fillStyle='rgba(25,20,15,.45)';for(let k=0;k<2;k++){const x=x0+R()*w,y=y0+(R()<.5?0:h);g.beginPath();g.moveTo(x,y);g.lineTo(x+.9,y+(y===y0?1.2:-1.2));g.lineTo(x+1.8,y);g.fill()}}
function palFor(team){const q={...SUITPAL[LOOK.suit][team]};if(LOOK.grit)for(const k in q)if(k!=='acc')q[k]=dusty(q[k]);return q}
const sRP=(pts,r,col)=>({t:'rp',pts,r,col}),scaleP=(pts,k)=>pts.map(v=>v*k);
const TORSO=[-4.8,-6.8,1.6,-7.1,3.5,-5.6,3.5,5.6,1.6,7.1,-4.8,6.8,-5.8,5.2,-5.8,-5.2];
const BODY_LYING=[-8,-5.4,-6.4,-6.6,5,-6.9,7.2,-5.4,7.2,5.4,5,6.9,-6.4,6.6,-8,5.4];
function suitShapes(u,q,A,body,det){const r=u.role,su=LOOK.suit,hv=su==='heavy',dk='rgba(0,0,0,.22)';
  // exactly one thing on the back, so the silhouette stays clean
  let pack=false;
  if(r==='at'&&u.rockets>0){const L1=dusty('#4e5a36');body.push(sRP([-12.2,6.4,-11.2,8.6,-7.6,8.6,-6.6,6.4],.4,L1),sRP([-11.2,-7.6,-7.6,-7.6,-7.6,6.6,-11.2,6.6],.6,L1),sR(-11.6,-8.6,4.4,1.4,.4,'#2b2e24'),sP([-11,-8.6,-7.8,-8.6,-9.4,-11.8],dusty('#5f6345')));det.push(sR(-10.3,-10.2,1.8,.6,.1,'#8a2a22'),sR(-7.6,-2.4,1.4,2.6,.3,'#26292a'),sL(-9.4,-4,-9.4,-4.6,3.4,'rgba(0,0,0,.18)'),sL(-9.4,2,-9.4,2.6,3.4,'rgba(0,0,0,.18)'),sL(-7.6,-5.2,-4.6,-6,.6,'#2b2e24'),sL(-7.6,5,-4.6,5.8,.6,'#2b2e24'))}
  else if(r==='shotgun'){body.push(sR(-10.4,-4,4.8,8,1.2,dusty('#5b5235')));det.push(sR(-9.8,-3.2,3.6,2,.3,'#b07c2a'),sR(-9.8,1.2,3.6,2,.3,'#b07c2a'),sL(-8,-1.2,-8,1.2,.4,'#1a1a18'))}
  else if(r==='eng'){body.push(sR(-11.2,-4.8,5.8,9.6,1,dusty('#6b5a2e')));det.push(sR(-10.8,-4.1,5,1.1,.2,'#c9a227'),sR(-10.8,3,5,1.1,.2,'#c9a227'),sR(-10.4,-1.2,1.1,2.4,.2,'#2a2a26'),sL(-7.4,-6.8,-4.2,-4.6,.9,'#8a8d84'),sC(-7.6,-7,1,'#8a8d84'),sC(-7.6,-7,.45,'#2a2a26'))}
  else if(r==='lmg')body.push(sR(-11,-4,5.4,8,1.2,'#4f5438'));
  else if(r==='leader')body.push(sR(-10.8,-4.4,5.4,8.8,1.6,q.pack),sR(-11.6,-3.4,2.2,3.8,.6,'#2f332c'));
  else if(r==='marks')body.push(sR(-8.8,-3.4,3.6,6.8,1.2,q.pack));
  else{body.push(sR(-10.6,-4.4,5,8.8,1.6,q.pack));pack=true}
  body.push(sRP(scaleP(TORSO,hv?1.08:1),1.6,q.uni));if(hv)body.push(sC(-.4,-6.6,2.9,q.vest),sC(-.4,6.6,2.9,q.vest));
  const aw=hv?4:3.5;body.push(sL(...A.RS,...A.RE,aw,q.uni),sL(...A.RE,...A.RH,aw-.6,q.uni),sL(...A.LS,...A.LE,aw,q.uni),sL(...A.LE,...A.LH,aw-.6,q.uni));
  if(pack)det.push(sL(-8.4,-4.2,-8.4,4.2,.5,'rgba(0,0,0,.3)'));
  if(su==='light')det.push(sR(-3.6,-4.7,5.6,9.4,1.6,q.vest),sR(1,-3.9,1.6,2.1,.4,dk),sR(1,-1,1.6,2.1,.4,dk),sR(1,1.9,1.6,2.1,.4,dk));
  else if(su==='raider')det.push(sR(-3.8,-4.5,5.8,9,1.6,q.vest),sL(-3.8,5.2,2.2,-5.2,.9,'#3a3226'),sR(-1.4,-3.8,1.8,1.9,.4,q.cloth),sR(-1.4,1.9,1.8,1.9,.4,q.cloth));
  else if(hv)det.push(sR(-3.9,-4.6,6,9.2,2,q.vest));
  else det.push(sL(-3.8,-5.4,2.4,5.4,.9,'#3a3226'),sL(-3.8,5.4,2.4,-5.4,.9,'#3a3226'),sR(.8,-3.6,1.8,1.9,.4,q.vest),sR(.8,-.95,1.8,1.9,.4,q.vest),sR(.8,1.7,1.8,1.9,.4,q.vest));
  det.push(sR(-2,-7.4,2.6,1.3,.3,r==='medic'?'#9e2a22':q.acc));
  if(u.corps)det.push(sR(-1.1,-6.4,1.4,12.8,.3,'#8e2a22'),sR(-4.6,-.7,6.4,1.4,.3,'#8e2a22'));
  if(r==='medic')det.push(sR(-2,6.1,2.6,1.3,.3,'#9e2a22'),sR(-8.55,-1.6,.9,3.2,.2,'#a8302a'),sR(-9.6,-.45,3,.9,.2,'#a8302a'));
  if(r==='leader')det.push(sL(-11,-2.8,-17.5,-8,.6,'#1a1a18'),sC(-17.5,-8,.7,'#1a1a18'),sL(-1.8,-1.4,-.6,0,.6,q.acc),sL(-.6,0,-1.8,1.4,.6,q.acc));
  if(r==='shotgun'){det.push(sL(-3.8,-4.8,2.6,4.8,1.3,'#5a3d22'));for(let k=0;k<5;k++)det.push(sR(-3.2+k*1.3,-3.9+k*1.9,.8,.8,.1,'#9a2e1e'))}
  if(r==='lmg')det.push(sL(3.6,-2.2,-1,-5.6,1,'#b0903a'),sL(-8.3,-4,-8.3,4,.5,'rgba(0,0,0,.3)'))}
function headShapes(u,q,head,det,hx=.5,hy=0){const r=u.role,su=LOOK.suit,hm=LOOK.helm;
  if(su==='raider')head.push(sRP([hx-5.7,hy-2.4,hx-3.2,hy-3.7,hx-3.2,hy+3.7,hx-5.7,hy+2.4],.8,q.cloth));
  if(su==='militia'&&hm==='A'){head.push(sC(hx,hy,4.1,q.acc));det.push(sA(hx,hy,2.6,1.2,2.4,.5,'rgba(0,0,0,.25)'))}
  else if(hm==='B'){const dk=shade(q.helm,-.3);head.push(sRP([hx+4.6,hy-1.9,hx+3,hy-3.9,hx-1.5,hy-4.4,hx-4.2,hy-2.6,hx-4.2,hy+2.6,hx-1.5,hy+4.4,hx+3,hy+3.9,hx+4.6,hy+1.9],1.1,q.helm));
    det.push(sL(hx-3.4,hy,hx+3.6,hy,.8,dk),sR(hx-1.4,hy-5,2.6,1.2,.4,dk),sR(hx-1.4,hy+3.8,2.6,1.2,.4,dk),sL(hx+4,hy-1.5,hx+4,hy+1.5,.6,q.acc))}
  else if(hm==='D'){const hr=su==='heavy'?4.7:4.4;head.push(sC(hx,hy,hr,q.helm));
    det.push(sR(hx-1.3,hy-hr-.6,2.6,1.3,.5,'#232624'),sR(hx-1.3,hy+hr-.7,2.6,1.3,.5,'#232624'));
    if(su==='heavy'||su==='raider')det.push(sP([hx+hr-2.1,hy-2.8,hx+hr-.3,hy-1.4,hx+hr-.3,hy+1.4,hx+hr-2.1,hy+2.8],'#0e1418'),sL(hx+hr-.9,hy-1.4,hx+hr-.9,hy+1.4,.5,q.acc));
    else det.push(sA(hx,hy,hr*.78,.6,1.4,.8,q.acc))}
  else if(hm==='C'){head.push(sC(hx,hy,4.4,q.cloth||q.pack));det.push(sA(hx,hy,3.4,0,6.3,.5,'rgba(0,0,0,.3)'),sR(hx-1.2,hy-5,2.4,1.3,.5,'#232624'),sR(hx-1.2,hy+3.7,2.4,1.3,.5,'#232624'),sR(hx+1.6,hy-2.4,1.5,1.8,.4,'#2c3a40'),sR(hx+1.6,hy+.6,1.5,1.8,.4,'#2c3a40'))}
  else{const hr=su==='heavy'?4.7:4.4;head.push(sC(hx,hy,hr,q.helm));
    if(su==='heavy'||su==='raider')det.push(sP([hx+hr-2.1,hy-2.8,hx+hr-.3,hy-1.4,hx+hr-.3,hy+1.4,hx+hr-2.1,hy+2.8],'#0e1418'),sL(hx+hr-.9,hy-1.4,hx+hr-.9,hy+1.4,.5,q.acc));
    else det.push(sA(hx,hy,hr*.78,1.9,4.4,.9,q.acc))}
  if(r==='leader')det.push(sA(hx,hy,3.1,0,6.3,.8,q.acc));
  if(r==='shotgun')det.push(sR(hx+2.4,hy-2.7,1.4,5.4,.4,'#161816'),sR(hx+2.7,hy-2.3,.8,1.6,.2,'#5f8a98'),sR(hx+2.7,hy+.7,.8,1.6,.2,'#5f8a98'))}
function drawSoldierM(u){
  const z=cam.z,s=Math.max(1,.75/z),tc=TEAMC[u.team],q=palFor(u.team),mode=LOOK.style;ctx.save();ctx.translate(u.x,u.y);ctx.scale(s,s);
  if(selUnit===u||(selSquad===u.sq)){ctx.strokeStyle=selUnit===u?'rgba(255,255,255,.9)':`rgba(${tc.rgb},.75)`;ctx.lineWidth=1.1;ctx.beginPath();ctx.arc(0,0,13,0,7);ctx.stroke()}
  if(u.panicT>0){ctx.strokeStyle='rgba(217,72,59,.85)';ctx.lineWidth=1.1;ctx.setLineDash([2,2]);ctx.beginPath();ctx.arc(0,0,15,0,7);ctx.stroke();ctx.setLineDash([])}
  ctx.rotate(u.aim);
  if(u.down||(u.recoverT>0&&u.recoverT>u.recoverMax-5)){drawSeated(u,tc);ctx.restore();return}
  bodyFx(u);
  const cower=u.panicT>0&&u.panicKind==='cower',kneel=u.healT>0||(u.dragging&&!u.moving);if(cower)ctx.translate(Math.sin(now*14+u.id)*.3,Math.cos(now*11+u.id)*.25);
  const sft=mode==='soft'||mode==='blend';ctx.fillStyle=sft?'rgba(0,0,0,.32)':'rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(sft?2.5:1.5,sft?3:2,9,9,0,0,7);ctx.fill();
  const A=armPose(u),body=[],det=[],head=[],hdet=[];
  if(u.moving&&!kneel&&!cower){const ph=Math.sin(now*8+u.id),stL=ph*4*(hasW(u,'legL')?.45:1),stR=-ph*4*(hasW(u,'legR')?.45:1);body.push(sL(-1,-3.1,-1+stL,-3.3,3.4,q.uni),sL(-1,3.1,-1+stR,3.3,3.4,q.uni),sC(-1+stL+1.2,-3.3,1.8,'#1d1e1c'),sC(-1+stR+1.2,3.3,1.8,'#1d1e1c'))}
  if(kneel||cower)body.push(sL(-3,3,4,4,3.8,q.uni),sC(4.6,4,1.9,'#1d1e1c'));
  if(!A.held){ctx.save();ctx.translate(-6,-1.5);ctx.rotate(-.85);ctx.scale(.9,.9);gunPrims(ctx,u.wep.key);ctx.restore()}
  suitShapes(u,q,A,body,det);drawShapes(ctx,body,mode);drawShapes(ctx,det,mode==='blend'?'shade':'flat');grime(ctx,u.id,9,13,-5.5,-6.5);
  for(const w of u.wounds)if(w.part==='torso')torsoWound(ctx,w,.7);
  limbW(u,'armR',A.RS,A.RE,3.4);limbW(u,'armL',A.LS,A.LE,3.4);
  if(u.hp<50){ctx.fillStyle='rgba(100,6,6,.55)';ctx.beginPath();ctx.arc(-1,1,2,0,7);ctx.fill()}
  if(A.held){ctx.save();ctx.translate(A.gx,A.gy);ctx.rotate(A.rot);ctx.scale(POSE.gunScale,POSE.gunScale);gunPrims(ctx,u.wep.key);ctx.restore()}
  drawMagFx(A,u.wep.key);
  drawShapes(ctx,[sC(...A.RH,1.1,'#2a2a26'),sC(...A.LH,1.1,'#2a2a26')],mode);
  headShapes(u,q,head,hdet);drawShapes(ctx,head,mode);drawShapes(ctx,hdet,'flat');
  if(A.cover)drawShapes(ctx,[sL(...A.RS,...A.RE,3.3,q.uni),sL(...A.RE,...A.RH,2.8,q.uni),sL(...A.LS,...A.LE,3.3,q.uni),sL(...A.LE,...A.LH,2.8,q.uni),sC(...A.RH,1.1,'#2a2a26'),sC(...A.LH,1.1,'#2a2a26')],mode);
  const hw=hasW(u,'head');if(hw){if(hw.band){ctx.strokeStyle='#ded8c9';ctx.lineWidth=1;ctx.beginPath();ctx.arc(.5,0,4.9,1.9,4.4);ctx.stroke()}else stain(ctx,-1.5,2.6,hw,.7)}
  ctx.restore();
  if(u.blind>0){ctx.fillStyle='rgba(255,255,255,.8)';ctx.beginPath();ctx.arc(u.x,u.y-14*s,2.5*s,0,7);ctx.fill()}}
// bodies for the lab styles (corpses and downed); same joint layout as figure()
function figureM(g,o){
  const ti=TEAMC.indexOf(o.c),q=palFor(ti<0?0:ti),pz=o.pose,miss=o.miss||{},seg={},body=[],det=[],mode=LOOK.style,su=LOOK.suit;
  const limb=(key,sx,sy,a1,a2,L1,L2,w1,w2,isLeg)=>{const ex=sx+Math.cos(a1)*L1,ey=sy+Math.sin(a1)*L1,hx=ex+Math.cos(a1+a2)*L2,hy=ey+Math.sin(a1+a2)*L2;
    if(miss[key]){const mx=sx+Math.cos(a1)*3.2,my=sy+Math.sin(a1)*3.2;body.push(sL(sx,sy,mx,my,w1,q.uni));det.push(sC(mx,my,w1*.55,'#6e0b0b'),sC(mx,my,.8,'#e3d9c6'));return}
    body.push(sL(sx,sy,ex,ey,w1,q.uni),sL(ex,ey,hx,hy,w2,q.uni));
    if(isLeg){const a=a1+a2,c=Math.cos(a),s2=Math.sin(a),bx=hx+c*3.2,by=hy+s2*3.2,nx=-s2*1.5,ny=c*1.5;body.push(sRP([hx-c*.4+nx,hy-s2*.4+ny,bx+nx,by+ny,bx-nx,by-ny,hx-c*.4-nx,hy-s2*.4-ny],.8,'#1c1d1a'))}
    else body.push(sC(hx,hy,1.05,'#2a2a26'));
    seg[key]=[sx,sy,ex,ey,w1]};
  limb('legL',-6.6,-2.7,Math.PI+pz.lL,pz.lL2,8.6,8,3.7,3.2,1);limb('legR',-6.6,2.7,Math.PI+pz.lR,pz.lR2,8.6,8,3.7,3.2,1);
  if(!o.noArms){limb('armL',5.5,-6.2,pz.aL,pz.aL2,7,6.5,3,2.6,0);limb('armR',5.5,6.2,pz.aR,pz.aR2,7,6.5,3,2.6,0)}
  // broad shoulders tapering to the hips, so a body reads as a body and not a pill
  body.push(sRP([-8.4,-4.6,-5,-5.6,5.2,-7,7.4,-5.2,7.4,5.2,5.2,7,-5,5.6,-8.4,4.6],1.5,q.uni));
  det.push(sRP([-4.8,-4.4,4.8,-5.4,6.2,-3.8,6.2,3.8,4.8,5.4,-4.8,4.4],1,su==='militia'?q.uni:q.vest),sR(-7.6,-4.3,1.3,8.6,.3,'#2e2a22'));
  if(su==='militia'||su==='raider')det.push(sL(-4.6,-4.2,5,5,.9,'#3a3226'));
  det.push(sR(3.4,-6.7,2.6,1.2,.3,o.medic?'#9e2a22':q.acc));
  drawShapes(g,body,mode);drawShapes(g,det,mode==='blend'?'shade':'flat');grime(g,(o.seed||7)*13,15,12,-8,-6,12);
  if(o.headless){g.fillStyle='#4a0606';g.beginPath();g.arc(9,0,3.2,0,7);g.fill();g.fillStyle='#8a1c1c';g.beginPath();g.arc(9.4,0,1.8,0,7);g.fill();g.fillStyle='#e3d9c6';g.beginPath();g.arc(9.6,.2,.75,0,7);g.fill()}
  else if(o.helmet){const h=[],hd=[];headShapes({role:o.role||'rifle'},q,h,hd,11.4,0);drawShapes(g,h,mode);drawShapes(g,hd,'flat')}
  else drawShapes(g,[sC(11.4,0,4,q.cloth||q.pack)],mode);
  for(const w of o.wounds||[]){if(miss[w.part]||(w.part==='head'&&o.headless))continue;
    if(w.part==='torso'){torsoWound(g,w,1);continue}if(w.part==='head'){if(!w.band)stain(g,12,1.5,w,1);continue}
    const sg=seg[w.part];if(!sg)continue;if(w.band)wrap(g,sg[0],sg[1],sg[2],sg[3],.5,sg[4],w);else stain(g,(sg[0]+sg[2])/2,(sg[1]+sg[3])/2,w,1)}}
// guns: one shared layout per weapon, drawn three ways
const GEO={rifle:{s0:-4.5,b1:8,h1:12.5,bar:16.2,mag:'curve'},smg:{s0:-3,b1:7,h1:8,bar:10.5,mag:'straight',wire:1},shotgun:{s0:-5,b1:5.5,h1:5.5,bar:15,pump:[7.5,11.5]},
  lmg:{s0:-4.5,b1:9.5,h1:12,bar:19,mag:'box',handle:1,t:1.3},marks:{s0:-5.5,b1:8.5,h1:10,bar:19.5,mag:'small',scope:1}};
function gunM(g,k,d){const G=GEO[k]||GEO.rifle,t=G.t||1,bh=1.1*t,sh=[],det=[];
  const c=d==='hybrid'?{st:'#555a4a',bd:'#4a4f50',hg:'#555a4a',br:'#3a3d3c',mg:'#2f3230'}:d==='wood'?{st:'#7a5230',bd:'#4a4e4c',hg:'#7a5230',br:'#3a3d3c',mg:'#34312c'}:d==='scifi'?{st:'#2f363c',bd:'#414a52',hg:'#2a3036',br:'#66717a',mg:'#2a3036'}:{st:'#3d4340',bd:'#5c6460',hg:'#3d4340',br:'#767f7b',mg:'#3d4340'};
  const rr2=d==='chunky'?1:d==='hybrid'?.6:.3;
  if(G.wire)det.push(sL(G.s0,-.9,1,-.9,.7,c.st),sL(G.s0,.9,1,.9,.7,c.st),sL(G.s0,-.9,G.s0,.9,.7,c.st));
  else if(d==='scifi')sh.push(sP([G.s0,-.8*t,1,-bh,1,bh,G.s0+1.2,1.5*t,G.s0,1*t],c.st));
  else if(d==='wood'||d==='hybrid')sh.push(sP([G.s0,-1.1*t,1,-.9*t,1,1*t,G.s0+.6,1.8*t,G.s0,1.6*t],c.st));
  else sh.push(sR(G.s0,-1.2*t,1-G.s0,2.6*t,1.1,c.st));
  sh.push(sP([2.2,bh*.9,3.5,bh*.9,3.1,bh+1.9,2.1,bh+1.9],c.st));
  if(G.mag==='box')sh.push(sR(3,-bh-3.8,4,3.8,.6,'#4f5438'));
  if(G.handle)sh.push(sR(10.3,-4.4,1.3,2.9,.5,c.st));
  sh.push(sR(G.h1,-.45*t,G.bar-G.h1,.9*t,.4,c.br),sR(G.bar-.8,-.7*t,1.3,1.4*t,.3,d==='scifi'?c.bd:c.br));
  if(G.h1>G.b1)sh.push(sR(G.b1,-.95*t,G.h1-G.b1,1.9*t,rr2,c.hg));
  if(d==='scifi'||d==='hybrid')sh.push(sP([1,-bh,G.b1-.8,-bh,G.b1,-bh+.8,G.b1,bh-.8,G.b1-.8,bh,1,bh],c.bd));else sh.push(sR(1,-bh,G.b1-1,2*bh,rr2,c.bd));
  if(G.pump)sh.push(sR(G.pump[0],-1.25,G.pump[1]-G.pump[0],2.5,d==='chunky'?1:.6,d==='scifi'||d==='hybrid'?c.hg:'#6e4b2c'));
  if(G.scope)sh.push(sR(2,-1,6,2,.8,'#1e2224'));
  if(d==='chunky')det.push(sR(1.3,-bh+.3,G.b1-1.6,.6,.3,'rgba(255,255,255,.28)'));
  if(d==='scifi')det.push(sR(1.6,-.25,G.b1-2.6,.5,.2,'#8fe3ea'),sR(G.bar-.6,-.2,.5,.4,.1,'#8fe3ea'));
  if(d==='hybrid'){det.push(sR(1.8,-.2,G.b1-3.2,.4,.2,'rgba(143,227,234,.7)'));if(G.h1>G.b1+2.6)det.push(sL(G.b1+1,-.9*t,G.b1+1,.9*t,.3,'rgba(0,0,0,.35)'),sL(G.b1+2.2,-.9*t,G.b1+2.2,.9*t,.3,'rgba(0,0,0,.35)'))}
  if(d==='wood')det.push(sL(G.s0+.8,-.2,.4,-.4,.25,'rgba(0,0,0,.3)'),sL(G.s0+.8,.7,.4,.5,.25,'rgba(0,0,0,.3)'));
  if(G.scope)det.push(sR(7.4,-.6,.5,1.2,.1,'#7fb0c0'));
  drawShapes(g,sh,d==='chunky'?'comic':'thin',d==='chunky'?.6:.35);drawShapes(g,det,'flat')}
function shade(hex,k){const n=parseInt(hex.slice(1),16);let r=n>>16,gg=n>>8&255,b=n&255;const t=k<0?0:255,a=Math.abs(k);return`rgb(${Math.round(r+(t-r)*a)},${Math.round(gg+(t-gg)*a)},${Math.round(b+(t-b)*a)})`}
function drawRider(p){
  if(isM()){const q=palFor(p.team),h=[],hd=[];drawShapes(ctx,[sRP(scaleP(TORSO,.85),1.4,q.uni)],LOOK.style);ctx.save();ctx.translate(.5,.4);gunPrims(ctx,p.wep.key);ctx.restore();headShapes(p,q,h,hd);drawShapes(ctx,h,LOOK.style);drawShapes(ctx,hd,'flat')}
  else if(LOOK.style==='square'){const pc=TEAMC2[p.team];poly(ctx,[-4.5,-6,2,-6,3.4,-4.4,3.4,4.4,2,6,-4.5,6],pc.uni,OL2,.5);ctx.save();ctx.translate(.5,.4);gunPrims(ctx,p.wep.key);ctx.restore();head2(p,pc)}
  else{P(ctx,[[2,-5,-5.5,8.5,11,3.5,TEAMC[p.team].armor]]);ctx.save();ctx.translate(0,2.4);gunPrims(ctx,p.wep.key);ctx.restore();helmet(p,TEAMC[p.team],.5,0)}}
// vehicles: rugged technical, sci-fi armour, toy
function drawVehM(v){
  const d=LOOK.veh,s=Math.max(1,.6/cam.z),tc=TEAMC[v.team],dead=!v.alive,mode=d==='toy'?'comic':'thin';
  const base=dead?'#2a2622':d==='toy'?(v.team?'#c97a45':'#4f9ea6'):d==='armor'?(v.team?'#4f473d':'#3c4549'):(v.team?'#76684d':'#5c6a5e');
  const dk=shade(base.startsWith('#')?base:'#2a2622',-.3),lt=shade(base.startsWith('#')?base:'#2a2622',.18),acc=dead?'#222':tc.accent,glass=dead?'#151515':'#2d3d47',tire='#161616';
  ctx.save();ctx.translate(v.x,v.y);ctx.scale(s,s);ctx.rotate(v.ang);
  if(selSquad===v){ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,34,0,7);ctx.stroke()}
  const sh=[],det=[];
  if(v.type==='tank'){ctx.fillStyle='rgba(0,0,0,.3)';ctx.fillRect(-25,-16,57,36);
    sh.push(sR(-29,-20,58,6,2,tire),sR(-29,14,58,6,2,tire));for(let x=-27;x<28;x+=3)det.push(sR(x,-20,1.2,6,0,'#2c2d2a'),sR(x,14,1.2,6,0,'#2c2d2a'));
    if(d==='armor')sh.push(sP([-27,-14,21,-14,28,-8,28,8,21,14,-27,14],base));else sh.push(sR(-27,-14,55,28,d==='toy'?8:5,base));
    if(d==='armor')det.push(sR(-24,-12.6,44,1,0,acc),sR(-24,11.6,44,1,0,acc),sP([21,-14,28,-8,28,8,21,14],dk));
    if(d==='tech')det.push(sR(-25,-11,8,22,1.5,dk),sR(-14,9,6,4,1,'#4a4433'),sR(-14,-13,6,4,1,'#4a4433'),sC(16,8,2.2,'rgba(60,45,25,.5)'),sC(-6,-9,3,'rgba(60,45,25,.45)'));
    if(d==='toy')det.push(sR(-25,-12,6,24,2,acc));
    drawShapes(ctx,sh,mode);drawShapes(ctx,det,'flat');
    ctx.rotate(angDiff(v.turret,v.ang));const ts=[],td=[];
    if(d==='armor'){ts.push(sR(9,-1.6,26,3.2,.6,dk),sR(33,-2.6,6,5.2,1,dk),sP([-12,-9,4,-10.5,12,-5,12,5,4,10.5,-12,9,-14,4,-14,-4],base));td.push(sL(-10,-7,6,-8,.8,acc),sL(-10,7,6,8,.8,acc))}
    else if(d==='toy'){ts.push(sR(8,-2.2,24,4.4,2.2,dk),sC(-1,0,10.5,base));td.push(sC(-4,3,3,lt))}
    else{ts.push(sR(8,-1.5,27,3,1,dk),sR(32,-2.2,4,4.4,.8,dk),sE(-1,0,11.5,9.5,base));td.push(sC(-4,3.5,3,dk),sR(-12,-2,4,4,1,'#4a4433'))}
    if(!dead&&d!=='armor')td.push(sR(-11,-6,2,12,.5,acc));
    drawShapes(ctx,ts,mode);drawShapes(ctx,td,'flat')}
  else{const med=v.type==='medic',mc=d==='toy'?'#e8e4da':'#d4cfc2';ctx.fillStyle='rgba(0,0,0,.3)';ctx.fillRect(-23,-9,50,23);
    for(const x of(d==='armor'?[-19,-10,-1,15]:[-16,-7,15]))for(const y of[-13,9])sh.push(d==='toy'?sC(x,y+2,3.2,tire):sR(x-4.5,y,9,d==='tech'?4.6:4,1.2,tire));
    if(d==='armor')sh.push(sP([-26,-11.5,19,-11.5,26,-6,26,6,19,11.5,-26,11.5],med&&!dead?'#c9c4b8':base));
    else sh.push(sR(-26,-11,32,22,d==='toy'?6:2.5,med&&!dead?mc:base),sR(5,-10.5,20,21,d==='toy'?7:4,med&&!dead?mc:base));
    drawShapes(ctx,sh,mode);
    if(med){if(!dead)det.push(sR(-15,-1.8,10,3.6,.4,'#b3221d'),sR(-11.8,-5,3.6,10,.4,'#b3221d'),sR(4,-3.2,1.6,2.8,.3,'#d33'),sR(4,.4,1.6,2.8,.3,'#36c'))}
    else if(d==='armor')det.push(sR(-23,-8.5,24,17,1,dk),sR(-24,-11,40,.9,0,acc),sR(-24,10.1,40,.9,0,acc));
    else{det.push(sR(-24,-9,28,18,1.5,dk));for(let x=-21;x<3;x+=3)det.push(sR(x,-9,.6,18,0,'rgba(0,0,0,.3)'));
      if(d==='tech')det.push(sL(-20,-10,-20,10,1.1,'#2b2b28'),sL(-6,-10,-6,10,1.1,'#2b2b28'),sL(-20,-10,-6,-10,1.1,'#2b2b28'),sL(-20,10,-6,10,1.1,'#2b2b28'),sC(-24,0,3.2,tire),sC(-24,0,1.4,'#444'))}
    det.push(sP([15,-8.5,18.6,-7.6,18.6,7.6,15,8.5],glass));
    if(!dead){det.push(sL(15.6,-5.6,17.8,-1.6,.5,'rgba(200,220,230,.35)'),sR(24.4,-5,1,2,.2,'#e6dfb8'),sR(24.4,3,1,2,.2,'#e6dfb8'));if(d==='tech')det.push(sR(9,-9.6,1.2,19.2,.3,'#d9b24a'));if(!med)det.push(sR(9.5,-2,3,4,.5,acc))}
    drawShapes(ctx,det,'flat');
    if(!dead&&!med&&v.type!=='gun')v.seats.forEach((q,k)=>{const[sx,sy]=SEATS[k%6];ctx.save();ctx.translate(sx,sy);ctx.rotate(angDiff(q.aim,v.ang));ctx.scale(.8,.8);drawRider(q);ctx.restore()})}
  ctx.restore();
  if(v.alive&&v.hp<v.maxhp&&cam.z>.5){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(v.x-18*s,v.y+24*s,36*s,3*s);ctx.fillStyle=v.hp<v.maxhp*.4?'#d9483b':'#c8b46a';ctx.fillRect(v.x-18*s,v.y+24*s,36*s*v.hp/v.maxhp,3*s)}}


function gunH(g,k){const F=dusty('#575c4d'),S=dusty('#4b5051'),B=dusty('#2f3233'),O='#25282a',sh=[],det=[],stock=(x0,len)=>sRP([x0,-1.1,.8,-.9,.8,.9,x0,1.5,x0-.6,.7,x0-.6,-.6],.35,F);
  const hl=(x1,x2,y)=>det.push(sL(x1,y,x2,y,.3,'rgba(255,255,255,.14)')),groove=(x1,x2,y1,y2,step)=>{for(let x=x1;x<=x2;x+=step)det.push(sL(x,y1,x,y2,.3,'rgba(0,0,0,.35)'))};
  if(k==='smg'){sh.push(sRP([-4.2,-1,.8,-.85,.8,.85,-4.2,1.2,-4.7,.6,-4.7,-.5],.35,F),sR(.8,-1.1,7,2.2,.45,S),sR(2,-.7,2.6,1.4,.4,O),sR(7.8,-.95,3,1.9,.4,F),sR(10.8,-.4,2.2,.8,.2,B),sR(12.8,-.55,.9,1.1,.2,B));groove(8.3,10.4,-.6,.6,.6);det.push(sR(2,-.45,.4,.9,.1,'#6f98a6'));hl(1,7.6,-1)}
  else if(k==='shotgun'){sh.push(stock(-5,0),sR(.8,-1.05,4.6,2.1,.4,S),sR(5.4,-.7,10,.75,.2,B),sR(5.4,.1,8.4,.65,.2,'#3d4142'),sR(7.4,-1.15,4.2,2.3,.5,F));groove(7.9,11.2,-.9,.9,.7);det.push(sC(15.1,-.33,.3,'#c9c3a8'));hl(1,5.2,-1)}
  else if(k==='lmg'){sh.push(stock(-4.8,0),sR(.8,-1.6,8.8,3.2,.5,S),sR(3,-5.2,4,3.6,.6,'#4f5438'),sR(10.3,-4.4,1.3,2.9,.5,F),sR(9.6,-.9,4.8,1.8,.4,B),sR(14.4,-.45,4.4,.9,.2,B),sR(18.6,-.8,1.4,1.6,.3,B));
    for(let x=10.2;x<14;x+=1.1)det.push(sC(x,0,.3,'#151616'));det.push(sL(14.6,.6,17.4,.6,.3,'#1d1f1f'),sL(14.6,-.6,17.4,-.6,.3,'#1d1f1f'));hl(1,9.4,-1.5);
    for(let x=3.3;x<7.2;x+=.8)det.push(sR(x,-1.95,.5,.75,.1,'#b8953a'),sR(x+.15,-1.7,.2,.25,0,'#5a4a22'));
    det.push(sL(3,-3.5,7,-3.5,.3,'rgba(0,0,0,.4)'),sR(4.6,-5.6,.9,.5,.1,'#2a2c22'),sL(1.4,-1.1,8.8,-1.1,.25,'rgba(0,0,0,.4)'),sL(1.4,1.1,8.8,1.1,.25,'rgba(0,0,0,.4)'),sR(1.6,-.35,.9,.7,.1,'#1b1d1d'),
      sL(10,.85,15.6,.85,.35,'#2b2e2f'),sC(13.2,0,.55,'#2b2e2f'),sL(13.4,1.25,17.4,1.5,.35,'#26292a'),sL(13.4,-1.25,17.4,-1.5,.35,'#26292a'),sR(17.4,-1,.5,.5,.1,'#1b1d1d'),
      sL(18.8,-.55,19.9,-.55,.2,'rgba(255,255,255,.18)'),sL(18.8,.55,19.9,.55,.2,'rgba(255,255,255,.18)'),sL(19.2,-.8,19.2,.8,.2,'#0c0d0d'))}
  else if(k==='marks'){sh.push(sRP([-6,-1.1,.8,-.9,.8,.9,-6,1.6,-6.6,.8,-6.6,-.6],.35,F),sR(.8,-1,7.6,2,.4,S),sR(1.6,-.95,6.6,1.9,.8,O),sR(8.4,-.33,11.4,.66,.2,B),sR(19.6,-.6,1.2,1.2,.3,B));det.push(sR(1.6,-.55,.4,1.1,.1,'#6f98a6'),sR(7.8,-.55,.4,1.1,.1,'#6f98a6'),sR(-4.6,-1.2,2.4,.5,.2,'#4a4f42'));hl(2,8,-.95)}
  else{sh.push(stock(-5,0),sR(.8,-1.05,7.6,2.1,.4,S),sR(2.2,-.75,3.4,1.5,.5,O),sR(8.4,-1,4.6,2,.5,F),sR(13,-.38,3.4,.76,.2,B),sR(16.2,-.6,1.4,1.2,.3,B));det.push(sR(2.2,-.45,.4,.9,.1,'#6f98a6'));groove(9,12.4,-.75,.75,.7);hl(1,8.2,-1)}
  drawShapes(g,sh,'thin',.35);drawShapes(g,det,'flat');grime(g,k.length*31,14,2,0,-1,5)}
function drawVehH(v){
  const s=Math.max(1,.6/cam.z),c=TEAMC2[v.team],tc=TEAMC[v.team],dead=!v.alive;ctx.save();ctx.translate(v.x,v.y);ctx.scale(s,s);ctx.rotate(v.ang);
  if(selSquad===v){ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,34,0,7);ctx.stroke()}
  const B=dead?'#2a2622':c.veh,BD=dead?'#1d1a17':c.vehD,BL=dead?'#33302b':c.vehL,glass=dead?'#151515':'#2c3c46',acc=dead?'#222':tc.accent,sh=[],det=[];
  const CAB=[7,-10.5,17,-10.5,21,-8.5,25,-6,25,6,21,8.5,17,10.5,7,10.5];
  if(v.type==='tank'){ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.roundRect(-25,-15,57,34,4);ctx.fill();
    sh.push(sR(-29,-20,58,6,1.6,'#1a1b19'),sR(-29,14,58,6,1.6,'#1a1b19'));for(let x=-27;x<28;x+=3)det.push(sR(x,-20,1.3,6,.2,'#2b2c29'),sR(x,14,1.3,6,.2,'#2b2c29'));
    sh.push(sRP([-27,-14,22,-14,28,-9,28,9,22,14,-27,14],2.2,B));det.push(sRP([22,-14,28,-9,28,9,22,14],1.2,BD),sR(-25,-10,9,20,1.4,BD),sR(-24,-13.2,42,.8,0,acc),sR(-24,12.4,42,.8,0,acc),sR(-26,-13.6,46,1,.4,BL));
    drawShapes(ctx,sh,'thin',.6);drawShapes(ctx,det,'flat');ctx.rotate(angDiff(v.turret,v.ang));
    drawShapes(ctx,[sR(10,-1.6,24,3.2,.9,BD),sR(33,-2.5,5,5,.9,BD),sRP([-13,-9.5,6,-9.5,11,-6,11,6,6,9.5,-13,9.5],2,B)],'thin',.6);
    drawShapes(ctx,[sC(-2,0,4.4,BD),sC(-2,0,3.3,BL),sR(-4.4,-1.7,4.8,1.1,.3,BD),sR(-4.4,.6,4.8,1.1,.3,BD),sR(-12,-6,1.6,12,.5,acc),sR(-12,-9,16,1.2,.4,'rgba(255,255,255,.07)')],'flat')}
  else if(v.type==='gun'){ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.roundRect(-23,-10,52,26,4);ctx.fill();
    for(const x of[-15,14])for(const y of[-15,10.6]){sh.push(sR(x-5.2,y,10.4,4.4,1.3,'#141414'));for(let k=-4;k<4.5;k+=1.6)det.push(sR(x+k,y,.6,4.4,0,'#2a2a2a'))}
    sh.push(sRP([-26,-12.5,15,-12.5,27,-9,27,9,15,12.5,-26,12.5],1.8,B));drawShapes(ctx,sh,'thin',.6);
    det.push(sRP([15,-11,25.6,-8,25.6,8,15,11],1,BD),sR(-24.5,-10.5,25,21,1.2,BD),sRP([2,-11,14,-11,14,11,2,11],1,BL),sR(12.2,-9.2,2,18.4,.4,glass),
      sR(-22,-12.5,34,1.7,.3,BD),sR(-22,10.8,34,1.7,.3,BD),sR(-26,-12.5,1.6,25,.4,BD));
    for(let y=-6;y<=6;y+=2)det.push(sL(22.5,y,25,y,.45,'rgba(0,0,0,.35)'));for(const x of[-20,-12,-4,6])det.push(sC(x,-11.6,.45,'rgba(0,0,0,.4)'),sC(x,11.6,.45,'rgba(0,0,0,.4)'));
    if(!dead)det.push(sR(26,-8,1.1,2.6,.3,'#e6dfb8'),sR(26,5.4,1.1,2.6,.3,'#e6dfb8'),sR(17.5,-2,3,4,.5,acc),sL(12.6,-6.5,13.6,-3,.5,'rgba(200,220,230,.35)'));
    drawShapes(ctx,det,'flat')}
  else{const med=v.type==='medic',body=med&&!dead?'#bdb9ac':B;ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.roundRect(-23,-9,50,23,3);ctx.fill();
    for(const x of[-16,-6,15])for(const y of[-14,10]){sh.push(sR(x-4.5,y,9,4,1,'#141414'));for(let k=-3.5;k<4;k+=1.5)det.push(sR(x+k,y,.6,4,0,'#2a2a2a'))}
    sh.push(med?sR(-26,-12,33,24,2,body):sR(-26,-11.5,32,23,2,body),sRP(CAB,1.1,B));drawShapes(ctx,sh,'thin',.6);
    if(med){det.push(sR(-26,-12,33,1.2,0,'#9a3a30'),sR(-26,10.8,33,1.2,0,'#9a3a30'),sL(-15,-12,-15,12,.4,'rgba(0,0,0,.18)'),sL(-4,-12,-4,12,.4,'rgba(0,0,0,.18)'));
      if(!dead)det.push(sR(-13.5,-.8,6,1.6,.2,'#a8302a'),sR(-11.3,-3,1.6,6,.2,'#a8302a'),sR(4.6,-6,1.8,12,.5,'#2a2a2a'),sR(4.8,-5.6,1.4,5,.3,'#c33'),sR(4.8,.6,1.4,5,.3,'#36c'))}
    else{det.push(sR(-24,-9,28,18,1.2,BD));for(let x=-21;x<3;x+=3)det.push(sR(x,-9,.6,18,0,'rgba(0,0,0,.3)'));det.push(sR(-26,-11.5,32,1.2,.4,BL),sR(-24,-11,26,.8,0,acc),sR(-24,10.2,26,.8,0,acc))}
    det.push(sR(8,-8.5,7,17,1.2,BL),sP([15,-8.6,18.6,-7.6,18.6,7.6,15,8.6],glass),sRP([18.6,-7.6,24.4,-5.4,24.4,5.4,18.6,7.6],.6,BD));for(let y=-4;y<=4;y+=2)det.push(sL(20,y,23.4,y,.4,'rgba(0,0,0,.3)'));
    if(!dead)det.push(sL(15.6,-5.6,17.8,-1.6,.5,'rgba(200,220,230,.35)'),sR(24.4,-5,1,2,.3,'#e6dfb8'),sR(24.4,3,1,2,.3,'#e6dfb8'),sR(9.6,-2,3,4,.5,acc));
    drawShapes(ctx,det,'flat');
    if(!dead&&!med&&v.type!=='gun')v.seats.forEach((q,k)=>{const[sx,sy]=SEATS[k%6];ctx.save();ctx.translate(sx,sy);ctx.rotate(angDiff(q.aim,v.ang));ctx.scale(.8,.8);drawRider(q);ctx.restore()})}
  ctx.restore();
  if(v.alive&&v.hp<v.maxhp&&cam.z>.5){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(v.x-18*s,v.y+24*s,36*s,3*s);ctx.fillStyle=v.hp<v.maxhp*.4?'#d9483b':'#c8b46a';ctx.fillRect(v.x-18*s,v.y+24*s,36*s*v.hp/v.maxhp,3*s)}}

// ================= SIM LOOP =================
let secT=0,cmdT=0,spendT=6,ldrT=0;
function update(dt){
  if(gameOver)return;now+=dt;processPaths(3/speed);
  vehCoverTick();needAid.length=0;for(const u of units)if(u.alive&&(u.down||u.wounds.length))needAid.push(u);
  for(const u of units)if(u.alive)updateUnit(u,dt);
  for(let a=0;a<units.length;a++){const u=units[a];if(!u.alive||u.inVeh||u.draggedBy||u.dragging)continue;for(let b=a+1;b<units.length;b++){const v=units[b];if(!v.alive||v.inVeh||v.f!==u.f||v.draggedBy||v.dragging)continue;
    const dx=v.x-u.x;if(dx>14||dx<-14)continue;const dy=v.y-u.y,d2=dx*dx+dy*dy;if(d2>196||d2<.01)continue;const d=Math.sqrt(d2),p=(14-d)*(u.moving&&v.moving?.05:.2);tryMove(u,-dx/d*p,-dy/d*p);tryMove(v,dx/d*p,dy/d*p)}}
  for(const v of vehicles)updateVeh(v,dt);
  updateNades(dt);updateRockets(dt);updateShells(dt);updateCharges();crateTick();tentTick(dt);updateStrikes();updateParticles(dt);
  for(const[k,h]of doorHold)if(h.t<now)doorHold.delete(k);
  secT+=dt;if(secT>=1){secT=0;for(const tm of teams){if(tm.calls)tm.calls=tm.calls.filter(c=>now-c.t<40);tm.points+=INCOME;tm.armor=Math.min(SUPPORT.tank.cost,(tm.armor||0)+(vehicles.some(v=>v.alive&&v.team===tm.id&&v.type==='tank')?0:2));for(const[k,c]of tm.intel)if(now-c.t>30||!c.ref.alive)tm.intel.delete(k)}pointTick();sectorTick();desperationTick();for(const tm of teams)for(const sq of tm.squads)squadTick(sq);
    for(const tm of teams){if(tm.score>=WIN_SCORE)endGame(tm.id,'held the line');if(alive(tm.id)===0&&tm.points<SUPPORT.reinf.cost&&!vehicles.some(v=>v.alive&&v.team===tm.id))endGame(1-tm.id,'wiped out the enemy')}}
  cmdT-=dt;if(cmdT<=0){cmdT=6;aiOrders(1);aiOrders(0);planTick(0);planTick(1);aiTanks(0);aiTanks(1)}
  spendT-=dt;if(spendT<=0){spendT=7;aiSpend(0);aiSpend(1)}
  ldrT-=dt;if(ldrT<=0){ldrT=3;leaderTick()}}
function endGame(w,how){if(gameOver)return;gameOver=true;const b=document.getElementById('banner');b.classList.remove('hidden');
  b.innerHTML=`<div style="color:${w===0?'var(--blue)':'var(--red)'}">${w===0?'VICTORY':'DEFEAT'}</div><small>${teams[w].name} ${how} · ${Math.floor(now/60)}m ${Math.floor(now%60)}s</small><button onclick="location.reload()">NEW BATTLE</button>`}

// ================= RENDER: STATIC LAYERS =================
const MW=W*T,MH=H*T;
function mkC(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
let decal0,decalScale=1;
let seed=12345;const qr=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296;
// fine grain over the art: one pre-made noise tile laid over the existing pixels (reading every pixel back was most of the load time)
let gritC=null;
function grit(c,amt){if(!gritC){gritC=mkC(256,256);const x=gritC.getContext('2d'),im=x.createImageData(256,256),d=im.data;
    for(let i=0;i<d.length;i+=4){const n=qr()-.5,v=n>0?226:22;d[i]=v;d[i+1]=v-3;d[i+2]=v-8;d[i+3]=Math.abs(n)*(n>0?50:110)}x.putImageData(im,0,0)}
  const g=c.getContext('2d');g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=Math.min(1,amt/24);g.globalCompositeOperation='source-atop';g.fillStyle=g.createPattern(gritC,'repeat');g.fillRect(0,0,c.width,c.height);g.restore()}
function scorchG(g,x,y,r){const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(56,46,35,.5)');gr.addColorStop(1,'rgba(56,46,35,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
// draws straight into ~2048px tiles (no single full-map image, which ran a weak PC out of memory on the valley).
// g.at(x,y,r) picks the tiles a stroke can touch; drawing goes only there.
function chunkPainter(chunks,cols,rows,cwW,chW){const st={fillStyle:'#48432f',strokeStyle:'#48432f',lineWidth:1,globalAlpha:1,filter:'none'},stack=[];let act=chunks;
  const sync=c=>{for(const k in st)if(c[k]!==st[k]){c.g[k]=st[k];c[k]=st[k]}};
  const P={at(x,y,r){const i0=clamp(Math.floor((x-r)/cwW),0,cols-1),i1=clamp(Math.floor((x+r)/cwW),0,cols-1),j0=clamp(Math.floor((y-r)/chW),0,rows-1),j1=clamp(Math.floor((y+r)/chW),0,rows-1);act=[];for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)act.push(chunks[j*cols+i])},
    all(){act=chunks},createRadialGradient:(...a)=>chunks[0].g.createRadialGradient(...a),
    save(){stack.push({...st})},restore(){Object.assign(st,stack.pop())}};
  for(const k in st)Object.defineProperty(P,k,{get:()=>st[k],set:v=>{st[k]=v}});
  for(const m of['fillRect','strokeRect','fill','stroke'])P[m]=(...a)=>{for(const c of act){sync(c);c.g[m](...a)}};
  for(const m of['beginPath','moveTo','lineTo','quadraticCurveTo','arc','ellipse','roundRect'])P[m]=(...a)=>{for(const c of act)c.g[m](...a)};
  return P}
function renderGround(){
  const GSG=BIG?1.25:GS,DS=BIG?.5:1,PW=Math.ceil(MW*GSG),PH=Math.ceil(MH*GSG),CS=2048,cols=Math.ceil(PW/CS),rows=Math.ceil(PH/CS);
  decal0=mkC(Math.round(MW*DS),Math.round(MH*DS));groundDX=decal0.getContext('2d');groundDX.scale(DS,DS);decalScale=DS;
  groundChunks=[];for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const w=Math.min(CS,PW-i*CS),h=Math.min(CS,PH-j*CS),c=mkC(w,h),gg=c.getContext('2d');gg.setTransform(GSG,0,0,GSG,-i*CS,-j*CS);groundChunks.push({c,g:gg,x:i*CS/GSG,y:j*CS/GSG,w:w/GSG,h:h/GSG})}
  const g=chunkPainter(groundChunks,cols,rows,CS/GSG,CS/GSG);g.all();g.fillStyle='#48432f';g.fillRect(0,0,MW,MH);
  const gc=['#545032','#3e4230','#5b5240','#463c2f','#4d5536','#3a3a2e','#5a5038'];
  for(let k=0;k<7000*AF;k++){const x=rr(0,MW),y=rr(0,MH),a=rr(8,70),b=rr(8,50);g.at(x,y,a);g.globalAlpha=rr(.15,.4);g.fillStyle=pick(gc);g.beginPath();g.ellipse(x,y,a,b,rr(0,3),0,7);g.fill()}g.globalAlpha=1;
  for(let i=0;i<N;i++){const xx=i%W,yy=Math.floor(i/W),x=xx*T,y=yy*T,gr=ground[i];g.at(x+T/2,y+T/2,T*.75);
    if(gr===1){g.fillStyle='#2a2b2c';g.fillRect(x,y,T,T)}
    else if(gr===2){g.fillStyle='#57544e';g.fillRect(x,y,T,T);g.fillStyle='rgba(20,18,16,.2)';g.fillRect(x,y,T,1);g.fillRect(x,y,1,T);if(rand()<.15)g.fillRect(x+rr(3,12),y,1,T)}
    else if(gr===3){g.fillStyle=(xx+yy)&1?'#64605a':'#5e5a53';g.fillRect(x,y,T,T);g.fillStyle='rgba(20,18,16,.18)';g.fillRect(x,y,T,1);g.fillRect(x,y,1,T);if(rand()<.12){g.fillStyle='rgba(20,18,16,.12)';g.fillRect(x+rr(2,12),y+rr(2,12),rr(2,4),rr(2,4))}}
    else if(gr===4){g.fillStyle=pick(['#3d4a2a','#425030','#394527']);g.fillRect(x,y,T,T)}
    else if(gr===5){g.fillStyle=pick(['#4d4c47','#4a4944','#514f49']);g.fillRect(x,y,T,T);g.fillStyle='rgba(20,18,16,.12)';g.fillRect(x,y,T,1);if(rand()<.08){g.fillStyle='rgba(60,45,30,.25)';g.beginPath();g.ellipse(x+rr(4,12),y+rr(4,12),rr(2,6),rr(1,4),rr(0,3),0,7);g.fill()}}
    else if(gr===6){const band=Math.floor((xx*.7+yy*.3)/3)&1;g.fillStyle=band?'#5a4d33':'#544a30';g.fillRect(x,y,T,T);g.fillStyle='rgba(30,22,12,.35)';for(let s=0;s<T;s+=4)g.fillRect(x,y+s,T,1.5);g.fillStyle='rgba(120,110,60,.3)';for(let s=2;s<T;s+=4)g.fillRect(x+rr(0,8),y+s,rr(3,8),.8)}
    else if(gr===7){g.fillStyle=pick(['#2f3424','#33392a','#2b3021']);g.fillRect(x,y,T,T)}
    else if(gr===8){g.fillStyle=pick(['#5e533c','#625740']);g.fillRect(x,y,T,T);g.fillStyle='rgba(40,32,20,.3)';g.fillRect(x+rr(3,6),y,1.5,T);g.fillRect(x+rr(10,13),y,1.5,T)}
    else if(gr===9){g.fillStyle=pick(['#2c3b3e','#2a383b','#304144']);g.fillRect(x,y,T,T)}
    // kerbs where a road meets anything but water or the square
    if(gr===1){g.fillStyle='rgba(118,112,98,.4)';const nb=d=>{const j=i+d;return j>=0&&j<N&&ground[j]!==1&&ground[j]!==9&&ground[j]!==3};if(nb(-W))g.fillRect(x,y,T,1.5);if(nb(W))g.fillRect(x,y+T-1.5,T,1.5);if(xx>0&&nb(-1))g.fillRect(x,y,1.5,T);if(xx<W-1&&nb(1))g.fillRect(x+T-1.5,y,1.5,T)}}
  for(let i=0;i<N;i++)if(ground[i]===9&&rand()<.25){g.at(tcx(i),tcy(i),T);g.strokeStyle='rgba(160,190,190,.18)';g.lineWidth=1;g.beginPath();g.moveTo(tcx(i)-5,tcy(i));g.quadraticCurveTo(tcx(i),tcy(i)-2,tcx(i)+5,tcy(i));g.stroke()}
  const ofType=t=>{for(let k=0;k<300;k++){const i=ri(0,N-1);if(ground[i]===t)return i}return 0};
  for(let k=0;k<1500*AF;k++){const i=ofType(1);g.at(tcx(i),tcy(i),40);g.fillStyle=rand()<.5?'rgba(20,18,16,.18)':'rgba(210,205,190,.04)';g.fillRect(tcx(i)-rr(5,20),tcy(i)-rr(5,20),rr(10,40),rr(10,40))}
  for(let k=0;k<900*AF;k++){const i=ofType(rand()<.5?4:7);g.at(tcx(i),tcy(i),24);g.fillStyle=pick(['rgba(70,90,40,.45)','rgba(30,40,20,.4)']);g.beginPath();g.arc(tcx(i)+rr(-8,8),tcy(i)+rr(-8,8),rr(4,14),0,7);g.fill()}
  g.lineWidth=1;g.strokeStyle='rgba(16,15,13,.5)';for(let k=0;k<2600*AF;k++){const i=ofType(pick([1,2,3,5]));let x=tcx(i)+rr(-8,8),y=tcy(i)+rr(-8,8);g.at(x,y,56);g.beginPath();g.moveTo(x,y);for(let s=0;s<5;s++){x+=rr(-9,9);y+=rr(-9,9);g.lineTo(x,y)}g.stroke()}
  for(let k=0;k<350*AF;k++){const i=ofType(1);g.at(tcx(i),tcy(i),12);g.fillStyle='rgba(16,15,14,.55)';g.beginPath();g.ellipse(tcx(i),tcy(i),rr(3,9),rr(2,6),rr(0,3),0,7);g.fill()}
  // small things that read up close: pebbles, grass tufts, leaf litter under the trees
  for(let k=0;k<6000*AF;k++){const i=ofType(pick([0,0,4,6,8])),x=tcx(i)+rr(-8,8),y=tcy(i)+rr(-8,8),a=rr(3,9);g.at(x,y,a);g.fillStyle=pick(['rgba(40,32,22,.16)','rgba(96,84,60,.14)','rgba(58,66,38,.16)','rgba(30,26,18,.12)']);g.beginPath();g.ellipse(x,y,a,a*rr(.4,.9),rr(0,3),0,7);g.fill()}
  for(let k=0;k<14000*AF;k++){const i=ofType(pick([0,0,4,8,2])),x=tcx(i)+rr(-8,8),y=tcy(i)+rr(-8,8),r=rr(.9,2.3);g.at(x,y,4);g.fillStyle='rgba(20,18,14,.4)';g.beginPath();g.ellipse(x+.6,y+.7,r,r*.8,0,0,7);g.fill();g.fillStyle=pick(['#7a7060','#6b6252','#857a66','#5e584c']);g.beginPath();g.ellipse(x,y,r,r*.8,rr(0,3),0,7);g.fill()}
  g.lineWidth=1;for(let k=0;k<12000*AF;k++){const i=ofType(pick([4,4,0,0,7,6])),x=tcx(i)+rr(-8,8),y=tcy(i)+rr(-8,8),n=ri(3,6);g.at(x,y,8);g.strokeStyle=pick(['#55623a','#4b5733','#606b40','#3f4a2c','#6b6a3e']);g.beginPath();for(let q=0;q<n;q++){const bx=x+(q-n/2)*1.4;g.moveTo(bx,y);g.lineTo(bx+rr(-2.2,2.2),y-rr(3,6.5))}g.stroke()}
  for(let k=0;k<3000*AF;k++){const i=ofType(7),x=tcx(i)+rr(-8,8),y=tcy(i)+rr(-8,8);g.at(x,y,4);g.fillStyle=pick(['#4a4428','#3a3f26','#56492c','#2e3320']);g.beginPath();g.ellipse(x,y,rr(1,2.4),rr(.6,1.3),rr(0,3),0,7);g.fill()}
  // bridges and embankments: a stone kerb where paving meets the water, with its shadow on the water
  for(let i=0;i<N;i++){const gr=ground[i];if(gr===9||gr===0||gr===4||gr===6||gr===7||gr===8)continue;const x=(i%W)*T,y=Math.floor(i/W)*T;
    for(const[d,ex,ey,ew,eh,sx,sy,sw,sh]of[[-W,0,0,T,3,0,-4,T,4],[W,0,T-3,T,3,0,T,T,4],[-1,0,0,3,T,-4,0,4,T],[1,T-3,0,3,T,T,0,4,T]]){const j=i+d;if(j<0||j>=N||ground[j]!==9||(d===-1&&i%W===0)||(d===1&&i%W===W-1))continue;
      g.at(x+T/2,y+T/2,T*1.5);g.fillStyle='rgba(14,20,22,.45)';g.fillRect(x+sx,y+sy,sw,sh);g.fillStyle='#77726a';g.fillRect(x+ex,y+ey,ew,eh);g.fillStyle='rgba(40,36,30,.5)';g.fillRect(x+ex+(ew>eh?0:ew-1),y+ey+(ew>eh?eh-1:0),ew>eh?ew:1,ew>eh?1:eh)}}
  g.save();g.filter='blur(5px)';g.fillStyle='rgba(14,13,12,.55)';for(const b of buildings)for(const r of b.rects){const o=3+r.fl*4;g.at((r.x+r.w/2)*T+o,(r.y+r.h/2)*T+o,Math.max(r.w,r.h)*T/2+20);g.fillRect(r.x*T+o,r.y*T+o,r.w*T,r.h*T)}
  for(const c of containers){g.at((c.x+c.w/2)*T,(c.y+c.h/2)*T,Math.max(c.w,c.h)*T/2+20);g.fillRect(c.x*T+4,c.y*T+5,c.w*T,c.h*T)}g.restore();
  for(let i=0;i<N;i++){const o=obst[i];if(!o||ringMark[i])continue;const x=(i%W)*T,y=Math.floor(i/W)*T;g.at(x+T/2,y+T/2,T);
    if(o===O_SAND){for(let r=0;r<2;r++)for(let c=0;c<3;c++){g.fillStyle=pick(['#7d7052','#857756','#72674c']);g.beginPath();g.roundRect(x+c*5+(r?2.5:0)-1,y+2+r*6,6.5,5.5,2.5);g.fill();g.strokeStyle='rgba(30,25,15,.7)';g.lineWidth=.8;g.stroke()}}
    else if(o===O_FENCE){const hz=obst[i-1]===O_FENCE||obst[i+1]===O_FENCE;g.strokeStyle='#5a4a35';g.lineWidth=2.2;g.beginPath();if(hz){g.moveTo(x,y+T/2);g.lineTo(x+T,y+T/2+rr(-1,1))}else{g.moveTo(x+T/2,y);g.lineTo(x+T/2+rr(-1,1),y+T)}g.stroke();g.fillStyle='#3b3024';g.fillRect(x+T/2-2,y+T/2-2,4,4)}
    else if(o===O_HEDGE){for(let k=0;k<5;k++){g.fillStyle=pick(['#2c3a22','#34452a','#3a4a2c']);g.beginPath();g.arc(x+rr(2,T-2),y+rr(2,T-2),rr(4,6.5),0,7);g.fill()}}
    else if(o===O_RUBBLE){for(let k=0;k<7;k++){g.fillStyle=pick(['#5e5b55','#4a4743','#6e6a62','#3e3b37']);g.beginPath();const cx=x+rr(2,T-2),cy=y+rr(2,T-2);g.moveTo(cx,cy);for(let s=0;s<4;s++)g.lineTo(cx+rr(-5,5),cy+rr(-5,5));g.fill()}}}
  // the points' sandbag rings: two staggered courses of bags laid along the curve (the tiles underneath stay square for cover and pathing)
  for(const p of points){const R=5*T;g.at(p.x,p.y,R+T);for(const[r0,off]of[[R-3.5,0],[R+3,.5]]){const step=6.4/r0;for(let a=off*step;a<6.283;a+=step){const i=tileOf(p.x+Math.cos(a)*R,p.y+Math.sin(a)*R);if(!ringMark[i]||obst[i]!==O_SAND)continue;
    const x=p.x+Math.cos(a)*r0,y=p.y+Math.sin(a)*r0;g.fillStyle='rgba(22,18,12,.35)';g.beginPath();g.ellipse(x+1.2,y+1.6,3.7,3,a+1.571,0,7);g.fill();
    g.fillStyle=pick(['#7d7052','#857756','#72674c']);g.beginPath();g.ellipse(x,y,3.6,2.9,a+1.571,0,7);g.fill();g.strokeStyle='rgba(30,25,15,.7)';g.lineWidth=.8;g.stroke()}}}
  for(const c of containers){const x=c.x*T,y=c.y*T,w=c.w*T,h=c.h*T;g.at(x+w/2,y+h/2,Math.max(w,h)/2+12);
    if(c.monument){g.fillStyle='#77736a';g.fillRect(x-4,y-4,w+8,h+8);g.fillStyle='#5b5850';g.fillRect(x+3,y+3,w-6,h-6);g.fillStyle='#3e3c37';g.beginPath();g.arc(x+w/2,y+h/2,8,0,7);g.fill();g.fillStyle='#8a867c';g.beginPath();g.arc(x+w/2-2,y+h/2-2,4,0,7);g.fill();continue}
    g.fillStyle=c.col;g.fillRect(x,y,w,h);g.strokeStyle='rgba(16,15,14,.3)';g.lineWidth=1;const hz=c.w>c.h;
    for(let s=3;s<(hz?w:h);s+=4){g.beginPath();if(hz){g.moveTo(x+s,y);g.lineTo(x+s,y+h)}else{g.moveTo(x,y+s);g.lineTo(x+w,y+s)}g.stroke()}
    g.strokeStyle='rgba(16,15,14,.6)';g.lineWidth=2;g.strokeRect(x+1,y+1,w-2,h-2);g.fillStyle='rgba(210,205,190,.08)';g.fillRect(x,y,w,2);
    for(let k=0;k<5;k++){g.fillStyle='rgba(80,35,15,.4)';g.beginPath();g.ellipse(x+rr(0,w),y+rr(0,h),rr(2,8),rr(1,4),rr(0,3),0,7);g.fill()}}
  for(const c of wrecks){const x=c.x*T,y=c.y*T,w=c.w*T,h=c.h*T,hz=c.w>c.h;g.at(x+w/2,y+h/2,Math.max(w,h));scorchG(g,x+w/2,y+h/2,Math.max(w,h)*.8);
    g.fillStyle=c.col;g.beginPath();g.roundRect(x+3,y+3,w-6,h-6,6);g.fill();g.fillStyle='#1c1b1a';if(hz){g.fillRect(x+w*.3,y+5,w*.12,h-10);g.fillRect(x+w*.62,y+5,w*.1,h-10)}else{g.fillRect(x+5,y+h*.3,w-10,h*.12);g.fillRect(x+5,y+h*.62,w-10,h*.1)}
    g.fillStyle='rgba(90,50,25,.5)';for(let k=0;k<6;k++){g.beginPath();g.arc(x+rr(4,w-4),y+rr(4,h-4),rr(1,4),0,7);g.fill()}g.strokeStyle='rgba(16,15,14,.6)';g.lineWidth=1.5;g.beginPath();g.roundRect(x+3,y+3,w-6,h-6,6);g.stroke()}
  for(let i=0;i<N;i++)if(obst[i]===O_TREE){const x=tcx(i),y=tcy(i);g.at(x+3,y+3,24);g.fillStyle='rgba(16,15,12,.35)';g.beginPath();g.ellipse(x+6,y+7,14,12,0,0,7);g.fill();
    for(let k=0;k<7;k++){g.fillStyle=pick(['#2c3a22','#34452a','#3d4f30','#2a3320','#46502e']);g.beginPath();g.arc(x+rr(-7,7),y+rr(-7,7),rr(5,10),0,7);g.fill()}
    g.fillStyle='rgba(120,130,80,.25)';for(let k=0;k<8;k++){g.beginPath();g.arc(x+rr(-8,5),y+rr(-8,5),rr(1,2.5),0,7);g.fill()}}
  groundSmall=mkC(MW/2,MH/2);const gsx=groundSmall.getContext('2d');
  for(const k of groundChunks){grit(k.c,24);gsx.drawImage(k.c,k.x/2,k.y/2,k.w/2,k.h/2);delete k.g}
  decalSmall=mkC(MW/2,MH/2)}
// zoomed out, shrinking the full-detail layers every frame is the expensive part, so keep half-size copies
let groundChunks=[],groundSmall=null,decalSmall=null,decalSmallT=-99;
const ROOFC=[['#5b5f60','#6b6f70'],['#6a4934','#7a5640'],['#3a3a3c','#47474a'],['#55403a','#644c44']];
function renderBuilding(b){
  const X=b.bx*T,Y=b.by*T,BW=b.bw*T,BH=b.bh*T;b.cF=[];b.cD=[];b.xD=[];
  for(let f=0;f<b.floors;f++){const c=mkC(BW*BS,BH*BS),g=c.getContext('2d');b.cF[f]=c;
    g.setTransform(BS,0,0,BS,-X*BS,-Y*BS);g.save();g.beginPath();let any=false;
    for(let yy=b.by;yy<b.by+b.bh;yy++)for(let xx=b.bx;xx<b.bx+b.bw;xx++){const i=yy*W+xx;if(bld[i]===b.id&&cell[f][i]){g.rect(xx*T,yy*T,T,T);any=true}}
    if(!any){g.restore();continue}g.clip();
    g.fillStyle=b.mat?'#55544e':'#4b3a2a';g.fillRect(X,Y,BW,BH);
    if(b.mat){g.strokeStyle='rgba(0,0,0,.18)';g.lineWidth=1;for(let s=0;s<BW;s+=8){g.beginPath();g.moveTo(X+s,Y);g.lineTo(X+s,Y+BH);g.stroke()}for(let s=0;s<BH;s+=8){g.beginPath();g.moveTo(X,Y+s);g.lineTo(X+BW,Y+s);g.stroke()}}
    else for(let s=0;s<BH;s+=4){g.fillStyle=`rgba(${rand()<.5?0:60},${rand()<.5?0:40},0,${rr(.05,.18)})`;g.fillRect(X,Y+s,BW,4);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(X,Y+s,BW,.7)}
    const sp=b.spots[f];for(let k=0;k<sp.length/8;k++){const i=pick(sp),x=(i%W)*T,y=Math.floor(i/W)*T,r=rand();
      if(b.kind==='barn'){g.fillStyle=pick(['#8a7a3a','#7a6a30']);g.fillRect(x+1,y+1,T-2,T-2);continue}
      if(r<.2){g.fillStyle='#3e2f22';g.fillRect(x+1,y+1,T*1.2,T*.9);g.fillStyle='#2b2119';for(const[ox,oy]of[[-3,4],[T*1.2+.5,4]])g.fillRect(x+ox+1,y+oy,3,4)}
      else if(r<.35){g.fillStyle='#636866';g.fillRect(x+1,y+1,T-2,T*1.7);g.fillStyle='#8e8e86';g.fillRect(x+2,y+2,T-4,4)}
      else if(r<.5){g.fillStyle=pick(['#5a2e28','#3b4a52','#5a5030']);g.fillRect(x-2,y-2,T*1.6,T*1.2);g.strokeStyle='rgba(0,0,0,.35)';g.strokeRect(x,y,T*1.6-4,T*1.2-4)}
      else if(r<.65){g.fillStyle='#2a221b';g.fillRect(x,y+T/2-3,T*1.4,6)}
      else{g.fillStyle='rgba(210,200,170,.35)';for(let s=0;s<5;s++)g.fillRect(x+rr(0,T),y+rr(0,T),rr(2,4),rr(2,3))}}
    if(b.ruin)for(let k=0;k<sp.length/4;k++){const i=pick(sp);g.fillStyle=pick(['#5e5b55','#4a4743','#6e6a62']);g.beginPath();const cx=tcx(i)+rr(-6,6),cy=tcy(i)+rr(-6,6);g.moveTo(cx,cy);for(let s=0;s<4;s++)g.lineTo(cx+rr(-5,5),cy+rr(-5,5));g.fill()}
    g.restore();
    // walls are thin lines through tile centres; the outer half of each outside wall tile is cut away so the building isn't padded
    const inB=j=>j>=0&&j<N&&bld[j]===b.id&&cell[f][j]&&cell[f][j]!==C_ROOF;
    g.save();g.globalCompositeOperation='destination-out';
    for(let yy=b.by;yy<b.by+b.bh;yy++)for(let xx=b.bx;xx<b.bx+b.bw;xx++){const i=yy*W+xx;if(bld[i]!==b.id||!isWallish(f,i))continue;const x=xx*T,y=yy*T,h=T/2+3;
      if(!inB(i+1))g.fillRect(x+h,y,T-h,T);if(!inB(i-1))g.fillRect(x,y,T-h,T);if(!inB(i+W))g.fillRect(x,y+h,T,T-h);if(!inB(i-W))g.fillRect(x,y,T,T-h)}
    g.restore();g.lineCap='square';
    for(const pass of[0,1])for(let yy=b.by;yy<b.by+b.bh;yy++)for(let xx=b.bx;xx<b.bx+b.bw;xx++){const i=yy*W+xx;if(bld[i]!==b.id)continue;const c2=cell[f][i];if(c2!==C_WALL&&c2!==C_WIN)continue;const cx=(xx+.5)*T,cy=(yy+.5)*T;
      for(const[d,ex,ey]of[[1,T/2,0],[-1,-T/2,0],[W,0,T/2],[-W,0,-T/2]]){if(!isWallish(f,i+d)||bld[i+d]!==b.id)continue;
        if(pass===0){g.strokeStyle='#1c1a18';g.lineWidth=5}else if(c2===C_WIN){g.strokeStyle='#8fb0b8';g.lineWidth=2.2}else{g.strokeStyle='#4d483f';g.lineWidth=1.2}
        g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+ex,cy+ey);g.stroke()}
      if(pass===0){g.fillStyle='#1c1a18';g.fillRect(cx-2.5,cy-2.5,5,5)}}
    g.lineCap='round';
    for(let yy=b.by;yy<b.by+b.bh;yy++)for(let xx=b.bx;xx<b.bx+b.bw;xx++){const i=yy*W+xx;if(bld[i]!==b.id)continue;const c2=cell[f][i],x=xx*T,y=yy*T;
      if(c2===C_WALL||c2===C_WIN){}
      else if(c2===C_STAIR){g.fillStyle='#3a342d';g.fillRect(x,y,T,T);g.fillStyle='rgba(0,0,0,.45)';for(let s=2;s<T;s+=4)g.fillRect(x+s,y+1,1.5,T-2);g.fillStyle='rgba(255,255,255,.07)';g.fillRect(x,y,T,1)}
      else if(c2===C_DOOR){g.fillStyle='rgba(0,0,0,.25)';g.fillRect(x,y,T,T)}}
    if(b.holes)for(const[hf,i]of b.holes)if(hf===f){const x=(i%W)*T,y=Math.floor(i/W)*T;g.fillStyle='#22201d';g.fillRect(x,y,4,4);g.fillRect(x+T-5,y+T-4,5,4);for(let k=0;k<4;k++){g.fillStyle=pick(['#5e5b55','#4a4743']);g.fillRect(x+rr(0,T-4),y+rr(0,T-4),rr(2,5),rr(2,5))}}
    grit(c,16)}
  const rc=mkC(BW*BS,BH*BS),rg=rc.getContext('2d');b.cR=rc;rg.setTransform(BS,0,0,BS,-X*BS,-Y*BS);const[c0,c1]=ROOFC[b.roof];const pitched=b.kind==='house'||b.kind==='ruin'||b.kind==='barn';
  for(const r of [...b.rects].sort((a,c)=>a.fl-c.fl)){const x=r.x*T,y=r.y*T,w=r.w*T,h=r.h*T,hz=r.w>=r.h,dark=(b.floors-r.fl)*.12;
    if(pitched){if(hz){rg.fillStyle=c1;rg.fillRect(x,y,w,h/2);rg.fillStyle=c0;rg.fillRect(x,y+h/2,w,h/2)}else{rg.fillStyle=c1;rg.fillRect(x,y,w/2,h);rg.fillStyle=c0;rg.fillRect(x+w/2,y,w/2,h)}
      rg.strokeStyle='rgba(0,0,0,.22)';rg.lineWidth=1;for(let s=0;s<(hz?h:w);s+=3){rg.beginPath();if(hz){rg.moveTo(x,y+s);rg.lineTo(x+w,y+s)}else{rg.moveTo(x+s,y);rg.lineTo(x+s,y+h)}rg.stroke()}
      rg.strokeStyle='rgba(20,18,16,.8)';rg.lineWidth=2.5;rg.beginPath();if(hz){rg.moveTo(x+2,y+h/2);rg.lineTo(x+w-2,y+h/2)}else{rg.moveTo(x+w/2,y+2);rg.lineTo(x+w/2,y+h-2)}rg.stroke()}
    else{rg.fillStyle=c0;rg.fillRect(x,y,w,h);for(let s=0;s<(hz?h:w);s+=3){rg.fillStyle=s%6?'rgba(0,0,0,.14)':c1;rg.globalAlpha=s%6?1:.35;if(hz)rg.fillRect(x,y+s,w,1.5);else rg.fillRect(x+s,y,1.5,h)}rg.globalAlpha=1;
      rg.strokeStyle='rgba(0,0,0,.65)';rg.lineWidth=4;rg.strokeRect(x+2,y+2,w-4,h-4);rg.strokeStyle='rgba(255,255,255,.1)';rg.lineWidth=1;rg.strokeRect(x+4.5,y+4.5,w-9,h-9);
      for(let k=0;k<ri(1,3);k++){const vx=x+rr(8,w-20),vy=y+rr(8,h-20),s=rr(7,12);rg.fillStyle='rgba(0,0,0,.4)';rg.fillRect(vx+3,vy+3,s,s);rg.fillStyle='#6d6f6a';rg.fillRect(vx,vy,s,s);rg.strokeStyle='rgba(0,0,0,.5)';rg.strokeRect(vx+2,vy+2,s-4,s-4)}}
    for(let k=0;k<4;k++){rg.fillStyle=rand()<.5?'rgba(110,60,25,.3)':'rgba(0,0,0,.22)';rg.beginPath();rg.ellipse(x+rr(0,w),y+rr(0,h),rr(4,18),rr(3,10),rr(0,3),0,7);rg.fill()}
    rg.fillStyle=`rgba(0,0,0,${dark})`;rg.fillRect(x,y,w,h);rg.strokeStyle='rgba(0,0,0,.6)';rg.lineWidth=1.5;rg.strokeRect(x+.75,y+.75,w-1.5,h-1.5)}
  if(b.hatch!=null){const x=(b.hatch%W)*T,y=Math.floor(b.hatch/W)*T;rg.fillStyle='#2a2a28';rg.fillRect(x+3,y+3,T-6,T-6);rg.strokeStyle='#8a8a80';rg.lineWidth=1;rg.strokeRect(x+3.5,y+3.5,T-7,T-7)}
  if(b.ruin){rg.globalCompositeOperation='destination-out';for(let k=0;k<ri(2,4);k++){const r=pick(b.rects);rg.beginPath();rg.ellipse((r.x+rr(1,r.w-1))*T,(r.y+rr(1,r.h-1))*T,rr(8,22),rr(6,16),rr(0,3),0,7);rg.fill()}rg.globalCompositeOperation='source-over'}
  grit(rc,18)}

// ================= RENDER: FRAME =================
const cv=document.getElementById('c'),ctx=cv.getContext('2d');let cw=0,ch=0,dpr=1,vig=null,grain=null;
const cam={x:MW/2,y:MH*.8,z:1.2};
const minZ=()=>Math.min(cw/MW,ch/MH);
function clampCam(){cam.z=clamp(cam.z,minZ(),3);const hw=cw/2/cam.z,hh=ch/2/cam.z;cam.x=hw*2>=MW?MW/2:clamp(cam.x,hw,MW-hw);cam.y=hh*2>=MH?MH/2:clamp(cam.y,hh,MH-hh)}
function resize(){dpr=Math.max(1,Math.min(2,devicePixelRatio||1,Math.sqrt(4.2e6/(innerWidth*innerHeight))));cw=innerWidth;ch=innerHeight;cv.width=cw*dpr;cv.height=ch*dpr;cv.style.width=cw+'px';cv.style.height=ch+'px';
  vig=mkC(cw,ch);const v=vig.getContext('2d'),gr=v.createRadialGradient(cw/2,ch/2,Math.min(cw,ch)*.35,cw/2,ch/2,Math.max(cw,ch)*.75);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.55)');v.fillStyle=gr;v.fillRect(0,0,cw,ch);clampCam()}
function mkGrain(){const c=mkC(160,160),g=c.getContext('2d'),im=g.createImageData(160,160);for(let i=0;i<im.data.length;i+=4){const v=rand()*255;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255}g.putImageData(im,0,0);grain=ctx.createPattern(c,'repeat')}
const s2w=(sx,sy)=>({x:(sx-cw/2)/cam.z+cam.x,y:(sy-ch/2)/cam.z+cam.y});
function viewFloor(b){if(selBld===b.id&&b.viewF!=null)return b.viewF;if(cam.z<ROOFZ)return -1;const p=bPop[b.id];return p>=b.floors?-1:p<0?0:p}
let bVF=[],bPop=[];
function onRoof(e){const i=tileOf(e.x,e.y);return bld[i]>=0&&e.f>0&&cell[e.f][i]===C_ROOF||(bld[i]>=0&&buildings[bld[i]].roofLv&&e.f===buildings[bld[i]].roofLv)}
function drawable(e){const i=tileOf(e.x,e.y),b=bld[i];if(b<0)return true;if(onRoof(e))return true;const vf=bVF[b];if(vf<0)return false;return e.f===Math.min(vf,tileTop[i])}
function render(){
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#101112';ctx.fillRect(0,0,cw,ch);
  const z=cam.z,shx=shake>.3?rr(-shake,shake):0,shy=shake>.3?rr(-shake,shake):0;shake*=.9;ctx.setTransform(dpr*z,0,0,dpr*z,dpr*(cw/2-cam.x*z+shx),dpr*(ch/2-cam.y*z+shy));
  const vx0=Math.max(0,cam.x-cw/2/z),vy0=Math.max(0,cam.y-ch/2/z),vx1=Math.min(MW,cam.x+cw/2/z),vy1=Math.min(MH,cam.y+ch/2/z),vw=vx1-vx0,vh=vy1-vy0;
  if(vw>0&&vh>0){if(z<.5){if(performance.now()-decalSmallT>2000){decalSmallT=performance.now();const g2=decalSmall.getContext('2d');g2.clearRect(0,0,MW/2,MH/2);g2.drawImage(decal0,0,0,MW/2,MH/2)}
      ctx.drawImage(groundSmall,vx0/2,vy0/2,vw/2,vh/2,vx0,vy0,vw,vh);ctx.drawImage(decalSmall,vx0/2,vy0/2,vw/2,vh/2,vx0,vy0,vw,vh)}
    else{for(const k of groundChunks)if(k.x<vx1&&k.y<vy1&&k.x+k.w>vx0&&k.y+k.h>vy0)ctx.drawImage(k.c,k.x,k.y,k.w,k.h);ctx.drawImage(decal0,vx0*decalScale,vy0*decalScale,vw*decalScale,vh*decalScale,vx0,vy0,vw,vh)}}
  for(const p of points){const col=p.owner===0?TEAMC[0].rgb:p.owner===1?TEAMC[1].rgb:'220,200,120';ctx.strokeStyle=`rgba(${col},.55)`;ctx.lineWidth=2/z;ctx.setLineDash([10/z,8/z]);ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=`rgba(${col},.05)`;ctx.fill();
    if(p.prog){ctx.strokeStyle=`rgba(${p.prog>0?TEAMC[0].rgb:TEAMC[1].rgb},.8)`;ctx.lineWidth=3/z;ctx.beginPath();ctx.arc(p.x,p.y,p.r+3/z,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.abs(p.prog)/100);ctx.stroke()}}
  for(const c of crates){P(ctx,[[2,c.x-7,c.y-7,14,14,1.5,'#4f4a2c']]);ctx.strokeStyle='#a89a52';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(c.x-6,c.y-6);ctx.lineTo(c.x+6,c.y+6);ctx.moveTo(c.x+6,c.y-6);ctx.lineTo(c.x-6,c.y+6);ctx.stroke()}
  bPop=new Array(buildings.length).fill(-1);for(const u of units){if(!u.alive||u.inVeh)continue;const b=bld[tileOf(u.x,u.y)];if(b>=0){if(onRoof(u)){if(bPop[b]<0)bPop[b]=99}else bPop[b]=bPop[b]===99?u.f:Math.max(bPop[b],u.f)}}
  bVF=buildings.map(viewFloor);const inV=(x,y,m=40)=>x>vx0-m&&x<vx1+m&&y>vy0-m&&y<vy1+m;
  for(const b of buildings){const X=b.bx*T,Y=b.by*T,BW=b.bw*T,BH=b.bh*T;if(X>vx1||Y>vy1||X+BW<vx0||Y+BH<vy0)continue;const vf=bVF[b.id];
    if(vf<0){const U=b.used||{};if(b.ruin)for(let f=0;f<b.floors;f++){ctx.drawImage(b.cF[f],X,Y,BW,BH);if(U[f])ctx.drawImage(b.cD[f],X,Y)}ctx.drawImage(b.cR,X,Y,BW,BH);if(b.roofLv&&U[b.roofLv])ctx.drawImage(b.cD[b.roofLv],X,Y);if(b.id===selBld)selOutline(b,z);continue}
    for(let f=0;f<=vf;f++){ctx.drawImage(b.cF[f],X,Y,BW,BH);if(b.used&&b.used[f])ctx.drawImage(b.cD[f],X,Y);
      for(const i of b.doors[f]){if(Math.min(vf,tileTop[i])!==f)continue;const x=(i%W)*T,y=Math.floor(i/W)*T,hz=isWallish(f,i-1)||isWallish(f,i+1);ctx.fillStyle='#7a5634';
        if(!door[f][i]){if(hz)ctx.fillRect(x,y+T/2-1.75,T,3.5);else ctx.fillRect(x+T/2-1.75,y,3.5,T)}else{if(hz)ctx.fillRect(x,y+T/2,4,T*.9);else ctx.fillRect(x+T/2,y,T*.9,4)}}}
    if(b.collapsed)ctx.drawImage(b.cR,X,Y,BW,BH);
    if(b.id===selBld)selOutline(b,z)}
  for(const p of points){ctx.fillStyle='rgba(0,0,0,.6)';const col=p.owner===0?'#3fc1c9':p.owner===1?'#e8742a':'#d8c890';const s=Math.max(1,.8/z);ctx.save();ctx.translate(p.x,p.y-p.r-4*s);ctx.scale(s,s);
    ctx.fillRect(-1,-22,2,22);ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(1,-22);ctx.lineTo(16,-17);ctx.lineTo(1,-12);ctx.fill();ctx.fillStyle='#111';ctx.font='bold 9px Rajdhani';ctx.fillText(p.n,4,-14.5);
    if(z>.5){ctx.fillStyle='rgba(230,226,210,.85)';ctx.font='600 10px Rajdhani';ctx.textAlign='center';ctx.fillText(p.name.toUpperCase(),0,10);ctx.textAlign='left'}ctx.restore()}
  if(overlay){if(terrDirty)drawTerritory();ctx.imageSmoothingEnabled=true;ctx.drawImage(terrC,0,0,W,H,0,0,MW,MH);
    for(const tm of teams)for(const sq of tm.squads){const al=sq.members.filter(m=>m.alive&&!m.inVeh);if(!al.length||!sq.order)continue;let x=0,y=0;for(const m of al){x+=m.x;y+=m.y}x/=al.length;y/=al.length;
      const tx=sq.order.x,ty=sq.order.y;if(hyp(tx-x,ty-y)<6*T)continue;const a=Math.atan2(ty-y,tx-x),ex=tx-Math.cos(a)*3*T,ey=ty-Math.sin(a)*3*T,h=Math.max(14,18/z);
      ctx.strokeStyle=ctx.fillStyle=`rgba(${TEAMC[tm.id].rgb},.8)`;ctx.lineWidth=Math.max(3,4/z);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.stroke();
      ctx.beginPath();ctx.moveTo(ex+Math.cos(a)*h,ey+Math.sin(a)*h);ctx.lineTo(ex+Math.cos(a+2.5)*h,ey+Math.sin(a+2.5)*h);ctx.lineTo(ex+Math.cos(a-2.5)*h,ey+Math.sin(a-2.5)*h);ctx.fill()}}
  for(const c of craters){if(!inV(c.x,c.y,c.S))continue;ctx.globalAlpha=clamp(Math.min(1,(now-c.t0)*3),0,1)*clamp((c.life-(now-c.t0))/40,0,1);ctx.drawImage(c.c,c.x-c.S/2,c.y-c.S/2,c.S,c.S)}ctx.globalAlpha=1;
  for(const st of structs)if(inV(st.x,st.y,30)&&drawable(st))drawStruct(st);
  for(const k of corpses)if(k.spr&&inV(k.x,k.y,40)&&drawable(k))ctx.drawImage(k.spr,k.x-40,k.y-40,80,80);
  for(const u of units){if(!u.alive||u.inVeh||!inV(u.x,u.y)||drawable(u))continue;ctx.fillStyle=`rgba(${TEAMC[u.team].rgb},.6)`;ctx.beginPath();ctx.arc(u.x,u.y,2/z+1.2,0,7);ctx.fill()}
  for(const c of charges)if(inV(c.x,c.y))drawC4(c);
  for(const g of nades){if(!drawable(g)||(cam.z<ZOOM_DOTS&&g.kind==='flash'))continue;ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.arc(g.x+g.z*.15,g.y+g.z*.1,1.6,0,7);ctx.fill();drawNade(ctx,g.x,g.y-g.z*.3,g.kind,g.spin||0,1+g.z*.012)}
  if(showVision&&selUnit&&selUnit.alive&&!selUnit.inVeh&&drawable(selUnit)){const u=selUnit,R=visionR(u),fc=visFace(u),cone=(r,a0,a1,al)=>{ctx.fillStyle=`rgba(255,238,190,${al})`;ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.arc(u.x,u.y,r,a0,a1);ctx.closePath();ctx.fill()};
    cone(R,fc-1,fc+1,.13);cone(R*.6,fc+1,fc+1.9,.06);cone(R*.6,fc-1.9,fc-1,.06);ctx.strokeStyle='rgba(255,238,190,.35)';ctx.lineWidth=1.2/z;ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.arc(u.x,u.y,R,fc-1,fc+1);ctx.closePath();ctx.stroke();ctx.strokeStyle='rgba(255,238,190,.25)';ctx.beginPath();ctx.arc(u.x,u.y,6*T,0,7);ctx.stroke()}
  if(cam.z<ZOOM_DOTS)drawDots(inV);else for(const u of units)if(u.alive&&!u.inVeh&&inV(u.x,u.y)&&drawable(u))drawSoldier(u);
  drawScans();
  for(const v of vehicles)if(inV(v.x,v.y,70))drawVeh(v);
  for(const st of structs)if((st.camo||st.kind==='camo')&&inV(st.x,st.y,30)&&drawable(st))drawCamo(st);
  for(const sm of smokes){const R=smokeR(sm);if(R<2||!inV(sm.x,sm.y,R+40))continue;const age=now-sm.t0;
    for(let k=0;k<9;k++){const a=sm.seed+k*2.39,rr2=R*(k?.55:0)*(.6+.4*Math.sin(sm.seed+k)),px=sm.x+Math.cos(a)*rr2+Math.sin(age*.3+k)*4+age*1.2,py=sm.y+Math.sin(a)*rr2+Math.cos(age*.25+k)*4-age*.6,pr=R*(k?.62:.8);
      const gr=ctx.createRadialGradient(px,py,0,px,py,pr);gr.addColorStop(0,'rgba(150,152,146,.46)');gr.addColorStop(.55,'rgba(132,134,128,.3)');gr.addColorStop(1,'rgba(120,122,116,0)');ctx.fillStyle=gr;ctx.beginPath();ctx.arc(px,py,pr,0,7);ctx.fill()}}
  for(const p of particles){if(!inV(p.x,p.y,20)||(p.f>0&&!drawable(p)))continue;const a=clamp(p.life/p.max,0,1);
    if(p.type===0){ctx.fillStyle='#7a0b0b';const s=p.size*(1+p.z/25);ctx.fillRect(p.x-s/2,p.y-s/2-p.z*.3,s,s)}
    else if(p.type===1){ctx.fillStyle=p.col||'#6a1a1a';const s=p.size*(1+p.z/25);ctx.fillRect(p.x-s/2,p.y-s/2-p.z*.3,s,s*.8)}
    else if(p.type===2){ctx.fillStyle=`rgba(70,70,66,${a*.35})`;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,7);ctx.fill()}
    else if(p.type===3){ctx.fillStyle=`rgba(255,${120+a*100|0},40,${a})`;ctx.beginPath();ctx.arc(p.x,p.y,p.size*a,0,7);ctx.fill()}
    else if(p.type===4){ctx.fillStyle='#4a4741';ctx.fillRect(p.x-p.size/2,p.y-p.size/2-p.z*.3,p.size,p.size)}
    else if(p.type===5){ctx.fillStyle='#b8953a';ctx.fillRect(p.x,p.y-p.z*.3,1.4,1)}
    else if(p.type===8){ctx.fillStyle='#2c2f2d';ctx.fillRect(p.x-.9,p.y-1.6-p.z*.3,1.8,3.2)}
    else if(p.type===7){ctx.fillStyle=`rgba(160,150,130,${a*.6})`;ctx.beginPath();ctx.arc(p.x,p.y,p.size*(1.6-a),0,7);ctx.fill()}}
  ctx.lineCap='round';for(const t of tracers){if(!inV(t.x0,t.y0,0)&&!inV(t.x1,t.y1,0))continue;ctx.strokeStyle=`rgba(255,225,150,${t.life/.07*.85})`;ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(t.x0,t.y0);ctx.lineTo(t.x1,t.y1);ctx.stroke()}
  for(const m of muzzles){ctx.fillStyle='rgba(255,220,120,.95)';ctx.beginPath();const s=m.big?14:5;ctx.moveTo(m.x+Math.cos(m.a)*s*1.6,m.y+Math.sin(m.a)*s*1.6);ctx.lineTo(m.x+Math.cos(m.a+1.6)*s*.5,m.y+Math.sin(m.a+1.6)*s*.5);ctx.lineTo(m.x+Math.cos(m.a-1.6)*s*.5,m.y+Math.sin(m.a-1.6)*s*.5);ctx.fill()}
  for(const r of rockets){ctx.fillStyle='#ddd';ctx.beginPath();ctx.arc(r.x,r.y,2.5,0,7);ctx.fill();ctx.fillStyle='rgba(255,180,60,.9)';ctx.beginPath();ctx.arc(r.x-Math.cos(r.a)*4,r.y-Math.sin(r.a)*4,2.5,0,7);ctx.fill()}
  for(const s of shells){ctx.strokeStyle='rgba(255,230,170,.9)';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x-(s.tx-s.x0)*.04,s.y-(s.ty-s.y0)*.04);ctx.stroke()}
  for(const b of booms){if(!inV(b.x,b.y,b.r))continue;const p=b.t/b.max;
    if(b.flash&&cam.z<ZOOM_DOTS)continue;
    if(b.flash){ctx.fillStyle=`rgba(255,255,250,${(1-p)*.85})`;ctx.beginPath();ctx.arc(b.x,b.y,b.r*(.3+p*.7),0,7);ctx.fill();continue}
    const gr=ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,b.r);gr.addColorStop(0,`rgba(255,240,200,${(1-p)})`);gr.addColorStop(.35,`rgba(255,140,40,${(1-p)*.85})`);gr.addColorStop(1,'rgba(120,40,10,0)');ctx.fillStyle=gr;ctx.beginPath();ctx.arc(b.x,b.y,b.r*(.6+p*.6),0,7);ctx.fill();
    ctx.strokeStyle=`rgba(255,230,190,${(1-p)*.5})`;ctx.lineWidth=2/z;ctx.beginPath();ctx.arc(b.x,b.y,b.r*(.5+p*1.4),0,7);ctx.stroke()}
  for(const d of drops){const p=clamp((d.t-now)/3,0,1);ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.arc(d.x+p*30,d.y+p*30,8,0,7);ctx.fill();ctx.fillStyle='rgba(210,200,170,.8)';ctx.beginPath();ctx.arc(d.x+p*20,d.y-p*60,8+p*12,Math.PI,0);ctx.fill();ctx.fillStyle='#4f4a2c';ctx.fillRect(d.x+p*20-6,d.y-p*60,12,12)}
  for(const pl of planes){const p=(now-pl.t0)/pl.dur;if(p<0||p>1)continue;const x=pl.x0+(pl.x1-pl.x0)*p,y=pl.y0+(pl.y1-pl.y0)*p,a=Math.atan2(pl.y1-pl.y0,pl.x1-pl.x0);
    const sc=pl.bomber?1.7:1;ctx.save();ctx.translate(x+40,y+50);ctx.rotate(a);ctx.scale(sc,sc);ctx.fillStyle='rgba(20,18,14,.3)';jet(ctx);ctx.restore();ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.scale(sc,sc);ctx.fillStyle=pl.bomber?'#4a4f4c':'#3a3f42';jet(ctx);ctx.restore()}
  for(const w of airWarn)if(w.team===0){const a=Math.atan2(w.y1-w.y0,w.x1-w.x0),L=hyp(w.x1-w.x0,w.y1-w.y0),hw=4*T,bl=(Math.sin(now*8)+1)/2;ctx.save();ctx.translate(w.x0,w.y0);ctx.rotate(a);
    ctx.fillStyle=`rgba(224,176,64,${.08+bl*.06})`;ctx.fillRect(-hw,-hw,L+hw*2,hw*2);ctx.strokeStyle='rgba(224,176,64,.7)';ctx.lineWidth=1.6/z;ctx.setLineDash([10/z,7/z]);ctx.strokeRect(-hw,-hw,L+hw*2,hw*2);ctx.setLineDash([]);
    ctx.fillStyle='rgba(224,176,64,.8)';for(let k=0;k<3;k++){const x=L*(k+.5)/3;ctx.beginPath();ctx.moveTo(x+12,0);ctx.lineTo(x-6,-9);ctx.lineTo(x-6,9);ctx.fill()}
    ctx.restore();ctx.font=`700 ${Math.max(12,14/z)}px Rajdhani`;ctx.textAlign='center';ctx.fillText('DANGER CLOSE',(w.x0+w.x1)/2,Math.min(w.y0,w.y1)-hw-6/z);ctx.textAlign='left'}
  if(ctrl&&ctrl.alive){const w=s2w(mouse.sx,mouse.sy),u=ctrl,a=u.down?u.gunAng:u.aim,r=7/z+Math.min(14,(u.moving?6:0)+u.stress*.05)/z;ctx.strokeStyle='rgba(255,255,255,.12)';ctx.lineWidth=1/z;ctx.beginPath();ctx.moveTo(u.x+Math.cos(a)*20,u.y+Math.sin(a)*20);ctx.lineTo(w.x,w.y);ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=1.4/z;ctx.beginPath();for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){ctx.moveTo(w.x+dx*r,w.y+dy*r);ctx.lineTo(w.x+dx*(r+6/z),w.y+dy*(r+6/z))}ctx.stroke();ctx.beginPath();ctx.arc(w.x,w.y,1.2/z,0,7);ctx.fill()}
  for(const s of strikes)if(s.team===0&&s.warn){ctx.strokeStyle='rgba(224,176,64,.5)';ctx.lineWidth=1.5/z;ctx.beginPath();ctx.arc(s.warn.x,s.warn.y,s.warn.r,0,7);ctx.stroke()}
  if(selSquad&&!selSquad.type&&selSquad.order){const o=selSquad.order,l=selSquad.leader;ctx.strokeStyle='rgba(63,193,201,.6)';ctx.lineWidth=1.2/z;ctx.setLineDash([6/z,6/z]);if(l&&l.alive){ctx.beginPath();ctx.moveTo(l.x,l.y);ctx.lineTo(o.x,o.y);ctx.stroke()}ctx.setLineDash([]);
    if(o.type==='clear'){const b=buildings[o.bld];for(const r of b.rects)ctx.strokeRect(r.x*T-2,r.y*T-2,r.w*T+4,r.h*T+4)}else{ctx.beginPath();ctx.arc(o.x,o.y,10/z+4,0,7);ctx.stroke()}}
  if(selSquad&&selSquad.type&&selSquad.alive&&selSquad.dest!=null){ctx.strokeStyle='rgba(63,193,201,.6)';ctx.lineWidth=1.2/z;ctx.setLineDash([6/z,6/z]);ctx.beginPath();ctx.moveTo(selSquad.x,selSquad.y);ctx.lineTo(tcx(selSquad.dest),tcy(selSquad.dest));ctx.stroke();ctx.setLineDash([])}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  // hit flash and low-health edge while you're playing someone
  if(ctrl&&ctrl.alive){const ht=now-(ctrl.lastHit??-99),lo=ctrl.hp<ctrl.maxHp*.35?(.25+.12*Math.sin(now*5)):0,a=Math.max(ht<.5?(.5-ht)*.9:0,lo);
    if(a>.01){const gr=ctx.createRadialGradient(cw/2,ch/2,Math.min(cw,ch)*.3,cw/2,ch/2,Math.max(cw,ch)*.7);gr.addColorStop(0,'rgba(120,14,10,0)');gr.addColorStop(1,`rgba(120,14,10,${a})`);ctx.fillStyle=gr;ctx.fillRect(0,0,cw,ch)}}
  const sx=u=>(u.x-cam.x)*z+cw/2,sy=u=>(u.y-cam.y)*z+ch/2;
  if(z>.9){ctx.font='700 9px Rajdhani';ctx.textAlign='center';for(const u of units){if(!u.alive||u.inVeh||!BADGE[u.role]||!inV(u.x,u.y)||!drawable(u))continue;const x=sx(u),y=sy(u)+13*Math.max(z*.9,1);if(x<0||y<0||x>cw||y>ch)continue;
    const t=BADGE[u.role],w=ctx.measureText(t).width+5;ctx.fillStyle='rgba(10,12,12,.75)';ctx.fillRect(x-w/2,y-5,w,10);ctx.fillStyle=u.role==='medic'?'#b0201c':u.team?'#f0a070':'#9be3e7';ctx.fillText(t,x,y+3)}ctx.textAlign='left'}
  if(z>.6){ctx.font='600 12px Rajdhani';ctx.textAlign='center';for(const u of units){if(!u.alive||!u.bark||u.inVeh||!inV(u.x,u.y)||!drawable(u))continue;const x=sx(u),y=sy(u)-18-8*z;if(x<0||y<0||x>cw||y>ch)continue;
    ctx.globalAlpha=Math.min(1,u.bark.life*2);const rd=u.bark.radio,tw=ctx.measureText(u.bark.t).width,w=tw+8+(rd?13:0);ctx.fillStyle=rd?'rgba(22,30,30,.82)':'rgba(14,16,15,.7)';ctx.fillRect(x-w/2,y-9,w,14);
    // radio callouts get a little handset icon
    if(rd){const ix=x-w/2+4;ctx.fillStyle=u.team?'#f0a070':'#9be3e7';ctx.fillRect(ix,y-5,5,8);ctx.fillRect(ix+3.5,y-8.5,1.2,4);ctx.fillStyle='rgba(22,30,30,.9)';ctx.fillRect(ix+1,y-3.5,3,2);ctx.strokeStyle=u.team?'#f0a070':'#9be3e7';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(ix+6,y-6,2.5,-.9,.9);ctx.stroke()}
    ctx.fillStyle=u.team?'#f0a070':'#9be3e7';ctx.fillText(u.bark.t,x+(rd?6.5:0),y+2)}ctx.globalAlpha=1;ctx.textAlign='left'}
  ctx.drawImage(vig,0,0,cw,ch);}
function selOutline(b,z){ctx.strokeStyle='rgba(140,215,235,.95)';ctx.lineWidth=2.2/z;for(const r of b.rects)ctx.strokeRect(r.x*T,r.y*T,r.w*T,r.h*T)}
function jet(c){c.beginPath();c.moveTo(26,0);c.lineTo(-6,-4);c.lineTo(-10,-22);c.lineTo(-16,-22);c.lineTo(-14,-4);c.lineTo(-24,-3);c.lineTo(-28,-10);c.lineTo(-30,-10);c.lineTo(-28,0);c.lineTo(-30,10);c.lineTo(-28,10);c.lineTo(-24,3);c.lineTo(-14,4);c.lineTo(-16,22);c.lineTo(-10,22);c.lineTo(-6,4);c.closePath();c.fill()}
const SEATS=[[-17,-6],[-10,-6],[-3,-6],[-17,6],[-10,6],[-3,6]];
function drawTurret(v){const s=Math.max(1,.6/cam.z),dead=!v.alive;ctx.save();ctx.translate(v.x,v.y);ctx.scale(s,s);ctx.rotate(v.ang);
  const bag=['#7d7052','#857756','#72674c'];for(let k=0;k<9;k++){const a=-1.75+k*.44+(dead?((k*37%10)/10-.5)*.4:0),r=dead?9+(k*53%10)/4:9.5;ctx.save();ctx.rotate(a);ctx.translate(r,0);drawShapes(ctx,[sR(-2.2,-3.4,4.4,6.8,1.8,bag[k%3])],'thin',.45);ctx.restore()}
  ctx.rotate(angDiff(v.turret??v.ang,v.ang));
  if(dead)drawShapes(ctx,[sR(-1,-1,6,2,.4,'#1c1d1b'),sR(4,0,5,1.2,.3,'#2b2e2c')],'thin',.4);
  else drawShapes(ctx,[sL(-2,0,-5,-3.4,.7,'#2b2e2c'),sL(-2,0,-5,3.4,.7,'#2b2e2c'),sR(-3,-1.7,6.5,3.4,.6,'#34383a'),sR(2.5,-.7,13,1.4,.3,'#2b2e2c'),sR(14.5,-1,2.4,2,.4,'#1c1e1d'),sR(-.4,1.7,3,2.4,.5,'#4f5438')],'thin',.4);
  ctx.restore()}
function drawVeh(v){if(v.type==='turret')return drawTurret(v);drawVehBase(v);if(v.type==='gun')drawGunTop(v)}
// ring mount, wrap-around gun shield, MG and gunner; wrecked gun is just a stub
function drawGunTop(v){const s=Math.max(1,.6/cam.z),dead=!v.alive,c=TEAMC2[v.team],BD=dead?'#1d1a17':c.vehD,BL=dead?'#33302b':c.vehL,gun=!v.gunDead&&!dead;
  ctx.save();ctx.translate(v.x,v.y);ctx.scale(s,s);ctx.rotate(v.ang);ctx.translate(-7,0);drawShapes(ctx,[sC(0,0,6.4,'#1c1d1b')],'thin',.5);ctx.rotate(angDiff(v.turret??v.ang,v.ang));
  const sh=[];if(gun)sh.push(sR(2,-.75,16,1.5,.3,'#2b2e2c'),sR(17,-1.1,2.6,2.2,.4,'#1c1e1d'),sR(.5,-2.6,5.5,5.2,.8,'#34383a'),sR(2.2,2.6,3,2.4,.5,'#4f5438'));else sh.push(sR(2,-.75,5,1.5,.3,'#151615'));
  sh.push(sRP([5,-7.4,7.6,-7.4,7.6,7.4,5,7.4],.5,BD),sRP([5,-7.4,-.6,-9.8,-2.2,-8.3,3.6,-5.6],.4,BD),sRP([5,7.4,-.6,9.8,-2.2,8.3,3.6,5.6],.4,BD));drawShapes(ctx,sh,'thin',.45);
  drawShapes(ctx,[sR(5.4,-7,1.4,14,.3,BL)],'flat');
  if(gun){const tc=TEAMC[v.team];drawShapes(ctx,[sRP([-5.2,-4.8,-.5,-5.4,-.5,5.4,-5.2,4.8],1.2,'#3a3f38'),sC(-2.2,0,3.4,tc.helm||'#4a5040'),sR(-4.6,-2.2,1.4,4.4,.4,'rgba(0,0,0,.35)')],'thin',.4)}
  ctx.restore()}
function drawVehBase(v){if(LOOK.veh==='square')return drawVeh2(v);if(LOOK.veh==='hybrid')return drawVehH(v);if(LOOK.veh!=='classic')return drawVehM(v);
  const s=Math.max(1,.6/cam.z),c=TEAMC[v.team];ctx.save();ctx.translate(v.x,v.y);ctx.scale(s,s);ctx.rotate(v.ang);
  if(selSquad===v){ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(0,0,34,0,7);ctx.stroke()}
  const dead=!v.alive;
  if(v.type==='tank'){ctx.scale(1.25,1.25);ctx.fillStyle='rgba(0,0,0,.4)';ctx.fillRect(-20,-11,46,28);ctx.fillStyle='#1b1b19';ctx.fillRect(-22,-14,44,6);ctx.fillRect(-22,8,44,6);
    ctx.fillStyle='#2a2a27';for(let x=-21;x<22;x+=4){ctx.fillRect(x,-14,2,6);ctx.fillRect(x,8,2,6)}
    P(ctx,[[2,-19,-9,38,18,2,dead?'#272420':c.veh]]);ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(-19,-9,6,18);if(!dead){ctx.fillStyle=c.accent;ctx.fillRect(-17,-8,3,16)}
    ctx.rotate(angDiff(v.turret,v.ang));P(ctx,[[0,4,0,30,0,4,dead?'#1d1d1b':'#2f3530'],[1,0,0,8.5,dead?'#2a2622':c.veh]]);ctx.fillStyle='rgba(255,255,255,.1)';ctx.beginPath();ctx.arc(-2,-2,3,0,7);ctx.fill()}
  else{const med=v.type==='medic',body=dead?'#272420':med?'#b9b4a6':c.veh;
    ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(-21,-9,48,24);
    ctx.fillStyle='#121212';for(const x of[-16,-6,15])for(const y of[-14,10])ctx.fillRect(x-4,y,8,4);
    P(ctx,[[2,8,-11,16,22,4,body]]);ctx.fillStyle=dead?'#111':'#24303a';ctx.fillRect(17,-9,3,18);ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(9,-10,7,20);
    P(ctx,[[2,-24,-12,31,24,2,body]]);
    if(med){ctx.fillStyle='rgba(0,0,0,.12)';ctx.fillRect(-24,-12,31,3);if(!dead){ctx.fillStyle='#b0201c';ctx.fillRect(-13,-2,10,4);ctx.fillRect(-10,-5,4,10)}}
    else{ctx.fillStyle=dead?'#161412':'#2b2925';ctx.fillRect(-22,-9.5,27,19);ctx.fillStyle=dead?'#1e1c19':'#3e3a32';ctx.fillRect(-22,-9.5,27,2.5);ctx.fillRect(-22,7,27,2.5);
      if(!dead&&v.type!=='gun')v.seats.forEach((p,k)=>{const[sx,sy]=SEATS[k%6],pc=TEAMC[p.team];ctx.save();ctx.translate(sx,sy);ctx.rotate(angDiff(p.aim,v.ang));ctx.scale(.85,.85);P(ctx,[[2,-5,-5.5,8.5,11,3.5,pc.armor]]);ctx.save();ctx.translate(0,2.4);gunPrims(ctx,p.wep.key);ctx.restore();helmet(p,pc,.5,0);ctx.restore()})}
    if(!dead){ctx.fillStyle=c.accent;ctx.fillRect(10,-10.5,3,3)}}
  ctx.restore();
  if(v.alive&&v.hp<v.maxhp&&cam.z>.5){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(v.x-18*s,v.y+24*s,36*s,3*s);ctx.fillStyle=v.hp<v.maxhp*.4?'#d9483b':'#c8b46a';ctx.fillRect(v.x-18*s,v.y+24*s,36*s*v.hp/v.maxhp,3*s)}}

// ================= UI =================
const $=id=>document.getElementById(id);
function setHTML(el,h){if(el._h!==h){el._h=h;el.innerHTML=h}}
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const bName=b=>b.name||({house:'House',shop:'Building',warehouse:'Warehouse',ruin:'Ruined house',shed:'Shed',barn:'Barn',church:'Chapel'}[b.kind]||'Building');
document.querySelectorAll('#spd button').forEach(b=>b.onclick=()=>setSpeed(+b.dataset.sp));
function setSpeed(s){speed=s;document.querySelectorAll('#spd button').forEach(b=>b.classList.toggle('on',+b.dataset.sp===s))}
$('sndB').onclick=()=>{if(!AC)initAudio();else muted=!muted;updSnd()};
// settings panel: sound on/off and the selected soldier's vision cone (off by default)
{const sb=document.getElementById('setB'),sp=document.getElementById('settings'),vb=document.getElementById('visB');
 if(sb)sb.onclick=()=>{sp.classList.toggle('hidden');sb.classList.toggle('on',!sp.classList.contains('hidden'))};
 const mb=document.getElementById('mapB');if(mb){mb.textContent=BIG?'MAP: ASHFORD VALLEY':'MAP: CLASSIC ASHFORD';mb.onclick=()=>{try{localStorage.setItem('ashMap',BIG?'classic':'valley')}catch(e){}location.href=location.pathname}}
 if(vb)vb.onclick=()=>{showVision=!showVision;vb.textContent=showVision?'VISION CONE ON':'VISION CONE OFF';vb.classList.toggle('on',showVision)}}
function setUI(on){document.body.classList.toggle('noui',!on);$('showUI').classList.toggle('hidden',on)}
$('hideB').onclick=()=>setUI(false);
$('ovB').onclick=()=>{overlay=!overlay;$('ovB').classList.toggle('on',overlay)};$('showUI').onclick=()=>setUI(true);
const SUPN={gun:'Gun truck',reinf:'Reinforcements',reinfAT:'Reinforcements (anti-armour)',supply:'Supply drop',medevac:'Medevac truck',mortar:'Mortars',air:'Airstrike',tank:'Tank'};
function statsTick(){const el=document.getElementById('stats');if(!el||el.classList.contains('hidden'))return;
  const info=t=>{const us=units.filter(u=>u.alive&&u.team===t);return{tm:teams[t],us,n:us.length,rc:r=>us.filter(u=>u.role===r).length,vc:k=>vehicles.filter(v=>v.alive&&v.team===t&&v.type===k).length,
    sec:sectors.filter(q=>q.owner===t).length,pt:points.filter(q=>q.owner===t).length}},I=[info(0),info(1)];
  const tug=(label,a,b)=>{const pa=a+b?a/(a+b)*100:50;return`<div class="tug"><div class="tl"><b class="bl">${a}</b><span>${label}</span><b class="rd">${b}</b></div><div class="tb"><i class="bl" style="width:${pa}%"></i><i class="rd" style="width:${100-pa}%"></i></div></div>`};
  const mm=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
  let h=`<div class="hd">BATTLE STATS <small>press I to close</small></div>`;
  h+=`<div class="sec">WHO'S WINNING</div>`+tug('soldiers alive',I[0].n,I[1].n)+tug('territory',I[0].sec,I[1].sec)+tug('capture points',I[0].pt,I[1].pt)+tug('kills',I[0].tm.kills,I[1].tm.kills);
  for(const x of I){const tm=x.tm,t=tm.id,w=wantSpend(t)[0],enemyTank=vehicles.some(v=>v.alive&&v.team!==t&&v.type==='tank');
    h+=`<div class="card ${t?'rd':'bl'}"><div class="ch"><b>${tm.name}</b>${desperation(t)>.5?'<em class="desp">DESPERATE</em>':''}<span>${x.n} / ${tm.cap} soldiers</span></div>`;
    if(w){const c=SUPPORT[w.type].cost,have=budget(tm,w.type),pc=Math.min(100,have/c*100),rate=INCOME+(w.type==='tank'?2:0),ready=have>=c;
      h+=`<div class="nx">Next buy: <b>${SUPN[w.at?'reinfAT':w.type]}</b> ${ready?'<em class="ok">READY</em>':`<small>~${Math.ceil((c-have)/rate)}s</small>`}</div>
<div class="meter${ready?' full':''}"><i style="width:${pc}%"></i><span>${Math.floor(have)} / ${c} supply</span></div><div class="why">${w.why}</div>`}
    else h+=`<div class="nx">Next buy: <small>nothing needed — saving supply (${Math.floor(tm.points)})</small></div>`;
    {const items=[['reinf','Reinforcements'],['gun','Gun truck'],['tank','Tank'],['supply','Supply drop'],['medevac','Medevac'],['mortar','Mortars'],['air','Airstrike']];
     h+=`<div class="shop">`+items.map(([k,n])=>{const ty=k==='reinfAT'?'reinf':k,c=SUPPORT[ty].cost,ok=budget(tm,ty)>=c,nx=w&&w.type===k;return`<span class="item${ok?' ok':''}${nx?' nx':''}">${n} <b>${c}</b></span>`}).join('')+`</div>`}
    const chip=(lab,n,warn)=>`<span class="chip${n?'':' zero'}${warn?' warn':''}">${lab} <b>${n}</b></span>`,at=atCount(t);
    h+=`<div class="chips">${chip('Anti-tank',at,enemyTank&&at<2)}${chip('Medic',x.rc('medic'))}${chip('Sniper',x.rc('marks'))}${chip('MG',x.rc('lmg'))}${chip('Breacher',x.rc('shotgun'))}${chip('Engineer',x.rc('eng'))}</div>
<div class="chips">${chip('Tank',x.vc('tank'))}${chip('Gun truck',x.vc('gun'))}${chip('MG nest',x.vc('turret'))}${chip('Tent',structs.filter(q=>q.kind==='tent'&&q.team===t).length)}${chip('Truck',x.vc('jeep'))}${chip('Medevac',x.vc('medic'))}${chip('Wounded',x.us.filter(u=>u.down).length)}</div>`;
    const rb=tm.buys.slice(-3).reverse();h+=`<div class="buys">${rb.length?'Recently bought: '+rb.map(q=>`${SUPN[q.k]} <small>${mm(q.t)}</small>`).join(' · '):'Nothing bought yet'}</div></div>`}
  el.innerHTML=h}
{const b=document.getElementById('statsB');if(b)b.onclick=()=>{document.getElementById('stats').classList.toggle('hidden');b.classList.toggle('on');uiT=0}}
$('side').addEventListener('mousedown',e=>{if(e.target.id==='playB'&&selUnit){e.stopPropagation();takeControl(selUnit)}});
$('helpB').onclick=()=>$('help').classList.toggle('hidden');
$('pts').onclick=e=>{const p=e.target.closest('.pt');if(!p)return;const P=points[+p.dataset.k];cam.x=P.x;cam.y=P.y;clampCam()};
let sqOpen=false;$('sqTab').onclick=()=>{sqOpen=!sqOpen;$('left').classList.toggle('hidden',!sqOpen);$('sqTab').textContent=sqOpen?'SQUADS ▾':'SQUADS ▸';uiT=0};
$('sqList').onclick=e=>{const r=e.target.closest('.sq');if(!r)return;const k=r.dataset.k;selBldClear();if(k[0]==='v'){selSquad=vehicles.find(v=>v.id===+k.slice(1));selUnit=null;if(selSquad){cam.x=selSquad.x;cam.y=selSquad.y}}else{selSquad=teams[0].squads[+k];const l=selSquad.leader||selSquad.members.find(m=>m.alive);if(l){cam.x=l.x;cam.y=l.y;selUnit=l}}clampCam();uiT=0};
$('side').onclick=e=>{const b=e.target.closest('[data-fl]');if(!b||selBld==null)return;buildings[selBld].viewF=+b.dataset.fl;uiT=0};
function selBldClear(){if(selBld!=null)buildings[selBld].viewF=null;selBld=null}
let uiT=0;
function stressLabel(u){return u.panicT>0?(u.panicKind==='flee'?'PANICKING — FLEEING':'PANICKING — FROZEN'):u.stress>85?'Breaking':u.stress>65?'Shaken':u.stress>35?'Tense':'Calm'}
function condition(u){if(u.down)return u.down===2?'DOWN — can only be dragged':'DOWN — sitting up, can still shoot';if(u.recoverT>0)return'Recovering after being revived';if(!u.wounds.length)return u.hp<100?'Bruised':'Unhurt';const o=openW(u),b=u.wounds.filter(w=>w.band);let s=[];
  if(o.length)s.push(`Bleeding — ${[...new Set(o.map(w=>PARTN[w.part]))].join(', ')}`);if(b.length)s.push(`Bandaged ${[...new Set(b.map(w=>PARTN[w.part]))].join(', ')}`);return s.join(' · ')}
function uiTick(dt){uiT-=dt;if(uiT>0)return;uiT=.25;statsTick();
  for(const i of[0,1]){const pc=Math.min(100,teams[i].score/WIN_SCORE*100);$('sb'+i).style.width=pc+'%';const e=document.getElementById('pc'+i);if(e)e.textContent=Math.floor(pc)+'%'}
  setHTML($('pts'),points.map((p,k)=>{const col=p.owner===0?'var(--blue)':p.owner===1?'var(--red)':'#bbb';return`<span class="pt" data-k="${k}" title="${p.name}" style="border-color:${col};color:${col}">${p.n}<i style="width:${Math.abs(p.prog)}%;background:${p.prog>0?'var(--blue)':'var(--red)'}"></i></span>`}).join(''));
  $('clock').textContent=`${String(Math.floor(now/60)).padStart(2,'0')}:${String(Math.floor(now%60)).padStart(2,'0')}`;
  const pn=performance.now();for(const d of logEl.children)d.style.opacity=clamp(1-(pn-d.born-12000)/8000,0,1);{const sf=document.getElementById('supFeed');if(sf)for(const d of sf.children)d.style.opacity=clamp(1-(pn-d.born-40000)/10000,0,1)}
  $('hint').textContent=ctrl?'WASD move · Shift sprint · Click shoot · R reload · G grenade · V smoke · H bandage · Q/E stairs · C let go':follow?'Following — F or drag the map to stop':selSquad&&!selSquad.type?`${selSquad.name} — right-click ground to move, right-click a building to clear it${selUnit&&selUnit.alive?' · F — follow · C — play as '+selUnit.name:''}`:selSquad&&selSquad.type?'Tank — right-click to move':selBld!=null?'Q / E — change floor':'';
  if(sqOpen){let h=`<div class="sq" style="cursor:default"><b>FORCES</b><small>${alive(0)} / ${teams[0].cap} max</small></div>`;
    teams[0].squads.forEach((sq,k)=>{const al=sq.members.filter(x=>x.alive);if(!al.length)return;const eng=al.some(x=>x.target),dn=al.filter(x=>x.down).length;
      const status=eng?'<span class="st-eng">FIGHTING</span>':al.some(x=>x.path)?'moving':'holding';const pt=sq.order&&sq.order.pt!=null?` → ${points[sq.order.pt].n}`:'';
      h+=`<div class="sq${selSquad===sq?' sel':''}" data-k="${k}"><b>${sq.name}${pt}</b><small>${al.length}${dn?` (${dn} down)`:''} · ${status}</small></div>`});
    for(const v of vehicles)if(v.team===0&&v.type==='tank'&&v.alive)h+=`<div class="sq${selSquad===v?' sel':''}" data-k="v${v.id}"><b>TANK</b><small>${Math.round(v.hp/v.maxhp*100)}% · ${v.target?'<span class="st-eng">FIGHTING</span>':'ready'}</small></div>`;
    setHTML($('sqList'),h)}
  const sd=$('side'),u=selUnit;
  if(u){sd.classList.remove('hidden');const sc=u.stress>65?'var(--bad)':u.stress>35?'var(--warn)':'#9bb86a';
    setHTML(sd,`<div class="nm" style="color:${u.team?'var(--red)':'var(--blue)'}">${u.name}</div><div class="sub">${u.spec?'Field Engineer':u.corps?'Medevac Medic':ROLE_NAME[u.role]} · ${u.sq.name}${u.sq.leader===u?' (lead)':''}</div>`+
      (u.alive?`<div class="kv"><span>Health</span><b>${Math.max(0,u.hp|0)}</b></div><div class="meter"><i style="width:${u.hp/(u.maxHp||100)*100}%;background:${u.hp<40?'var(--bad)':'#9bb86a'}"></i></div><div class="cond">${condition(u)}</div>
      <div class="kv"><span>Nerves — ${stressLabel(u)}</span></div><div class="meter"><i style="width:${Math.min(100,u.stress)}%;background:${sc}"></i></div>
      <div class="kv"><span>${u.wep.n}${u.rockets?` · ${u.rockets} rockets`:''}${u.role==='medic'?` · ${u.medkits} bandages`:''}</span><b>${u.mag}/${u.reserve}</b></div>
      <div class="thought">“${esc(u.thought)}”</div>${u.team===0?`<button id="playB" style="width:100%;margin-top:8px">${ctrl===u?'LET GO (C)':'PLAY AS '+u.name.toUpperCase()+' (C)'}</button>`:''}${u.trauma?`<div class="trauma">Can't stop thinking about it — ${esc(u.trauma)}.</div>`:''}`
      :`<div class="thought" style="border-color:var(--bad)">${esc(u.deathNote)}</div>${u.wounds.length?`<div class="cond">Wounds: ${[...new Set(u.wounds.map(w=>PARTN[w.part]))].join(', ')}</div>`:''}`));return}
  if(selBld!=null){const b=buildings[selBld];sd.classList.remove('hidden');const vf=bVF[b.id];let btn=`<button data-fl="-1" class="${vf<0?'on':''}">ROOF</button>`;for(let f=0;f<b.floors;f++)btn+=`<button data-fl="${f}" class="${vf===f?'on':''}">${f+1}F</button>`;
    let mine=0,foe=0,top=0;for(const x of units)if(x.alive&&bld[tileOf(x.x,x.y)]===b.id){if(x.team===0)mine++;else foe++;if(onRoof(x))top++}
    setHTML(sd,`<div class="nm">${bName(b)}</div><div class="sub">${b.floors} floor${b.floors>1?'s':''}${b.roofLv?' · roof access':''} · ${grid((b.bx+b.bw/2)*T,(b.by+b.bh/2)*T)}</div><div class="floors">${btn}</div><div class="kv"><span>Kestrel inside</span><b>${mine}</b></div><div class="kv"><span>Vanta inside</span><b>${foe}</b></div>${top?`<div class="kv"><span>On the roof</span><b>${top}</b></div>`:''}`);return}
  sd.classList.add('hidden')}

// ================= INPUT =================
let drag=null;
function anyGesture(){if(!AC)initAudio();else if(AC.state==='suspended')AC.resume()}
cv.addEventListener('mousedown',e=>{anyGesture();mouse.sx=e.clientX;mouse.sy=e.clientY;
  if(ctrl){if(e.button===0){mouse.down=true;mouse.click=true}else if(e.button===2&&ctrl.rockets>0&&!ctrl.down&&ctrl.reload<=0){const w=s2w(e.clientX,e.clientY);fireRocket(ctrl,{x:w.x,y:w.y});ctrl.rockets--;bark(ctrl,'ROCKET!')}else if(e.button===2&&ctrl.flashes>0&&!ctrl.down&&!(ctrl.throwT!=null&&now-ctrl.throwT<.9)){const w=s2w(e.clientX,e.clientY);ctrl.flashes--;throwNade(ctrl,'flash',w.x,w.y);bark(ctrl,'Flashbang!')}return}
  if(e.button===0)drag={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y,moved:false};else if(e.button===2)rightClick(e)});
addEventListener('mousemove',e=>{mouse.sx=e.clientX;mouse.sy=e.clientY;if(drag&&!ctrl){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(drag.moved){follow=null;cam.x=drag.cx-dx/cam.z;cam.y=drag.cy-dy/cam.z;clampCam()}}});
addEventListener('mouseup',e=>{if(e.button===0)mouse.down=false;if(e.button===0&&drag){if(!drag.moved)leftClick(e);drag=null}});
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('wheel',e=>{e.preventDefault();const a=s2w(e.clientX,e.clientY);cam.z=clamp(cam.z*Math.exp(-e.deltaY*.0015),minZ(),3);const b=s2w(e.clientX,e.clientY);cam.x+=a.x-b.x;cam.y+=a.y-b.y;clampCam()},{passive:false});
function leftClick(e){const w=s2w(e.clientX,e.clientY);
  let best=null,bd=Math.max(12,10/cam.z);
  for(const u of units){if(!u.alive||u.inVeh||!drawable(u))continue;const d=hyp(u.x-w.x,u.y-w.y);if(d<bd){bd=d;best=u}}
  if(!best)for(const v of vehicles){if(!v.alive||v.team!==0||v.type!=='tank')continue;if(hyp(v.x-w.x,v.y-w.y)<Math.max(26,20/cam.z)){selSquad=v;selUnit=null;selBldClear();uiT=0;return}}
  if(best){selUnit=best;if(best.team===0)selSquad=best.sq;uiT=0;return}
  selUnit=null;selSquad=null;const b=bld[tileOf(w.x,w.y)];
  if(b>=0&&b!==selBld){selBldClear();selBld=b;buildings[b].viewF=null}else if(b<0)selBldClear();uiT=0}
function rightClick(e){const w=s2w(e.clientX,e.clientY);if(!selSquad)return;
  if(selSquad.type){if(selSquad.alive){vehSetDest(selSquad,nearV(w.x,w.y));selSquad.playerT=now;radio(0,`Armor: Moving to ${grid(w.x,w.y)}.`,w.x,w.y,'cmd')}return}
  if(!selSquad.members.some(m=>m.alive))return;playerOrder(selSquad,w.x,w.y)}
function stepFloor(d){if(selBld==null)return;const b=buildings[selBld],cur=b.viewF??bVF[b.id],pos=clamp((cur<0?b.floors:cur)+d,0,b.floors);b.viewF=pos===b.floors?-1:pos;uiT=0}
const keys={};
addEventListener('keydown',e=>{anyGesture();const k=e.key.toLowerCase();keys[k]=true;if(ctrl&&playerKey(k,e)){e.preventDefault();return}
  if(k==='c'&&selUnit){takeControl(selUnit);return}
  if(e.key===' '){setSpeed(speed?0:1);e.preventDefault()}else if(e.key==='1')setSpeed(1);else if(e.key==='2')setSpeed(2);else if(e.key==='3')setSpeed(4);
  else if(e.key==='Escape'){selUnit=null;selSquad=null;selBldClear();uiT=0}
  else if(k==='q'||e.key==='PageDown')stepFloor(-1);else if(k==='e'||e.key==='PageUp')stepFloor(1);
  else if(k==='t'){overlay=!overlay;$('ovB').classList.toggle('on',overlay)}else if(k==='u')setUI(document.body.classList.contains('noui'));else if(k==='m'){if(AC){muted=!muted;updSnd()}}else if(k==='f'){if(follow)setFollow(null);else if(selUnit&&selUnit.alive)setFollow(selUnit);else if(selSquad&&selSquad.type)setFollow(selSquad)}else if(k==='i'){const b=document.getElementById('statsB');if(b)b.click()}});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
// F on a selected soldier: the camera rides with them. If they die, it holds on the body, then cuts to whoever did it.
let follow=null,followHold=0,showVision=false;
// ================= PLAY AS A SOLDIER =================
let ctrl=null;const mouse={sx:0,sy:0,down:false,click:false},SEMI={shotgun:1,marks:1,pistol:1};
function takeControl(u){if(ctrl===u){releaseControl();return}if(!u||!u.alive||u.team!==0||u.inVeh)return;releaseControl();ctrl=u;u.player=true;stopUnit(u);u.doorOp=null;u.atAim=0;u.c4op=null;if(u.manning){u.manning.gunner=null;u.manning=null}setFollow(u);cv.style.cursor='crosshair';u.thought='(You are in control.)';uiT=0}
function releaseControl(){if(!ctrl)return;ctrl.player=false;ctrl.orderStamp=-1;ctrl=null;mouse.down=false;cv.style.cursor='';const h=document.getElementById('playHud');if(h)h.style.display='none';uiT=0}
function playerTick(u,dt){
  if(u.down===2){u.moving=false;return}
  const w=s2w(mouse.sx,mouse.sy),wa=Math.atan2(w.y-u.y,w.x-u.x);if(u.down)u.gunAng=turnTo(u.gunAng??u.aim,wa,dt*6);else u.aim=turnTo(u.aim,wa,dt*14);
  let mx=0,my=0;if(!u.down&&!(u.healT>0)){if(keys.w||keys.arrowup)my--;if(keys.s||keys.arrowdown)my++;if(keys.a||keys.arrowleft)mx--;if(keys.d||keys.arrowright)mx++}
  if(mx||my){const l=hyp(mx,my);let sp=keys.shift?40:24;if(u.hp<45)sp*=.7;if(hasW(u,'legL')||hasW(u,'legR'))sp*=.75;if(u.recoverT>0)sp*=.55;if(cost[u.f][tileOf(u.x,u.y)]>=4)sp*=.5;if(obst[tileOf(u.x,u.y)]===O_WIRE&&u.f===0)sp*=.45;if(u.blind>0)sp*=.4;
    const st=sp*dt,ni=tileOf(u.x+mx/l*(st+6),u.y+my/l*(st+6));if(cell[u.f][ni]===C_DOOR&&!door[u.f][ni])openDoor(u.f,ni,u);
    tryMove(u,mx/l*st,my/l*st);u.moving=true;u.mvAng=Math.atan2(my,mx);if(keys.shift)u.sprint=now+.15;if(openW(u).length&&rand()<dt*2)splatDot(u.f,u.x+rr(-3,3),u.y+rr(-3,3),rr(.8,1.8))}else u.moving=false;
  if(playerWork(u,dt))return;
  if(u.reload>0){combatTick(u,dt);return}u.cool-=dt;
  if(keys.r&&u.mag<u.wep.mag&&u.reserve>0){u.reload=u.reloadMax=2.4;u.magOut=0;bark(u,pick(VL.reload))}
  const want=SEMI[u.wep.key]?mouse.click:mouse.down;mouse.click=false;
  if(!want||u.cool>0||u.healT>0||u.blind>0||(keys.shift&&u.moving)||(u.throwT!=null&&now-u.throwT<.9))return;
  if(u.mag<=0){if(u.reserve>0){u.reload=u.reloadMax=2.4;u.magOut=0}return}
  // what's under the crosshair (a little aim assist so a click on someone actually means them)
  const ga=u.down?u.gunAng:u.aim,R=u.wep.range*T*1.3;let t=null,bd=1e9;
  for(const e of units){if(!e.alive||e.team===u.team||e.inVeh)continue;const d=hyp(e.x-u.x,e.y-u.y);if(d>R)continue;const off=Math.abs(angDiff(Math.atan2(e.y-u.y,e.x-u.x),ga));if(off>Math.max(.05,9/d))continue;const sc=d+off*400;if(sc<bd&&canSee(u,e)){bd=sc;t=e}}
  if(!t)for(const v of vehicles){if(!v.alive||v.team===u.team)continue;const d=hyp(v.x-u.x,v.y-u.y);if(d<R&&Math.abs(angDiff(Math.atan2(v.y-u.y,v.x-u.x),ga))<Math.max(.08,22/d)&&canSee(u,v)){t=v;break}}
  u.mag--;u.cool=u.wep.rof*(u.down?1.6:1);const L=Math.max(hyp(w.x-u.x,w.y-u.y),T);shoot(u,t,u.x+Math.cos(ga)*L,u.y+Math.sin(ga)*L)}
// hold X by a disabled vehicle or a damaged fortification to fix it; hold B for sandbags, N for your class's build, on the tile you're aiming at
const PBUILD={eng:'turret',medic:'tent',marks:'hole'},PBNAME={bags:'Sandbags',wire:'Barbed wire',turret:'MG nest',tent:'Medic tent',hole:'Foxhole'};
function playerWork(u,dt){u.pwork=null;if(u.down||u.healT>0||u.f!==0)return false;
  if(keys.x){for(const v of vehicles){if(!v.alive||v.team!==u.team||hyp(v.x-u.x,v.y-u.y)>3*T)continue;
      if(v.disabled){v.fixer=u;v.fixT=now;u.building='fix';u.buildT=now;u.moving=false;u.lookAng=Math.atan2(v.y-u.y,v.x-u.x);u.pwork={n:`Repairing the ${VNAME[v.type]}`,p:v.rep/15};return true}
      if(v.type==='turret'&&v.hp<v.maxhp){v.hp=Math.min(v.maxhp,v.hp+(u.role==="eng"?40:12)*dt);u.building='fix';u.buildT=now;u.pwork={n:'Repairing the MG nest',p:v.hp/v.maxhp};return true}}
    for(const st of structs){if(st.team!==u.team||st.f!==0||st.hp>=st.maxhp||hyp(st.x-u.x,st.y-u.y)>1.8*T)continue;st.hp=Math.min(st.maxhp,st.hp+st.maxhp*(u.role==="eng"?.5:.15)*dt);u.building='fix';u.buildT=now;u.pwork={n:`Patching the ${PBNAME[st.kind]||st.kind}`,p:st.hp/st.maxhp};return true}}
  const kind=keys.b?'bags':keys.n?(PBUILD[u.role]||'wire'):null;if(!kind){u.pbuild=null;return false}
  if(kind==='turret'&&u.mats<40){u.pwork={n:'Need 40 materials for an MG nest',p:0};return false}if(kind==='wire'&&!(u.wire>0)){u.pwork={n:'No wire left',p:0};return false}
  const w=s2w(mouse.sx,mouse.sy);let i=tileOf(w.x,w.y);if(hyp(tcx(i)-u.x,tcy(i)-u.y)>2.2*T){const a=Math.atan2(w.y-u.y,w.x-u.x);i=tileOf(u.x+Math.cos(a)*1.5*T,u.y+Math.sin(a)*1.5*T)}
  const ok=bld[i]<0&&!obst[i]&&cost[0][i]===1&&ground[i]!==9&&!structAt.get(i)&&!units.some(o=>o.alive&&!o.inVeh&&tileOf(o.x,o.y)===i);
  if(!ok){u.pwork={n:`Can't build ${PBNAME[kind].toLowerCase()} there`,p:0,i};u.pbuild=null;return false}
  if(!u.pbuild||u.pbuild.i!==i||u.pbuild.kind!==kind)u.pbuild={i,kind,t0:now};
  const need={bags:u.role==='eng'?2.5:4,wire:2.5,turret:u.spec?5:10,tent:10,hole:6}[kind],pr=(now-u.pbuild.t0)/need;u.building=kind;u.buildT=now;u.moving=false;u.lookAng=Math.atan2(tcy(i)-u.y,tcx(i)-u.x);u.pwork={n:`Building ${PBNAME[kind].toLowerCase()}`,p:pr,i};
  if(pr>=1){if(kind==='turret'){u.mats-=40;buildTurret(u.team,i)}else if(kind==='hole')addStruct('hole',u.team,0,i,{camo:true});else{if(kind==='wire')u.wire--;addStruct(kind,u.team,0,i)}bark(u,kind==='turret'?'Gun nest ready!':kind==='tent'?'Medic tent is up!':'Done.');u.pbuild=null}
  return true}
function playerKey(k,e){const u=ctrl;if(!u)return false;if(!u.alive){releaseControl();return false}const w=s2w(mouse.sx,mouse.sy);
  if(k==='c'||e.key==='Escape'){releaseControl();return true}
  if(k==='g'){if(u.frags>0&&!u.down&&!(u.throwT!=null&&now-u.throwT<.9)){throwNade(u,'frag',w.x,w.y);u.frags--;bark(u,pick(VL.frag))}return true}
  if(k==='v'){if(u.smokes>0&&!u.down&&!(u.throwT!=null&&now-u.throwT<.9)){u.smokes--;throwNade(u,'smoke',w.x,w.y);bark(u,'Smoke out!')}return true}
  if(k==='h'){if(u.medkits>0&&!(u.healT>0)&&(openW(u).length||u.hp<u.maxHp||u.down)){u.healT=3.5;u.healMode='self';u.moving=false}return true}
  if(k==='x'&&!u.down&&!(u.healT>0)){
    // a hurt friend at arm's length: bandage them, or get them back on their feet
    let m=null,md=1.7*T;for(const o of units){if(o===u||!o.alive||o.team!==u.team||o.inVeh||o.f!==u.f||!(o.down||openW(o).length||o.hp<o.maxHp*.6))continue;const d=hyp(o.x-u.x,o.y-u.y);if(d<md){md=d;m=o}}
    if(m){if(u.medkits>0){u.healT=u.role==='medic'?2.5:6;u.healMode='aid';u.aidT=m;m.aidBy=u;m.healT=u.healT;m.healMode='recv';u.moving=false;bark(u,pick(VL.revive))}else bark(u,"I'm out of bandages!");return true}
    // C4 on the wall in front of you, or on an enemy vehicle beside you
    if(u.c4>0&&u.f===0){const w2=s2w(mouse.sx,mouse.sy),a=Math.atan2(w2.y-u.y,w2.x-u.x);let ev=null;for(const v of vehicles)if(v.alive&&v.team!==u.team&&hyp(v.x-u.x,v.y-u.y)<2.6*T)ev=v;
      const wi=tileOf(u.x+Math.cos(a)*T,u.y+Math.sin(a)*T),wall=bld[wi]>=0&&(cell[0][wi]===C_WALL||cell[0][wi]===C_WIN);
      if(ev||wall){u.c4--;charges.push({x:ev?ev.x:(u.x+tcx(wi))/2,y:ev?ev.y:(u.y+tcy(wi))/2,f:0,t:now+5,src:u,team:u.team,target:ev,wall:wall?{f:0,i:wi}:null});bark(u,'Charge set — five seconds! Clear!',1);return true}}
    return true}
  if(k==='z'&&u.role==='shotgun'){const w2=s2w(mouse.sx,mouse.sy),b=bld[tileOf(w2.x,w2.y)];if(b>=0&&hyp(w2.x-u.x,w2.y-u.y)<22*T){if(scanBld(u,buildings[b])==null)bark(u,`Scanner recharging — ${Math.ceil(u.scanT-now)}s.`,1)}return true}
  if(k==='q'||k==='e'){const i=tileOf(u.x,u.y),nf=u.f+(k==='e'?1:-1);if(cell[u.f][i]===C_STAIR&&nf>=0&&nf<NF&&cell[nf][i])u.f=nf;return true}
  return'wasdrfbn'.includes(k)}
function playHud(){let h=document.getElementById('playHud');
  if(!h){h=document.createElement('div');h.id='playHud';h.className='ui';h.style.cssText="position:fixed;bottom:44px;left:50%;transform:translateX(-50%);z-index:3;display:flex;gap:10px;align-items:stretch;pointer-events:none;font-family:Rajdhani,sans-serif;color:#e8e2d0";document.body.appendChild(h)}
  const u=ctrl,hp=Math.max(0,u.hp),pc=hp/u.maxHp*100,hc=pc<30?'#d9483b':pc<60?'#d9a23b':'#8fc46a',bleed=openW(u).length,box="background:rgba(14,16,15,.84);border:1px solid rgba(232,226,208,.14);padding:7px 12px;min-width:200px";
  const st=u.down?'<b style="color:#d9483b">DOWN</b> — pistol only · H to bandage':bleed?'<b style="color:#d9483b">BLEEDING</b> — H to bandage':u.recoverT>0?'<b style="color:#d9a23b">SHAKEN</b> — on your feet, barely':u.blind>0?'<b style="color:#e8e2d0">BLINDED</b>':'<span style="opacity:.55">steady</span>';
  const it=(n,v)=>`<span style="padding:1px 6px;border:1px solid rgba(232,226,208,${v?.25:.08});opacity:${v?1:.4}">${n} <b>${v}</b></span>`;
  const rl=u.reload>0?`<div style="height:3px;background:rgba(232,226,208,.12);margin-top:4px"><div style="height:100%;width:${(1-u.reload/(u.reloadMax||2.4))*100}%;background:#e8e2d0"></div></div>`:'';
  h.innerHTML=`<div style="${box}"><div style="display:flex;justify-content:space-between;font-size:12px;letter-spacing:.14em"><span style="color:var(--blue)">${u.name.toUpperCase()}</span><span style="opacity:.6">${ROLE_NAME[u.role].toUpperCase()}</span></div>
    <div style="display:flex;align-items:baseline;gap:8px;margin-top:2px"><span style="font-size:26px;font-weight:700;color:${hc};line-height:1">${hp|0}</span><div style="flex:1;height:6px;background:rgba(232,226,208,.1)"><div style="height:100%;width:${pc}%;background:${hc}"></div></div></div>
    <div style="font-size:12px;margin-top:3px">${st}</div>${u.pwork?`<div style="font-size:12px;margin-top:4px">${u.pwork.n}</div><div style="height:3px;background:rgba(232,226,208,.12);margin-top:2px"><div style="height:100%;width:${clamp(u.pwork.p,0,1)*100}%;background:#8fc46a"></div></div>`:''}
    <div style="font-size:11px;opacity:.55;margin-top:4px">${['G frag','V smoke','H bandage self','X treat friend / hold to repair'+(u.c4>0?' / C4':''),'hold B sandbags','hold N '+PBNAME[PBUILD[u.role]||'wire'].toLowerCase(),u.rockets>0?'right-click rocket':u.flashes>0?'right-click flashbang':'',u.role==='shotgun'?`Z scan building${now<(u.scanT||0)?' ('+Math.ceil(u.scanT-now)+'s)':''}`:''].filter(Boolean).join(' · ')}</div></div>
    <div style="${box};text-align:right"><div style="font-size:12px;letter-spacing:.14em;opacity:.7">${u.wep.n.toUpperCase()}</div>
    <div style="line-height:1;margin-top:2px"><span style="font-size:30px;font-weight:700;color:${u.mag?'#e8e2d0':'#d9483b'}">${u.reload>0?'··':u.mag}</span><span style="font-size:15px;opacity:.6"> / ${u.reserve}</span></div>${rl}
    <div style="display:flex;gap:4px;justify-content:flex-end;font-size:11.5px;margin-top:5px">${it('FRAG',u.frags)}${it('SMOKE',u.smokes||0)}${it('BANDAGE',u.medkits)}${u.role==='at'?it('ROCKET',u.rockets):''}${u.flashes>0?it('FLASH',u.flashes):''}${u.c4>0?it('C4',u.c4):''}${u.role==='eng'?it('MATS',u.mats):''}</div></div>`}
function setFollow(e){follow=e;followHold=0;if(e&&!e.type){selUnit=e}uiT=0}
function followTick(dt){if(!follow)return;let e=follow;
  if(!e.alive){if(!followHold)followHold=now+2.5;if(now>=followHold){const k=e.killer;if(k&&k.alive)return setFollow(k);const al=units.filter(u=>u.alive&&u.team===e.team&&!u.inVeh);follow=al.length?al.reduce((a,u)=>hyp(u.x-e.x,u.y-e.y)<hyp(a.x-e.x,a.y-e.y)?u:a):null;if(follow&&!follow.type)selUnit=follow;followHold=0;return}}
  const k=Math.min(1,dt*3.5),tz=Math.max(cam.z,1.6);cam.x+=(e.x-cam.x)*k;cam.y+=(e.y-cam.y)*k;cam.z+=(tz-cam.z)*Math.min(1,dt*1.5);clampCam();
  let tag=document.getElementById('followTag');if(!tag){tag=document.createElement('div');tag.id='followTag';tag.className='ui';tag.style.cssText="position:fixed;top:46px;left:50%;transform:translateX(-50%);z-index:3;padding:4px 12px;background:rgba(10,12,12,.72);border:1px solid rgba(255,255,255,.12);font:600 13px Rajdhani,sans-serif;letter-spacing:.08em;color:#e8e2d0;pointer-events:none;white-space:nowrap";document.body.appendChild(tag)}
  tag.style.display='';tag.textContent=ctrl===e?`● YOU ARE ${e.name.toUpperCase()} — ${ROLE_NAME[e.role]}, ${e.sq.name}   ·   C to let go`:!e.alive?`● ${e.name||'Vehicle'} — KIA${e.killer&&e.killer.alive?' · cutting to the killer…':''}`:e.type?`● FOLLOWING ${VNAME[e.type]?.toUpperCase()} (${teams[e.team].name})`:`● FOLLOWING ${e.name.toUpperCase()} — ${ROLE_NAME[e.role]}, ${e.sq.name}${e.down?' · DOWN':''}   ·   F or drag to stop`}
function camKeys(dt){if(ctrl&&!ctrl.alive)releaseControl();followTick(dt);if(ctrl){playHud();return}if(!follow){const tg=document.getElementById('followTag');if(tg)tg.style.display='none'}const s=600/cam.z*dt;if(keys.w||keys.arrowup)cam.y-=s;if(keys.s||keys.arrowdown)cam.y+=s;if(keys.a||keys.arrowleft)cam.x-=s;if(keys.d||keys.arrowright)cam.x+=s;if(keys.w||keys.s||keys.a||keys.d||keys.arrowup||keys.arrowdown||keys.arrowleft||keys.arrowright)clampCam()}

// ================= BOOT =================
let last=performance.now();
function frame(t){const dt=Math.min(.05,(t-last)/1000);last=t;for(let s=0;s<speed;s++)update(dt);camKeys(dt);render();uiTick(dt);ambientTick(dt);requestAnimationFrame(frame)}
// loading runs in steps with the screen updated between them, so a big map shows progress instead of freezing the tab
const BOOT_MS={};
function bootStep(label,fn,next){const el=$('loading');if(el)el.textContent=label;setTimeout(()=>{const t=performance.now();fn();BOOT_MS[label]=Math.round(performance.now()-t);next&&next()},20)}
function boot(){
  bootStep(BIG?'SURVEYING THE VALLEY…':'GENERATING ASHFORD…',()=>{genMap();genSectors();teams[1].base={x:MW/2,y:7*T};teams[0].base={x:MW/2,y:(H-8)*T};
    // self-check (slow on the big map, so only with ?debug): every point reachable on foot from both bases, and by vehicle from the base road
    if(/debug/.test(location.search))for(const tm of teams){const bi=nearW(0,tm.base.x,tm.base.y,20);for(const p of points){const pi=nearW(0,p.x,p.y,10);console.assert(bi>=0&&pi>=0&&astar(bi,pi,false,400000),'foot path base→point',tm.name,p.n)}
      console.assert(astar(nearV(tm.base.x,tm.base.y),nearV(points[1].x,points[1].y),true,400000),'vehicle path base→B',tm.name)}},
  ()=>bootStep('PAINTING THE GROUND…',renderGround,
  ()=>bootStep('RAISING BUILDINGS…',()=>{for(const b of buildings)renderBuilding(b);resize();mkGrain()},
  ()=>bootStep('DEPLOYING TROOPS…',bootTroops))))}
function bootTroops(){
  for(const tm of teams){const nS=BIG?14:10;for(let k=0;k<nS;k++)spawnSquad(tm.id,(14+k*(W-28)/(nS-1))*T,tm.base.y+rr(-2,2)*T,6,false,BIG?k===2||k===7||k===11:k===2||k===7);tm.initial=alive(tm.id);tm.cap=tm.initial+EXTRA;
    for(const x of BIG?[.2,.4,.6,.8]:[.25,.5,.75])mkVeh(tm.id,'jeep',nearV(W*x*T,tm.base.y));for(const x of BIG?[.32,.68]:[.4])mkVeh(tm.id,'medic',nearV(W*x*T,tm.base.y));aiOrders(tm.id)}
  cam.x=teams[0].base.x;cam.y=teams[0].base.y-20*T;clampCam();
  radio(0,`Command: Kestrel actual. ${['','One','Two','Three','Four','Five','Six','Seven','Eight'][points.length]} points on the map — take and hold them. Staff will handle fire support and reinforcements.`,points[1].x,points[1].y,'cmd');
  $('loading').remove();requestAnimationFrame(frame)}
addEventListener('resize',resize);
if(!window.LAB)setTimeout(boot,30);
