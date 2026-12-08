// ================= SCENARIOS: small staged fights on the real map, for testing behaviour =================
(()=>{
'use strict';
const box=document.createElement('div');box.id='scen';box.className='panel ui';
box.style.cssText='position:fixed;left:12px;top:44px;z-index:3;width:230px;padding:10px 12px;font-size:13px;max-height:calc(100vh - 220px);overflow:auto';
document.body.appendChild(box);
let cur=null;
// keep the commanders out of it: no purchases, no new orders, no planned attacks, no game over
aiSpend=function(){};planTick=function(){};endGame=function(){};
const freeze=sq=>{sq.orderT=1e9;sq.playerT=1e9;sq.plan=null};
function wipe(){releaseControl();setFollow(null);for(const st of structs.slice())removeStruct(st);for(const u of units)u.alive=false;units.length=0;vehicles.length=0;
  for(const a of[nades,rockets,strikes,drops,crates,shells,charges,smokes,craters,planes,airWarn])a.length=0;
  for(const tm of teams){tm.squads.length=0;tm.motor=null;tm.intel.clear();tm.calls=[];tm.plan=null;tm.planT=1e9;tm.points=0;tm.armor=0;tm.req=null}
  selUnit=null;selSquad=null;gameOver=false;speed=1}
const bc=b=>({x:(b.bx+b.bw/2)*T,y:(b.by+b.bh/2)*T});
function house(min=8,skip=0){const P=points[2];return buildings.filter(b=>!b.collapsed&&b.spots[0]&&b.spots[0].length>=min).sort((a,b)=>hyp(bc(a).x-P.x,bc(a).y-P.y)-hyp(bc(b).x-P.x,bc(b).y-P.y))[skip]}
function squad(team,x,y,roles,o){const sq=spawnSquad(team,x,y,roles.length,false,false,roles);freeze(sq);if(o)issueOrder(sq,o);freeze(sq);return sq}
function inside(u,b,f=0){const i=pick(b.spots[f]);u.x=tcx(i);u.y=tcy(i);u.f=f;stopUnit(u)}
function look(x,y,z=1.5){cam.x=x;cam.y=y;cam.z=z;clampCam()}
function down(u,part='legL'){u.hp=18;addWound(u,part);addWound(u,'torso');setDown(u)}
const S={
  'Breacher clears a house':()=>{const b=house(10),c=bc(b);const e=squad(1,c.x,c.y,['rifle','rifle','lmg']);e.members.forEach(u=>inside(u,b));
    squad(0,c.x,c.y+(b.bh/2+10)*T,['leader','shotgun','rifle','rifle'],{type:'clear',bld:b.id,x:c.x,y:c.y,pt:null});look(c.x,c.y+6*T)},
  'Lone breacher, C4 flank':()=>{const b=house(10,1),c=bc(b);const e=squad(1,c.x,c.y,['rifle','rifle','rifle']);e.members.forEach(u=>{inside(u,b);intel(0,u)});
    const s=squad(0,c.x+(b.bw/2+14)*T,c.y+8*T,['shotgun'],{type:'move',x:c.x+(b.bw/2+14)*T,y:c.y+8*T,pt:null});const u=s.members[0];u.c4=1;u.flankT=0;u.lastCombat=-99;look(c.x,c.y,1.4)},
  'Sniper duel (roofs)':()=>{const rs=buildings.filter(b=>b.roofSpots&&b.roofSpots.length).sort((a,b)=>bc(a).y-bc(b).y);const a=rs[Math.floor(rs.length*.35)],bb=rs.filter(q=>hyp(bc(q).x-bc(a).x,bc(q).y-bc(a).y)>28*T&&hyp(bc(q).x-bc(a).x,bc(q).y-bc(a).y)<42*T)[0]||rs[rs.length-1];
    const s0=squad(0,bc(a).x,bc(a).y,['marks']),s1=squad(1,bc(bb).x,bc(bb).y,['marks']);for(const[s,b]of[[s0,a],[s1,bb]]){const u=s.members[0],i=pick(b.roofSpots);u.x=tcx(i);u.y=tcy(i);u.f=b.roofLv;stopUnit(u);u.goal={f:b.roofLv,i};u.goalIsOrder=true;u.why='roof'}
    look((bc(a).x+bc(bb).x)/2,(bc(a).y+bc(bb).y)/2,.9)},
  'Tank vs anti-tank team':()=>{const P=points[2],i=nearV(P.x,P.y-26*T),v=mkVeh(1,'tank',i);v.playerT=1e9;vehSetDest(v,nearV(P.x,P.y-4*T));
    squad(0,P.x,P.y+6*T,['leader','at','at','at','rifle'],{type:'move',x:P.x,y:P.y+6*T,pt:null});look(P.x,P.y-8*T,.9)},
  'Medevac rescue':()=>{const P=points[2];const w=squad(0,P.x,P.y+4*T,['rifle','rifle','lmg','rifle']);w.members.forEach((u,k)=>{u.x=P.x+(k-1.5)*3*T;u.y=P.y+4*T;down(u)});
    squad(1,P.x,P.y-22*T,['rifle','rifle','rifle'],{type:'move',x:P.x,y:P.y-22*T,pt:null});const v=mkVeh(0,'medic',nearV(P.x,P.y+26*T));v.task='wait';v.nextT=0;look(P.x,P.y+10*T,1.1)},
  'Smoke rescue':()=>{const P=points[2];const w=squad(0,P.x,P.y+14*T,['medic','rifle','rifle']);const hurt=w.members[1];hurt.x=P.x;hurt.y=P.y+3*T;down(hurt);
    squad(1,P.x,P.y-16*T,['rifle','lmg','rifle'],{type:'move',x:P.x,y:P.y-16*T,pt:null});look(P.x,P.y,1.2)},
  'Squad assault (bounding, flanks)':()=>{const P=points[2];const d=squad(1,P.x,P.y,['rifle','lmg','rifle','rifle']);for(const u of d.members){const i=bagTile(u,1);if(i>=0)placeBag(i)}
    squad(0,P.x,P.y+30*T,['leader','rifle','rifle','lmg','shotgun','rifle','medic'],{type:'move',x:P.x,y:P.y,pt:null});look(P.x,P.y+14*T,.9)},
  'MG nest holds the street':()=>{const P=points[2],i0=nearW(0,P.x,P.y,4);buildTurret(0,i0);const s=squad(0,P.x,P.y+2*T,['rifle','rifle','rifle'],{type:'move',x:P.x,y:P.y+2*T,pt:null});const g=s.members[0];g.manning=vehicles[vehicles.length-1];g.manning.gunner=g;
    squad(1,P.x,P.y-28*T,['leader','rifle','rifle','rifle','lmg','rifle','rifle','shotgun'],{type:'move',x:P.x,y:P.y,pt:null});look(P.x,P.y-10*T,.9)},
  'Airstrike on a group':()=>{const P=points[2];squad(1,P.x,P.y,['rifle','rifle','lmg','rifle','rifle','rifle'],{type:'move',x:P.x,y:P.y,pt:null});squad(0,P.x,P.y+34*T,['leader']);teams[0].points=999;setTimeout(()=>doSupport(0,'air',P.x,P.y,'scenario'),500);look(P.x,P.y,.8)},
  'Old airstrike (original, for comparison)':()=>{const P=points[2];squad(1,P.x,P.y,['rifle','rifle','lmg','rifle','rifle','rifle'],{type:'move',x:P.x,y:P.y,pt:null});squad(0,P.x,P.y+34*T,['leader']);setTimeout(()=>oldAirstrike(0,P.x,P.y),500);look(P.x,P.y,.8)},
  'Fortify a quiet point (watch them build)':()=>{const P=points[2];P.owner=0;P.prog=100;
    const s=squad(0,P.x,P.y,['leader','eng','medic','rifle','rifle','rifle','marks'],{type:'move',x:P.x,y:P.y,pt:P.id});const e=s.members.find(u=>u.role==='eng');if(e){e.spec=true;e.mats=100}for(const u of s.members)u.lastCombat=-99;look(P.x,P.y,1.3)},
  'Assault into wire and sandbags':()=>{const P=points[2],fw=teams[1].fwd;for(let k=-8;k<=8;k++){const i=nearW(0,P.x+k*T,P.y+fw*7*T,1);if(i>=0&&!obst[i]&&!structAt.get(i))addStruct('wire',1,0,i)}
    const d=squad(1,P.x,P.y,['rifle','lmg','rifle','rifle','eng']);for(const u of d.members){const i=bagTile(u,fw);if(i>=0)placeBag(i,1)}
    squad(0,P.x,P.y+28*T,['leader','rifle','rifle','lmg','shotgun','rifle','medic','at'],{type:'move',x:P.x,y:P.y,pt:null});look(P.x,P.y+12*T,.9)},
  'Play as: clear a house':()=>{const b=house(10),c=bc(b);const e=squad(1,c.x,c.y,['rifle','rifle','shotgun']);e.members.forEach(u=>inside(u,b));
    const s=squad(0,c.x,c.y+(b.bh/2+9)*T,['rifle','rifle'],{type:'move',x:c.x,y:c.y+(b.bh/2+9)*T,pt:null});const u=s.members[0];u.frags=2;u.smokes=1;selUnit=u;takeControl(u)}
};
// the very first airstrike, as it was: one jet from your side, nine bombs in a tight line, a warning circle, no craters
function oldAirstrike(team,x,y){const tm=teams[team],dx0=x-tm.base.x,dy0=y-tm.base.y,dl=hyp(dx0,dy0)||1,dx=dx0/dl,dy=dy0/dl;
  for(let k=-4;k<=4;k++)strikes.push({t:now+5+(k+4)*.07,x:x+dx*k*1.7*T,y:y+dy*k*1.7*T,R:3,D:300,team,kind:'the airstrike',warn:{x,y,r:7*T}});
  planes.push({x0:x-dx*70*T,y0:y-dy*70*T,x1:x+dx*70*T,y1:y+dy*70*T,t0:now+3.9,dur:2.8,team});radio(team,`Hammer-1: Inbound hot on ${grid(x,y)}. Heads down.`,x,y,'sup')}
function run(name){wipe();cur=name;S[name]();uiT=0;draw()}
function draw(){const al=t=>units.filter(u=>u.alive&&u.team===t&&!u.inVeh).length;
  box.innerHTML='<b style="letter-spacing:.12em">SCENARIOS</b><div style="opacity:.65;font-size:11.5px;margin:2px 0 8px">Staged fights on the real map. AI commanders are switched off.</div>'+
    Object.keys(S).map(n=>`<button data-s="${n}" style="display:block;width:100%;text-align:left;margin:3px 0;${n===cur?'border-color:var(--blue)':''}">${n}</button>`).join('')+
    (cur?`<div style="margin-top:8px;font-size:12px">Kestrel <b style="color:var(--blue)">${al(0)}</b> · Vanta <b style="color:var(--red)">${al(1)}</b></div><button data-s="${cur}" style="margin-top:6px">↻ Restart</button>`:'')}
box.addEventListener('mousedown',e=>{const b=e.target.closest('[data-s]');if(b)run(b.dataset.s)});
const wait=setInterval(()=>{if(teams[0].squads.length&&buildings.length){clearInterval(wait);draw();setInterval(draw,1000)}},200);
})();
