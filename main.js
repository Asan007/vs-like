
(()=>{
'use strict';

// Canvas & HUD
const WIDTH=1280, HEIGHT=720;
const canvas=document.getElementById('c'); const ctx=canvas.getContext('2d');
const elTime=document.getElementById('time'); const elLv=document.getElementById('lv'); const elExp=document.getElementById('exp'); const elGold=document.getElementById('gold');
const elSlots=document.getElementById('slots'); const elUpgrade=document.getElementById('upgrade'); const elChoices=document.getElementById('choices');
const elChest=document.getElementById('chest'); const elChestItem=document.getElementById('chestItem'); const elChestBtn=document.getElementById('chestBtn');
const elPause=document.getElementById('pauseOverlay');
const elShop=document.getElementById('shop'); const elShopGold=document.getElementById('shopGold'); const elShopList=document.getElementById('shopList');

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
class V{constructor(x=0,y=0){this.x=x;this.y=y;} add(v){this.x+=v.x;this.y+=v.y;return this;} sub(v){this.x-=v.x;this.y-=v.y;return this;} mul(s){this.x*=s;this.y*=s;return this;} len(){return Math.hypot(this.x,this.y);} norm(){const l=this.len()||1;this.x/=l;this.y/=l;return this;} clone(){return new V(this.x,this.y);}}
function rand(a,b){return a+Math.random()*(b-a);} function choose(arr){return arr[Math.floor(Math.random()*arr.length)];}

const keys=new Set();
window.addEventListener('keydown', e=>{
  const code=e.code; const k=e.key.toLowerCase(); keys.add(k);
  if(code==='Escape'){ togglePause(); e.preventDefault(); return; }
  if(code==='Tab'){ toggleShop(); e.preventDefault(); return; }
  if(S.showUp){
    if(code==='Digit1'||code==='Numpad1'){ if(S._choices?.[0]) take(S._choices[0]); e.preventDefault(); }
    if(code==='Digit2'||code==='Numpad2'){ if(S._choices?.[1]) take(S._choices[1]); e.preventDefault(); }
    if(code==='Digit3'||code==='Numpad3'){ if(S._choices?.[2]) take(S._choices[2]); e.preventDefault(); }
  }
  if(elChest.style.display==='block' && (code==='Space'||code==='Enter')){ if(typeof window._chestAccept==='function') window._chestAccept(); e.preventDefault(); }
  if(S.over && k==='r'){ resetGame(); e.preventDefault(); }
});
window.addEventListener('keyup', e=>keys.delete(e.key.toLowerCase()));

// Entities
class Ent{constructor(x,y,r,c){this.p=new V(x,y);this.v=new V();this.r=r;this.c=c;this.hp=1;this.dead=false;} u(dt){this.p.add(this.v.clone().mul(dt));} d(off){ctx.beginPath();ctx.arc(this.p.x+off.x,this.p.y+off.y,this.r,0,Math.PI*2);ctx.fillStyle=this.c;ctx.fill();}}
class P extends Ent{constructor(){super(0,0,14,'#4ec9b0');this.base=260;this.spd=this.base;this.hp=5;this.maxhp=5;this.cdMul=1;this.proj=1;this.pick=140;this.lv=1;this.exp=0;this.next=8;this.gold=0;this.inv=0;this.slotsW=[];this.slotsP=[];}
  u(dt){let dx=0,dy=0;if(keys.has('w')||keys.has('arrowup'))dy-=1;if(keys.has('s')||keys.has('arrowdown'))dy+=1;if(keys.has('a')||keys.has('arrowleft'))dx-=1;if(keys.has('d')||keys.has('arrowright'))dx+=1;const m=new V(dx,dy);if(m.len()>0)m.norm().mul(this.spd);this.v=m;super.u(dt);this.inv=Math.max(0,this.inv-dt);}}

class E extends Ent{
  constructor(x,y,t){
    const map={bat:[10,'#dcdcaa',12,70,1,false],ghost:[12,'#c586c0',20,55,1,false],elite:[16,'#ce9178',180,60,5,true]}[t];
    super(x,y,map[0],map[1]); this.baseHp=map[2]; this.baseSpd=map[3]; this.exp=map[4]; this.elite=map[5];
    this.hp=this.baseHp; this.spd=this.baseSpd;
  }
  u(dt,p){
    const t=S.time;
    const hpScale = t<90 ? 1 : 1 + (t-90)/300 * 0.8;
    const spdScale = t<120? 1 : 1 + (t-120)/300 * 0.5;
    this.hp = Math.max(this.hp, this.baseHp*hpScale);
    this.spd = this.baseSpd*spdScale;
    const d=p.p.clone().sub(this.p);
    if(d.len()>1){ d.norm(); this.v=d.mul(this.spd); this.v.x += (Math.random()-0.5)*10; this.v.y += (Math.random()-0.5)*10; }
    else this.v=new V();
    super.u(dt);
  }
}
class XP extends Ent{constructor(x,y,val=1){super(x,y,4,'#53d1ff');this.val=val;} u(dt,p){const d=p.p.clone().sub(this.p);const L=d.len();if(L<p.pick*1.8){d.norm();this.v=d.mul(300*(1.2-L/(p.pick*1.8)));}else this.v=new V();super.u(dt);}}
class Coin extends Ent{constructor(x,y,val=3){super(x,y,4,'#ffd700');this.val=val;} u(dt,p){const d=p.p.clone().sub(this.p);const L=d.len();if(L<p.pick*1.5){d.norm();this.v=d.mul(320*(1.2-L/(p.pick*1.5)));}else this.v=new V();super.u(dt);}}
class Chest extends Ent{constructor(x,y){super(x,y,8,'#b28b40');}}
function hit(a,b){const dx=a.p.x-b.p.x,dy=a.p.y-b.p.y,rr=a.r+b.r;return dx*dx+dy*dy<=rr*rr;}

// State
const S={p:new P(),en:[],xp:[],coins:[],time:0,over:false,showUp:false,chest:null,paused:false,shop:false};
const EXP=[8,18,30,45,63,84,108,135,165,198,234,272,312,354,398];

// Weapons / Passives (CN names)
const CN={
  MagicWand:'魔杖', FireWand:'火杖', Garlic:'大蒜', Hellfire:'地狱火', HolyWand:'圣魔杖',
  Spinach:'菠菜', Duplicator:'复制器', EmptyTome:'空白之书'
};
const DB={
  weapons:{
    MagicWand:{icon:'#67d4ff',max:8,level:0,cd:0.95,timer:0,
      fire(){
        const lvl=Math.max(1,this.level||1); const p=S.p; const t=near(); if(!t)return;
        const dir=t.p.clone().sub(p.p).norm(); const dmg=16+5*lvl; const spd=840+12*lvl;
        const b=new B(p.p.x,p.p.y,dir,spd,dmg); b.r=4+Math.floor(lvl/2); bullets.push(b);
      }
    },
    FireWand:{icon:'#ff7043',max:8,level:0,cd:2.0,timer:0,
      fire(){
        const lvl=Math.max(1,this.level||1); const p=S.p; const t=near(); if(!t)return;
        const dir=t.p.clone().sub(p.p).norm(); const a=(Math.random()-0.5)*0.20; const ca=Math.cos(a),sa=Math.sin(a);
        const d2=new V(dir.x*ca-dir.y*sa, dir.x*sa+dir.y*ca); const dmg=28+7*lvl; const spd=760+14*lvl;
        const b=new B(p.p.x,p.p.y,d2,spd,dmg); b.r=5+Math.floor(lvl/2); bullets.push(b);
      }
    },
    Garlic:{icon:'#a0ff99',max:8,level:0,cd:0.16,timer:0,isAura:true,
      radius(){const lvl=Math.max(1,this.level||1); return 56 + lvl*18;},
      dmg(){const lvl=Math.max(1,this.level||1); return 5 + lvl*3;}
    }
  },
  weaponEvo:{
    Hellfire:{icon:'#ff3b30',isAura:false,cd:1.6,timer:0,level:1,fire(){const p=S.p;for(let i=0;i<2;i++){const a=Math.random()*Math.PI*2;const d=new V(Math.cos(a),Math.sin(a)); bullets.push(new B(p.p.x,p.p.y,d,860,38));}}},
    HolyWand:{icon:'#9aa0ff',isAura:false,cd:0.6,timer:0,level:1,fire(){const p=S.p;const t=near();if(!t)return;const d=t.p.clone().sub(p.p).norm(); bullets.push(new B(p.p.x,p.p.y,d,900,18));}}
  },
  passives:{
    Spinach:{icon:'#ff5252',max:5,level:0},
    Duplicator:{icon:'#b388ff',max:2,level:0},
    EmptyTome:{icon:'#90caf9',max:5,level:0}
  }
};
class B extends Ent{constructor(x,y,dir,spd,dmg){super(x,y,4,'#9cdcfe');this.v=dir.clone().mul(spd);this.dmg=dmg;this.life=3;}u(dt){super.u(dt);this.life-=dt;if(this.life<=0)this.dead=true;}}
let bullets=[];

function near(){let best=null,bd=1e9;for(const e of S.en){if(e.dead)continue;const d=e.p.clone().sub(S.p.p).len();if(d<bd){bd=d;best=e;}}return best;}

// Power score & spawn (relative to player position; infinite world)
function powerScore(){ let s=0; for(const k of S.p.slotsW){const w=DB.weapons[k]||DB.weaponEvo[k]; s+=(w.level||1);} for(const k of S.p.slotsP){const p=DB.passives[k]; s+=(p.level||1)*0.8;} return s; }
let spawnAcc=0;
function perSecDynamic(){ const t=S.time, ps=powerScore(); let base=(t<40)?0.6:(t<90)?1.0:(t<150)?1.6:(t<220)?2.2:(t<300)?3.0:3.6; let add=Math.min(2.5, ps*0.12); return base+add; }
function maxActiveEnemies(){ const t=S.time, ps=powerScore(); let cap=40 + t*0.15 + ps*4; return Math.min(280, Math.floor(cap)); }
function eliteChance(){ const t=S.time, ps=powerScore(); if(t<100) return 0.0; if(t<180) return 0.02 + Math.min(0.04, ps*0.003); return 0.05 + Math.min(0.06, ps*0.004); }
function spawnLoop(dt){
  spawnAcc += dt;
  const per = perSecDynamic();
  const every = 1/Math.max(0.1,per);
  while(spawnAcc >= every){
    spawnAcc -= every;
    if(S.en.length >= maxActiveEnemies()) break;
    spawnRing(Math.random()<0.12 ? 'ghost' : 'bat');
    if(Math.random() < eliteChance()) spawnRing('elite');
  }
}
function spawnRing(type){
  const R = Math.max(WIDTH, HEIGHT)*0.75 + 120;
  const a = Math.random()*Math.PI*2;
  const x = S.p.p.x + Math.cos(a)*R;
  const y = S.p.p.y + Math.sin(a)*R;
  S.en.push(new E(x,y,type));
}

// UI: slots with abbreviations
function abbrName(key){ const map={MagicWand:'MW',FireWand:'FW',Garlic:'GL',Hellfire:'HF',HolyWand:'HW',Spinach:'SP',Duplicator:'DP',EmptyTome:'ET'}; return map[key] || (key? key.slice(0,2).toUpperCase() : ''); }
function initSlots(){ elSlots.innerHTML=''; for(let i=0;i<12;i++){ const d=document.createElement('div'); d.className='slot'; d.innerHTML='<i></i><span class=\"lv\"></span>'; elSlots.appendChild(d);} }
function refreshSlots(){
  const slots=elSlots.querySelectorAll('.slot');
  for(let i=0;i<6;i++){ const key=S.p.slotsW[i]; const el=slots[i]; const ic=el.querySelector('i'); let lv=el.querySelector('.lv'); let ab=el.querySelector('.abbr'); if(!ab){ ab=document.createElement('div'); ab.className='abbr'; el.appendChild(ab); }
    if(key){ const cfg=DB.weapons[key]||DB.weaponEvo[key]; ic.style.background=cfg.icon; lv.textContent=(cfg.level||1); ab.textContent=abbrName(key);} else { ic.style.background='#333'; lv.textContent=''; ab.textContent=''; } }
  for(let i=0;i<6;i++){ const key=S.p.slotsP[i]; const el=slots[6+i]; const ic=el.querySelector('i'); let lv=el.querySelector('.lv'); let ab=el.querySelector('.abbr'); if(!ab){ ab=document.createElement('div'); ab.className='abbr'; el.appendChild(ab); }
    if(key){ const cfg=DB.passives[key]; ic.style.background=cfg.icon; lv.textContent=(cfg.level||1); ab.textContent=abbrName(key);} else { ic.style.background='#333'; lv.textContent=''; ab.textContent=''; } }
}

// Upgrade flow (Chinese names in UI)
function openUp(ch){ S._choices=ch.slice(); S._upLeft=5.0; elChoices.innerHTML=''; ch.forEach((it,idx)=>{ const nm = CN[it.key] || it.name || it.key; const div=document.createElement('div'); div.className='choice'; div.innerHTML=`<div class="title">[${idx+1}] ${nm} ${it.level?`Lv.${it.level+1}`:''}</div><div class="desc">${it.desc||''}</div>`; div.onclick=()=>{ take(it); }; elChoices.appendChild(div); }); elUpgrade.style.display='block'; S.showUp=true; }
function closeUp(){ elUpgrade.style.display='none'; S.showUp=false; }
function genChoices(){
  const arr=[];
  for(const k of S.p.slotsW){ const c=DB.weapons[k]||DB.weaponEvo[k]; if(DB.weapons[k] && (c.level||0) < (c.max||8)) arr.push({type:'w',key:k,name:CN[k]||k,level:c.level||0,desc:'升级武器'}); }
  for(const k of S.p.slotsP){ const c=DB.passives[k]; if(c && c.level < c.max) arr.push({type:'p',key:k,name:CN[k]||k,level:c.level,desc:'升级被动'}); }
  if(S.p.slotsW.length<6){ for(const k of Object.keys(DB.weapons)){ if(!S.p.slotsW.includes(k)) arr.push({type:'w',key:k,name:CN[k]||k,level:0,desc:'获得新武器'}); } }
  if(S.p.slotsP.length<6){ for(const k of Object.keys(DB.passives)){ if(!S.p.slotsP.includes(k)) arr.push({type:'p',key:k,name:CN[k]||k,level:0,desc:'获得新被动'}); } }
  const out=[]; for(let i=0;i<3&&arr.length>0;i++){ const idx=Math.floor(Math.random()*arr.length); out.push(arr.splice(idx,1)[0]); } return out;
}
function applyPassives(){ S.p.cdMul=1; S.p.proj=1; for(const k of S.p.slotsP){ const c=DB.passives[k]; for(let i=0;i<c.level;i++){ if(k==='Duplicator') S.p.proj=(S.p.proj||1)+1; if(k==='EmptyTome') S.p.cdMul*=0.90; } } }
function evo(){ const fw=DB.weapons['FireWand'], sp=DB.passives['Spinach']; if(S.p.slotsW.includes('FireWand')&&fw.level>=fw.max&&sp.level>=1&&!S.p.slotsW.includes('Hellfire')){ S.p.slotsW=S.p.slotsW.map(k=>k==='FireWand'?'Hellfire':k); DB.weaponEvo['Hellfire'].level=1; toast('地狱火 进化',1.4); } const mw=DB.weapons['MagicWand'], et=DB.passives['EmptyTome']; if(S.p.slotsW.includes('MagicWand')&&mw.level>=mw.max&&et.level>=1&&!S.p.slotsW.includes('HolyWand')){ S.p.slotsW=S.p.slotsW.map(k=>k==='MagicWand'?'HolyWand':k); DB.weaponEvo['HolyWand'].level=1; toast('圣魔杖 进化',1.4); } }
function take(it){
  let label='';
  if(it.type==='w'){
    const c=DB.weapons[it.key] || DB.weaponEvo[it.key];
    const name = CN[it.key] || it.key;
    if(DB.weapons[it.key]){ if(!S.p.slotsW.includes(it.key)){ S.p.slotsW.push(it.key); c.level=1; c.timer=0; label=`获得 ${name}`; } else { c.level++; label=`${name} Lv.${c.level}`; } }
    else if(DB.weaponEvo[it.key]){ if(!S.p.slotsW.includes(it.key)){ S.p.slotsW.push(it.key); c.level=(c.level||1); label=`进化 ${name}`; } else { c.level++; label=`${name} Lv.${c.level}`; } }
  }else{
    const c=DB.passives[it.key]; const name = CN[it.key] || it.key;
    if(!S.p.slotsP.includes(it.key)){ S.p.slotsP.push(it.key); c.level=1; label=`获得 被动：${name}`; } else { c.level++; label=`被动：${name} Lv.${c.level}`; }
    applyPassives();
  }
  evo(); refreshSlots(); closeUp(); toast(label,1.6);
}
function levelUp(){ S.p.lv++; S.p.exp=0; S.p.next = EXP[Math.min(S.p.lv-1, EXP.length-1)] || (S.p.next+10); elLv.textContent = S.p.lv; openUp(genChoices()); }

// Shop (Tab): sell next level only; price doubles by current level (Lv1=15, Lv2=30, Lv3=60...)
function toggleShop(){
  if(S.over) return;
  S.shop = !S.shop;
  if(S.shop){ S.paused = true; elPause.style.display='flex'; buildShop(); elShop.style.display='block'; }
  else { elShop.style.display='none'; S.paused = false; elPause.style.display='none'; }
}
function buildShop(){
  elShopGold.textContent = S.p.gold;
  elShopList.innerHTML = '';
  const items=[];
  for(const k of Object.keys(DB.weapons)){
    const w=DB.weapons[k]; const owned=S.p.slotsW.includes(k); const lv=w.level||0; const max=w.max||8;
    if(!owned || lv<max){
      const price = 15 * Math.pow(2, lv); // Lv1=15, Lv2=30, Lv3=60...
      items.push({type:'w', key:k, name:CN[k]||k, owned, lv, max, price});
    }
  }
  for(const k of Object.keys(DB.passives)){
    const p=DB.passives[k]; const owned=S.p.slotsP.includes(k); const lv=p.level||0; const max=p.max||5;
    if(!owned || lv<max){
      const price = 15 * Math.pow(2, lv);
      items.push({type:'p', key:k, name:CN[k]||k, owned, lv, max, price});
    }
  }
  for(const it of items){
    const row=document.createElement('div'); row.className='item';
    const name=document.createElement('div'); name.className='name'; name.textContent = `${it.name} → Lv.${it.lv+1}`;
    const meta=document.createElement('div'); meta.className='meta'; meta.textContent = it.type==='w'?'武器':'被动';
    const right=document.createElement('div'); right.innerHTML = `<span class="cost">¥${it.price}</span>`;
    const buy=document.createElement('button'); buy.className='buy'; buy.textContent = '购买';
    buy.disabled = S.p.gold < it.price;
    buy.onclick = ()=>{
      if(S.p.gold < it.price) return;
      S.p.gold -= it.price; elGold.textContent = S.p.gold; elShopGold.textContent = S.p.gold;
      if(it.type==='w'){
        const c=DB.weapons[it.key];
        if(!S.p.slotsW.includes(it.key)){ S.p.slotsW.push(it.key); c.level=1; c.timer=0; toast(`获得 ${it.name}`,1.4); }
        else { c.level++; toast(`${it.name} Lv.${c.level}`,1.4); }
      } else {
        const c=DB.passives[it.key];
        if(!S.p.slotsP.includes(it.key)){ S.p.slotsP.push(it.key); c.level=1; toast(`获得 被动：${it.name}`,1.4); }
        else { c.level++; toast(`被动：${it.name} Lv.${c.level}`,1.4); }
        applyPassives();
      }
      evo(); refreshSlots(); buildShop();
    };
    elShopList.appendChild(row);
    elShopList.appendChild(name);
    elShopList.appendChild(meta);
    elShopList.appendChild(right);
    elShopList.appendChild(buy);
  }
}

// Toast
function toast(msg,dur=1.2){ (window._toasts=window._toasts||[]).push({msg,t:dur}); }

// Panels & pause
function togglePause(){
  if(S.over) return;
  S.paused = !S.paused;
  elPause.style.display = S.paused ? 'flex' : 'none';
  if(S.paused){ elShop.style.display='none'; S.shop=false; }
}

// Combat
class Bullet extends Ent{ constructor(x,y,dir,spd,dmg){ super(x,y,4,'#9cdcfe'); this.v=dir.clone().mul(spd); this.dmg=dmg; this.life=3; } u(dt){ super.u(dt); this.life-=dt; if(this.life<=0) this.dead=true; } }
function bulletHits(){
  for(const b of bullets){
    if(b.dead) continue;
    for(const e of S.en){
      if(e.dead) continue;
      if(hit(b,e)){
        let dmg=b.dmg; const sp=DB.passives['Spinach']; if(sp&&sp.level>0) dmg*=(1+0.10*sp.level);
        e.hp -= Math.round(dmg); b.dead = true;
        if(e.hp<=0){
          e.dead = true;
          if(Math.random() < (e.elite? 0.35 : 0.70)){
            S.xp.push(new XP(e.p.x, e.p.y, e.exp));
          } else {
            const val = e.elite ? 10 : (3 + Math.floor(Math.random()*3));
            S.coins.push(new Coin(e.p.x, e.p.y, val));
          }
          if(e.elite && Math.random() < 0.55 && !S.chest){ S.chest = new Chest(e.p.x, e.p.y); }
        }
        break;
      }
    }
  }
} // elite 55% chest chance
function playerHits(){ if(S.p.inv>0) return; for(const e of S.en){ if(!e.dead && hit(e,S.p)){ S.p.hp-=1; S.p.inv=1; if(S.p.hp<=0) S.over=true; break; } } }
function pickupXP(){ for(const x of S.xp){ if(!x.dead && hit(x,S.p)){ x.dead=true; S.p.exp += x.val||1; if(S.p.exp>=S.p.next) levelUp(); } } }
function pickupCoins(){ for(const c of S.coins){ if(!c.dead && hit(c,S.p)){ c.dead=true; S.p.gold += c.val||1; elGold.textContent = S.p.gold; } } }
function pickupChest(){ if(!S.chest) return; if(hit(S.chest,S.p)){ const ch=genChoices(); if(ch.length===0){ S.chest=null; return; } const reward=choose(ch); elChestItem.textContent=`获得：${CN[reward.key]||reward.name||reward.key} ${reward.level?`Lv.${reward.level+1}`:''}`; elChest.style.display='block'; S._chestLeft=3.0; window._chestAccept=()=>{ take(reward); elChest.style.display='none'; S.chest=null; }; elChestBtn.onclick=window._chestAccept; } }

// Update/Draw (camera centers on player → infinite world)
let last=performance.now();
function update(dt){
  if(S.over) return;
  if(S.paused || S.shop || S.showUp || elChest.style.display==='block') return;
  S.time+=dt; spawnLoop(dt); S.p.u(dt);
  for(const key of S.p.slotsW){
    const cfg=DB.weapons[key] || DB.weaponEvo[key];
    cfg.timer -= dt; let cd=(cfg.cd||1); const wLvl=(cfg.level||1); if(!cfg.isAura){ cd=Math.max(0.20, cd*(1 - 0.075*wLvl)); } cd*=S.p.cdMul;
    if(cfg.isAura){ if(cfg.timer<=0){ cfg.timer=cd; for(const e of S.en){ if(e.dead)continue; const d=e.p.clone().sub(S.p.p).len(); if(d<=cfg.radius()){ e.hp-=cfg.dmg(); if(e.hp<=0){ e.dead=true; S.xp.push(new XP(e.p.x,e.p.y,1)); } } } } }
    else { if(cfg.timer<=0){ cfg.timer=cd; let n=Math.max(1,S.p.proj||1); if(key==='MagicWand'||key==='HolyWand') n=1; const t=near(); const dir=t?t.p.clone().sub(S.p.p).norm():new V(1,0); const spread=Math.min(Math.PI/6,0.12*(n-1)); for(let i=0;i<n;i++){ const a=(i-(n-1)/2)*spread; const ca=Math.cos(a),sa=Math.sin(a); const d2=new V(dir.x*ca-dir.y*sa, dir.x*sa+dir.y*ca); bullets.push(new B(S.p.p.x,S.p.p.y,d2,800, key==='FireWand'?38:14)); } } }
  }
  for(const e of S.en) e.u(dt,S.p); for(const b of bullets) b.u(dt); for(const x of S.xp) x.u(dt,S.p); for(const c of S.coins) c.u(dt,S.p);
  bulletHits(); playerHits(); pickupXP(); pickupCoins(); pickupChest();
  S.en=S.en.filter(e=>!e.dead); bullets=bullets.filter(b=>!b.dead); S.xp=S.xp.filter(x=>!x.dead); S.coins=S.coins.filter(c=>!c.dead);
  const m=Math.floor(S.time/60), s=Math.floor(S.time%60); elTime.textContent = `${m}:${s.toString().padStart(2,'0')}`; elGold.textContent = S.p.gold; elExp.style.width = `${(S.p.exp/S.p.next)*100}%`;
}
function draw(){
  // Comfortable static background (no camera movement)
  const g = ctx.createRadialGradient(WIDTH/2, HEIGHT/2, 0, WIDTH/2, HEIGHT/2, Math.max(WIDTH, HEIGHT)*0.7);
  g.addColorStop(0, '#141416'); g.addColorStop(1, '#0f0f11');
  ctx.fillStyle = g; ctx.fillRect(0,0,WIDTH,HEIGHT);
  ctx.globalAlpha = 0.08; for(let y=0; y<HEIGHT; y+=32){ for(let x=(y%64===0?0:16); x<WIDTH; x+=32){ ctx.fillStyle='#ffffff'; ctx.fillRect(x,y,2,2);} } ctx.globalAlpha = 1;

  const off = new V(WIDTH/2 - S.p.p.x, HEIGHT/2 - S.p.p.y);
  if(S.chest) S.chest.d(off);
  for(const x of S.xp) x.d(off);
  for(const c of S.coins) c.d(off);
  for(const e of S.en) e.d(off);
  for(const b of bullets) b.d(off);
  S.p.d(off);

  if(S.p.slotsW.includes('Garlic')){ const g=DB.weapons.Garlic; ctx.globalAlpha=0.15; ctx.beginPath(); ctx.arc(S.p.p.x+off.x,S.p.p.y+off.y,g.radius(),0,Math.PI*2); ctx.fillStyle='#a0ff99'; ctx.fill(); ctx.globalAlpha=1; }

  const toasts=(window._toasts=window._toasts||[]);
  for(let i=toasts.length-1;i>=0;i--){ const t=toasts[i]; t.t-=0.033; if(t.t<=0){ toasts.splice(i,1); continue; }
    ctx.globalAlpha=Math.min(1,t.t); ctx.fillStyle='#000000aa'; ctx.fillRect(WIDTH/2-220, 16+28*i, 440, 24);
    ctx.globalAlpha=1; ctx.fillStyle='#ffd04d'; ctx.font='18px sans-serif'; ctx.textAlign='center'; ctx.fillText(t.msg, WIDTH/2, 34+28*i); ctx.textAlign='left';
  }

  if(S.showUp){ ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.fillRect(0,0,WIDTH,60); ctx.fillStyle='#fff'; ctx.font='20px sans-serif'; ctx.textAlign='center'; ctx.fillText(`暂停：请选择升级 (1/2/3)`, WIDTH/2, 38); ctx.textAlign='left'; }
  if(elChest.style.display==='block'){ ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.fillRect(0,64,WIDTH,60); ctx.fillStyle='#fff'; ctx.font='20px sans-serif'; ctx.textAlign='center'; ctx.fillText(`宝箱：空格/回车`, WIDTH/2, 100); ctx.textAlign='left'; }
  if(S.over){ ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.fillRect(0,0,WIDTH,HEIGHT); ctx.fillStyle='#fff'; ctx.font='42px sans-serif'; ctx.textAlign='center'; ctx.fillText('你已死亡', WIDTH/2, HEIGHT/2 - 20); ctx.font='22px sans-serif'; ctx.fillText('按 R 重来 · 或点击屏幕', WIDTH/2, HEIGHT/2 + 16); ctx.textAlign='left'; }
}
function loop(ts){
  const now=ts||performance.now(); const dt=Math.min(0.033,(now-last)/1000); last=now;
  if(!(S.showUp || elChest.style.display==='block') && !S.paused && !S.shop){ update(dt); }
  draw(); requestAnimationFrame(loop);
}

// Reset & Init
function resetGame(){
  S.en=[]; S.xp=[]; S.coins=[]; S.chest=null; S.showUp=false; elUpgrade.style.display='none'; elChest.style.display='none'; S.paused=false; elPause.style.display='none';
  S.p=new P(); S.p.slotsW=[]; S.p.slotsP=[]; S.p.slotsW.push('MagicWand'); DB.weapons.MagicWand.level=1; DB.weapons.MagicWand.timer=0;
  bullets=[]; initSlots(); refreshSlots(); S.time=0; S.over=false;
}
function initGame(){
  initSlots();
  S.p.slotsW.push('MagicWand'); DB.weapons.MagicWand.level=1; DB.weapons.MagicWand.timer=0;
  refreshSlots();
}

initGame();
requestAnimationFrame(loop);
})();