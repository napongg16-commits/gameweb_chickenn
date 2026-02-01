document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  // Grid and lanes
  const laneHeight = 64;
  const lanesTotal = Math.floor((H - 120) / laneHeight);
  const lanes = [];
  const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  let currentDayIndex = 0; // start Monday
  let week = 1;
  let raining = false;
  let rainTimer = 0;
  let gameOver = false;

  // Player (chicken)
  const cols = Math.floor(W / 40);
  const player = {
    gridX: Math.floor(cols/2),
    gridY: lanesTotal, // start bottom (safe ground)
    size: 32,
    x: 0, y: 0,
    vx:0, vy:0,
    sliding: false
  };

  // Cars
  let cars = [];

  // Audio (simple tick loop for "music")
  let audioCtx = null;
  let musicInterval = null;
  let musicTempo = 600; // ms between ticks

  function initAudio(){
    if(!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if(audioCtx.state === 'suspended') audioCtx.resume();
    startMusic();
  }
  function startMusic(){
    stopMusic();
    if(!audioCtx) return;
    musicInterval = setInterval(()=> {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'square';
      o.frequency.value = (days[currentDayIndex]==='Fri') ? 880 : 440;
      g.gain.value = 0.06;
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + 0.08);
    }, Math.max(120, musicTempo * (days[currentDayIndex]==='Fri' ? 0.7 : 1)));
  }
  function stopMusic(){ if(musicInterval) clearInterval(musicInterval); musicInterval=null;}

  // Build lanes
  function resetLanes(){
    lanes.length = 0;
    for(let i=0;i<lanesTotal;i++){
      const dir = (i%2===0)?1:-1;
      const baseSpeed = 1 + Math.random()*1.2 + (i/10);
      lanes.push({
        y: 60 + i*laneHeight,
        speed: baseSpeed,
        dir,
        density: 0.008 + (i*0.0005)
      });
    }
  }

  function spawnCars(){
    lanes.forEach((lane, i) => {
      const dayMod = (days[currentDayIndex]==='Mon') ? 1.8 : 1;
      if(Math.random() < lane.density * dayMod * (raining?1.2:1)){
        const h = laneHeight*0.7;
        const w = 40 + Math.random()*60;
        const dir = lane.dir;
        const x = (dir>0) ? -w : W + w;
        cars.push({
          x, y: lane.y + (laneHeight-h)/2 + 6,
          w, h,
          speed: lane.speed * (days[currentDayIndex]==='Fri' ? 1.4 : 1) * (1 + Math.random()*0.6),
          dir,
          color: `hsl(${(i*40)%360},70%,50%)`
        });
      }
    });
  }

  function resetGame(){
    cars = [];
    week = 1;
    currentDayIndex = 0;
    raining = false;
    rainTimer = 0;
    gameOver = false;
    resetLanes();
    player.gridX = Math.floor(cols/2);
    player.gridY = lanesTotal;
    player.vx = player.vy = 0;
    player.x = player.gridX * 40 + (40-player.size)/2;
    player.y = 60 + player.gridY*laneHeight + (laneHeight-player.size)/2;
    // do NOT force initAudio(); wait for user gesture
    stopMusic();
  }

  // Controls
  const keys = {};            // current held keys (for continuous state)
  const holdTimers = {};      // frames held per key for repeat movement
  const repeatDelay = 8;      // frames between repeated moves when holding

  function handleMoveKey(k){
    if(gameOver) return;
    let moved = false;
    if(k === 'w' && player.gridY > 0){
      player.gridY -= 1; moved = true;
      player.vy = -8; player.vx *= 0.3;
    } else if(k === 's' && player.gridY < lanesTotal){
      player.gridY += 1; moved = true;
      player.vy = 8; player.vx *= 0.3;
    } else if(k === 'a' && player.gridX > 0){
      player.gridX -= 1; moved = true;
      player.vx = -8; player.vy *= 0.3;
    } else if(k === 'd' && player.gridX < cols-1){
      player.gridX += 1; moved = true;
      player.vx = 8; player.vy *= 0.3;
    }
    if(moved && k === 'w'){
      week += 1;
      currentDayIndex = (currentDayIndex + 1) % days.length;
      if(Math.random() < 0.25) { raining = !raining; rainTimer = Math.floor(120 + Math.random()*240); }
      startMusic();
    }
    if(player.gridY === 0){
      week += 1;
      currentDayIndex = (currentDayIndex + 1) % days.length;
      player.gridY = lanesTotal;
      player.x = player.gridX * 40 + (40-player.size)/2;
      player.y = 60 + player.gridY*laneHeight + (laneHeight-player.size)/2;
    }
  }

  window.addEventListener('keydown', e => {
    const raw = e.key;
    const k = raw.length === 1 ? raw.toLowerCase() : raw.toLowerCase(); // normalize
    if(k === 'r' && gameOver) { resetGame(); return; }
    // accept WASD and arrow keys
    const moveKeys = { 'w':'w','a':'a','s':'s','d':'d', 'arrowup':'w','arrowleft':'a','arrowdown':'s','arrowright':'d' };
    if(moveKeys[k]){
      e.preventDefault();
      const mk = moveKeys[k];
      if(!audioCtx) initAudio();
      if(!keys[mk]){ // first press -> immediate move
        handleMoveKey(mk);
        holdTimers[mk] = 0;
      }
      keys[mk] = true;
    }
  });
  window.addEventListener('keyup', e => {
    const raw = e.key;
    const k = raw.length === 1 ? raw.toLowerCase() : raw.toLowerCase();
    const moveKeys = { 'w':'w','a':'a','s':'s','d':'d', 'arrowup':'w','arrowleft':'a','arrowdown':'s','arrowright':'d' };
    if(moveKeys[k]){
      const mk = moveKeys[k];
      keys[mk] = false;
      delete holdTimers[mk];
    }
  });

  function stepPlayer(){
    // handle held-key repeats (move every repeatDelay frames)
    for(const k of ['w','a','s','d']){
      if(keys[k]){
        holdTimers[k] = (holdTimers[k] || 0) + 1;
        if(holdTimers[k] >= repeatDelay){
          handleMoveKey(k);
          holdTimers[k] = 0;
        }
      }
    }
    // Smoothly move towards grid target; grid changes now happen on keydown handler
    player.gridX = Math.max(0, Math.min(cols-1, player.gridX));
    player.gridY = Math.max(0, Math.min(lanesTotal, player.gridY));
    const targetX = player.gridX * 40 + (40-player.size)/2;
    const targetY = 60 + player.gridY*laneHeight + (laneHeight-player.size)/2;
    if(raining){
      player.x += player.vx;
      player.y += player.vy;
      player.vx *= 0.92; player.vy *= 0.92;
      player.x += (targetX - player.x) * 0.12;
      player.y += (targetY - player.y) * 0.12;
    } else {
      player.x += (targetX - player.x) * 0.6;
      player.y += (targetY - player.y) * 0.6;
      player.vx *= 0.85; player.vy *= 0.85;
    }
  }

  function updateCars(){
    cars.forEach(c => { c.x += c.speed * c.dir; });
    cars = cars.filter(c => c.x + c.w > -100 && c.x < W + 100);
    if(Math.random() < 0.25) spawnCars();
  }

  function checkCollisions(){
    if(player.gridY < lanesTotal){
      const px = player.x, py = player.y, ps = player.size;
      for(const c of cars){
        if(py + ps > c.y && py < c.y + c.h && px + ps > c.x && px < c.x + c.w){
          gameOver = true;
          stopMusic();
        }
      }
    }
  }

  function draw(){
    ctx.fillStyle = '#223';
    ctx.fillRect(0,0,W,H);

    ctx.fillStyle = '#88c';
    ctx.fillRect(0,0,W,60);

    for(let i=0;i<lanes.length;i++){
      const l = lanes[i];
      ctx.fillStyle = (i%2===0)?'#2b2b2b':'#242424';
      ctx.fillRect(0,l.y,W,laneHeight-6);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for(let x=0;x<W;x+=40){
        const offset = (Date.now()/100)%40;
        ctx.moveTo(x + offset, l.y + laneHeight*0.5);
        ctx.lineTo(x+20 + offset, l.y + laneHeight*0.5);
      }
      ctx.stroke();
    }

    cars.forEach(c => {
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '12px sans-serif';
      ctx.fillText('deadline', c.x + 6, c.y + 16);
    });

    if(raining){
      ctx.fillStyle = 'rgba(200,220,255,0.06)';
      ctx.fillRect(0,0,W,H);
      ctx.strokeStyle = 'rgba(200,220,255,0.25)';
      for(let i=0;i<120;i++){
        const rx = (i*91) % W + (Date.now()/5)%W;
        const ry = (i*31)%H + (Date.now()/7)%H;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx+2, ry+8);
        ctx.stroke();
      }
    }

    ctx.fillStyle = '#ffcc33';
    ctx.fillRect(player.x, player.y, player.size, player.size);
    ctx.fillStyle = '#c33';
    ctx.fillRect(player.x + player.size*0.6, player.y + player.size*0.2, 4, 4);

    const info = document.getElementById('info');
    info.innerHTML = `Week: ${week} • Day: ${days[currentDayIndex]} • Rain: ${raining ? 'Yes (slippery)' : 'No'} ${gameOver ? ' • DEADLINE HIT! Press R to restart' : ''}`;
  }

  function loop(){
    if(!gameOver){
      if(rainTimer>0) rainTimer--;
      else if(Math.random() < 0.006) { raining = !raining; rainTimer = Math.floor(120 + Math.random()*300); }

      stepPlayer();
      updateCars();
      checkCollisions();
    }
    draw();
    requestAnimationFrame(loop);
  }

  // init
  resetLanes();
  player.x = player.gridX * 40 + (40-player.size)/2;
  player.y = 60 + player.gridY*laneHeight + (laneHeight-player.size)/2;
  for(let i=0;i<20;i++) spawnCars();

  canvas.addEventListener('click', () => { if(!audioCtx) initAudio(); });

  loop();
});
