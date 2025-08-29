// IT Rush: Desi Runner - repo-ready
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const DPR = Math.max(1, Math.floor(window.devicePixelRatio || 1));
  let W = canvas.clientWidth, H = canvas.clientHeight;
  function resize(){ W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * DPR; canvas.height = H * DPR; ctx.setTransform(DPR,0,0,DPR,0,0); }
  window.addEventListener('resize', resize); resize();

  const scoreEl = document.getElementById('score');
  const statusEl = document.getElementById('status');
  const startOverlay = document.getElementById('startOverlay');
  const howOverlay = document.getElementById('howOverlay');
  const overOverlay = document.getElementById('overOverlay');
  const boardOverlay = document.getElementById('boardOverlay');
  const startBtn = document.getElementById('startBtn');
  const howBtn = document.getElementById('howBtn');
  const backBtn = document.getElementById('backBtn');
  const restartBtn = document.getElementById('restartBtn');
  const overBoardBtn = document.getElementById('overBoardBtn');
  const boardBtn = document.getElementById('boardBtn');
  const closeBoardBtn = document.getElementById('closeBoardBtn');
  const shareBtn = document.getElementById('shareBtn');
  const boardList = document.getElementById('boardList');
  const toast = document.getElementById('toast');
  const nameInput = document.getElementById('nameInput');
  const overMsg = document.getElementById('overMsg');

  function pop(msg){ toast.textContent = msg; toast.classList.add('show'); setTimeout(()=>toast.classList.remove('show'), 1100); }

  let playerName = 'Player';
  const LB_KEY = 'it_rush_lb_v3';
  function loadLB(){ try { return JSON.parse(localStorage.getItem(LB_KEY)) || [] } catch(e){ return [] } }
  function saveLB(arr){ localStorage.setItem(LB_KEY, JSON.stringify(arr)) }
  function showBoard(){ const data = loadLB(); let out=' RANK  SCORE   NAME\n'; data.slice(0,10).forEach((r,i)=>{ out += `${String(i+1).padStart(5)}  ${String(r.score).padStart(6)}  ${r.name}\n`; }); boardList.textContent = out; boardOverlay.style.display='flex'; }

  startBtn.onclick = () => { playerName = (nameInput.value||'').trim() || 'Player'; startOverlay.style.display='none'; startGame(); };
  howBtn.onclick = () => howOverlay.style.display='flex';
  backBtn.onclick = () => howOverlay.style.display='none';
  restartBtn.onclick = () => { overOverlay.style.display='none'; reset(); };
  overBoardBtn.onclick = () => showBoard();
  boardBtn.onclick = () => showBoard();
  closeBoardBtn.onclick = () => boardOverlay.style.display='none';
  shareBtn.onclick = async () => { try { await navigator.clipboard.writeText(location.href); pop('Link copied!'); } catch(e){ pop('Copy failed'); } };

  const lanes = [-1,0,1];
  const laneOffset = () => Math.min(90, Math.max(60, Math.floor(W * 0.14)));
  const trackX = () => Math.floor(W/2);
  const groundY = () => Math.floor(H*0.82);

  let gameOver=false, score=0, speed=6, lastSpawn=0, spawnInterval=900, objs=[], started=false;

  const player = { lane:0, x:trackX(), y:groundY(), w:44, h:64, vy:0, onGround:true, sliding:false, slideTimer:0, invincible:0, muteMeetings:0 };

  function reset(){
    gameOver=false; score=0; speed=6; lastSpawn=0; spawnInterval=900; objs=[];
    player.lane=0; player.x=trackX(); player.y=groundY(); player.vy=0; player.onGround=true; player.sliding=false; player.slideTimer=0; player.invincible=0; player.muteMeetings=0;
    statusEl.textContent = 'Go!';
    started = true;
  }

  function startGame(){ reset(); }

  let keys={};
  window.addEventListener('keydown',e=>{
    keys[e.key]=true;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key)) e.preventDefault();
  },{passive:false});
  window.addEventListener('keyup',e=>keys[e.key]=false,{passive:true});

  let touchStart=null;
  canvas.addEventListener('touchstart',e=>{e.preventDefault(); touchStart={x:e.changedTouches[0].clientX,y:e.changedTouches[0].clientY};},{passive:false});
  canvas.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
  canvas.addEventListener('touchend',e=>{
    e.preventDefault();
    if(!touchStart) return;
    const dx=e.changedTouches[0].clientX-touchStart.x;
    const dy=e.changedTouches[0].clientY-touchStart.y;
    const min=40;
    if(Math.abs(dx)>Math.abs(dy)){
      if(Math.abs(dx)>=min){ if(dx>0) laneRight(); else laneLeft(); }
    } else {
      if(Math.abs(dy)>=min){ if(dy<0) jump(); else slide(); }
    }
    touchStart=null;
  },{passive:false});

  function laneLeft(){ player.lane=Math.max(-1,player.lane-1); pop('◀ Lane'); }
  function laneRight(){ player.lane=Math.min(1,player.lane+1); pop('Lane ▶'); }
  function jump(){ if(player.onGround){ player.vy=-13; player.onGround=false; pop('Jump!'); } }
  function slide(){ if(player.onGround && !player.sliding){ player.sliding=true; player.slideTimer=420; pop('Slide!'); } }

  function handleInput(){
    if(keys['ArrowLeft']){ laneLeft(); keys['ArrowLeft']=false; }
    if(keys['ArrowRight']){ laneRight(); keys['ArrowRight']=false; }
    if(keys['ArrowUp']){ jump(); keys['ArrowUp']=false; }
    if(keys['ArrowDown']){ slide(); keys['ArrowDown']=false; }
    if(keys[' '] && gameOver){ overOverlay.style.display='none'; reset(); keys[' ']=false; }
  }

  const TYPES={ obstacle:'obstacle', powerup:'powerup' };
  const OBSTACLES=[
    { id:'zscaler', label:'Zscaler\nDisconnected', color:'#0ea5e9', meeting:false, quip:'Zscaler bola: Aaj nahi hoga login 😅' },
    { id:'teams', label:'Teams\nRingtone', color:'#6366f1', meeting:true, quip:'Teams ring bajti hi ja rahi hai… kab khatam hoga?' },
    { id:'appraisal', label:'Appraisal\nForms', color:'#f59e0b', meeting:false, quip:'Form bharte bharte saal nikal gaya!' },
    { id:'escalation', label:'Escalation\nMail', color:'#ef4444', meeting:false, quip:'Client: “URGENT plz respond!!!”' },
    { id:'deadline', label:'Deadline', color:'#dc2626', meeting:false, quip:'Deadline ne kaat diya! EOD ka matlab kab?' },
    { id:'rent', label:'House\nRent', color:'#334155', meeting:false, quip:'Landlord: Rent due beta.' },
    { id:'emi', label:'EMI Due', color:'#475569', meeting:false, quip:'EMI ne pakad liya—minimum due se kuchh nahi hota!' },
    { id:'bug', label:'Prod Bug', color:'#22c55e', meeting:false, quip:'Prod me bug! Weekend gaya…' }
  ];
  const POWERUPS=[
    { id:'chai', label:'Cutting Chai', color:'#22c55e', effect:'boost', quip:'+20 — Chai se sab hoga ☕' },
    { id:'wfh', label:'WFH Pass', color:'#2563eb', effect:'invincible', quip:'WFH OP — 9s shield 🏠' },
    { id:'phones', label:'Headphones', color:'#0ea5e9', effect:'mute', quip:'🎧 Meetings muted for 9s' },
    { id:'salary', label:'Salary\nCredit', color:'#a3e635', effect:'bonus', quip:'+120 — Salary aayi… aur gayi!' }
  ];

  function spawnRow(){
    const lanesIdx=[-1,0,1];
    const blockLane=lanesIdx[Math.floor(Math.random()*lanesIdx.length)];
    for(const L of lanesIdx){
      const x=trackX()+L*laneOffset();
      const y=-60;
      if(L===blockLane){
        const ob=OBSTACLES[Math.floor(Math.random()*OBSTACLES.length)];
        createObj(TYPES.obstacle, ob, x, y);
      } else {
        if(Math.random()<0.45){
          const pu=POWERUPS[Math.floor(Math.random()*POWERUPS.length)];
          createObj(TYPES.powerup, pu, x, y);
        }
      }
    }
  }
  function createObj(kind, proto, x, y){
    const w=76,h=76;
    objs.push({ kind, id:proto.id, label:proto.label, color:proto.color, meeting:!!proto.meeting, quip:proto.quip||'', x, y, w, h, vy:speed+Math.random()*1.5 });
  }

  function rectsCollide(a,b){ return a.x-a.w/2 < b.x+b.w/2 && a.x+a.w/2 > b.x-b.w/2 && a.y-a.h/2 < b.y+b.h/2 && a.y+a.h/2 > b.y-b.h/2; }

  function update(dt){
    handleInput();
    const targetX = trackX() + player.lane * laneOffset();
    player.x += (targetX - player.x) * Math.min(1, dt*0.02*12);

    if(!player.onGround){
      player.vy += 28 * dt/1000;
      player.y += player.vy;
      if(player.y >= groundY()){ player.y = groundY(); player.vy=0; player.onGround=true; }
    }
    if(player.sliding){ player.slideTimer -= dt; if(player.slideTimer<=0) player.sliding=false; }

    if(player.invincible>0) player.invincible-=dt;
    if(player.muteMeetings>0) player.muteMeetings-=dt;

    lastSpawn += dt;
    if(lastSpawn >= spawnInterval){
      lastSpawn=0; spawnRow();
      spawnInterval = Math.max(520, spawnInterval - 4);
      speed = Math.min(14, speed + 0.02);
    }

    for(const o of objs) o.y += o.vy;
    objs = objs.filter(o => o.y - o.h/2 < H + 40);

    const pbox = { x:player.x, y:player.y - (player.sliding?24:0), w:player.w, h:player.sliding? player.h*0.55 : player.h };

    for(let i=objs.length-1;i>=0;i--){
      const o=objs[i];
      const obox={x:o.x,y:o.y,w:o.w,h:o.h};
      if(!rectsCollide(pbox,obox)) continue;

      if(o.kind===TYPES.obstacle){
        const meetingBlocked = o.meeting && player.muteMeetings>0;
        const invuln = player.invincible>0;
        if(meetingBlocked || invuln){
          score += 5; objs.splice(i,1); statusEl.textContent = meetingBlocked? 'Headphones saved you 🎧' : 'WFH shield 💪';
        } else {
          gameOver = true;
          const quip = (o.quip || 'Game Over');
          statusEl.textContent = quip + ' — press Restart';
          overMsg.textContent = quip;
          const lb = loadLB(); lb.push({ name: playerName, score: Math.floor(score), ts: Date.now() }); lb.sort((a,b)=>b.score-a.score); if(lb.length>50) lb.length=50; saveLB(lb);
          overOverlay.style.display='flex';
        }
      } else {
        if(o.id==='chai'){ score+=20; speed=Math.min(16, speed+0.6); statusEl.textContent='Cutting chai boost ☕'; pop(o.quip||'+20'); }
        else if(o.id==='wfh'){ player.invincible=9000; statusEl.textContent='WFH pass: 9s invincible 🏠'; pop(o.quip||'Shield'); }
        else if(o.id==='phones'){ player.muteMeetings=9000; statusEl.textContent='Meetings muted for 9s 🎧'; pop(o.quip||'Muted'); }
        else if(o.id==='salary'){ score+=120; statusEl.textContent='Salary credited 💰 (already gone to EMI)'; pop(o.quip||'Bonus'); }
        objs.splice(i,1);
      }
    }

    score += dt * 0.02 * (1 + speed*0.08);
    scoreEl.textContent = String(Math.floor(score));
  }

  function draw(){
    const g = ctx.createLinearGradient(0,0,0,H); g.addColorStop(0,'#0b1220'); g.addColorStop(1,'#111827'); ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    const roadW=Math.min(W*0.8, 360), roadX=(W-roadW)/2; ctx.fillStyle='#0f172a'; ctx.fillRect(roadX,0,roadW,H);
    ctx.strokeStyle='#1f2937'; ctx.lineWidth=3; for(let i=0;i<3;i++){ const x=trackX()+(i-1)*laneOffset(); ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
    const stripeH=24, stripeGap=30, t=(performance.now()/10)%(stripeH+stripeGap); ctx.fillStyle='#172036'; for(let y=-t;y<H;y+=stripeH+stripeGap){ ctx.fillRect(roadX+8,y,roadW-16,stripeH); }

    const px=player.x-player.w/2, py=player.y-player.h/2;
    ctx.fillStyle='#60a5fa';
    ctx.fillRect(px, py+(player.sliding?player.h*0.45:0), player.w, player.sliding? player.h*0.55 : player.h);
    ctx.fillStyle='#f59e0b'; ctx.fillRect(px+player.w-10, py+10, 10, 18);
    ctx.fillStyle='#e5e7eb'; ctx.fillRect(px+14, py-14, 16, 12);
    if(player.invincible>0){ ctx.strokeStyle='#2563eb'; ctx.lineWidth=4; ctx.strokeRect(px-6,py-6,player.w+12,player.h+12); }
    if(player.muteMeetings>0){ ctx.strokeStyle='#0ea5e9'; ctx.lineWidth=3; ctx.strokeRect(px-12,py-12,player.w+24,player.h+24); }

    for(const o of objs){
      ctx.fillStyle=o.color||'#64748b'; ctx.fillRect(o.x-o.w/2,o.y-o.h/2,o.w,o.h);
      ctx.fillStyle='#0f172a'; ctx.font='bold 12px system-ui, sans-serif'; ctx.textAlign='center';
      const lines=String(o.label||'').split('\n'); lines.forEach((ln,i)=>ctx.fillText(ln,o.x,o.y-6+i*14));
    }

    if(!started){
      ctx.fillStyle='#94a3b8'; ctx.font='12px system-ui, sans-serif'; ctx.textAlign='center';
      ctx.fillText('Swipe or use arrow keys. Avoid obstacles, collect power-ups.', W/2, H-16);
    }
  }

  let last = performance.now();
  function loop(now){ const dt=Math.min(50, now-last); last=now; if(started && !gameOver) update(dt); draw(); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
})();