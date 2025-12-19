// Миллионер-квиз (PWA-ready)
const $ = (id) => document.getElementById(id);

const screens = {
  menu: $("screenMenu"),
  game: $("screenGame"),
  result: $("screenResult"),
  cert: $("screenCert"),
};

const ui = {
  btnStartNormal: $("btnStartNormal"),
  btnStartBlitz: $("btnStartBlitz"),
  btnMenuTop: $("btnMenuTop"),
  btnMenu: $("btnMenu"),
  btnRestart: $("btnRestart"),
  questionText: $("questionText"),
  answers: $("answers"),
  timerText: $("timerText"),
  progressText: $("progressText"),
  hearts: $("hearts"),
  livesBlock: $("livesBlock"),
  toast: $("toast"),
  resultTitle: $("resultTitle"),
  resultText: $("resultText"),
  resultActions: $("resultActions"),
  life5050: $("life5050"),
  lifeFriend: $("lifeFriend"),
  lifeAudience: $("lifeAudience"),  lifeHost: $("lifeHost"),
};

const sounds = {
  s50: $("s50"),
  clock: $("sClock"),
  clockBlitz: $("sClockBlitz"),
  yes: $("sYes"),
  wrong: $("sWrong"),
  results: $("sResults"),
};

// --- Audio unlock via header player (GitHub Pages safe) ---
const bgPlayer = document.getElementById("bgPlayer");
function unlockAllSounds(){
  state.audioOn = true;
// Must be called from a user gesture (play/click on player)
  try{
    Object.values(sounds).forEach(a=>{
      if(!a) return;
      const prevMuted = a.muted;
      const prevVol = a.volume;
      a.muted = true;
      a.volume = 0;
      const p = a.play();
      if(p && typeof p.then === "function"){
        p.then(()=>{ a.pause(); a.currentTime = 0; a.muted = prevMuted; a.volume = prevVol; })
         .catch(()=>{ a.muted = prevMuted; a.volume = prevVol; });
      } else {
        a.pause(); a.currentTime = 0; a.muted = prevMuted; a.volume = prevVol;
      }
    });
  }catch{}
}
if(bgPlayer){
  bgPlayer.addEventListener("play", () => {
    state.audioOn = true;
    unlockAllSounds();
  });
  bgPlayer.addEventListener("pause", () => { state.audioOn = false; });
  bgPlayer.addEventListener("volumechange", () => { state.audioOn = !bgPlayer.muted && bgPlayer.volume > 0 && !bgPlayer.paused; });
}



const MODE = {
  NORMAL: "normal",
  BLITZ: "blitz",
};

const SETTINGS = {
  normal: { totalQuestions: 15, seconds: 60, lives: 3 },
  blitz:  { totalQuestions: 7,  seconds: 20, lives: 0 },
};

let allQuestions = [];
let state = resetState();

function resetState(){
  return {
    mode: null,
    pool: [],
    index: 0,
    correct: 0,
    lives: 0,
    timer: 0,
    timerId: null,
    // lifelines
    used5050: false,
    usedFriend: false,
    usedAudience: false,
usedHost: false,
    // per-question
    disabledOptions: new Set(),
    audioUnlocked: false,
    audioOn: true,
    passed: false,
  };
}

function showScreen(name){
  for (const k of Object.keys(screens)){
    screens[k].setAttribute("aria-hidden", k === name ? "false" : "true");
  }
}

function toast(msg){
  ui.toast.textContent = msg;
  ui.toast.classList.add("show");
  clearTimeout(ui.toast._t);
  ui.toast._t = setTimeout(() => ui.toast.classList.remove("show"), 1700);
}

function shuffle(arr){
  const a = [...arr];
  for (let i=a.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}

async function loadQuestions(){
  const res = await fetch("questions.json", {cache:"no-store"});
  const data = await res.json();
  allQuestions = Array.isArray(data) ? data : (data.questions || []);
}

function unlockAudio(){
  if (state.audioUnlocked) return;
  state.audioUnlocked = true;
  // Try play/pause quickly to satisfy iOS gesture requirement
  const audios = Object.values(sounds);
  audios.forEach(a => { try{ a.volume = 1; a.pause(); a.currentTime = 0; }catch{} });
}

function play(sound, {loop=false} = {}){
  if(!state.audioOn) return;
  const a = sound;
  if (!a) return;
  try{
    a.loop = loop;
    a.currentTime = 0;
    const p = a.play();
    if (p && typeof p.catch === "function") p.catch(()=>{});
  }catch{}
}
function stop(sound){
  const a = sound;
  if (!a) return;
  try{ a.pause(); a.currentTime = 0; }catch{}
}

function renderHearts(){
  ui.hearts.innerHTML = "";
  if (state.mode !== MODE.NORMAL) return;
  for (let i=0;i<3;i++){
    const span = document.createElement("span");
    span.className = "heart " + (i < state.lives ? "red" : "black");
    span.textContent = "❤";
    ui.hearts.appendChild(span);
  }
}

function setLifelineUI(){
  ui.life5050.classList.toggle("used", state.used5050);
  ui.lifeFriend.classList.toggle("used", state.usedFriend);
  ui.lifeAudience.classList.toggle("used", state.usedAudience);
  ui.lifeHost.classList.toggle("used", state.usedHost);

  // Mistake lifeline disabled in BLITZ (по ТЗ: без права на ошибку)
}

function startTimer(){
  stop(sounds.clock);
  stop(sounds.clockBlitz);

  const isBlitz = state.mode === MODE.BLITZ;
  const s = isBlitz ? sounds.clockBlitz : sounds.clock;
  play(s, {loop:true});

  // Robust real-time timer (prevents "fast countdown" issues)
  const seconds = SETTINGS[state.mode].seconds;
  state.timerEnd = Date.now() + seconds * 1000;

  clearInterval(state.timerId);

  const tick = () => {
    const msLeft = state.timerEnd - Date.now();
    const secLeft = Math.max(0, Math.ceil(msLeft / 1000));

    state.timer = secLeft;
    ui.timerText.textContent = String(secLeft);

    if (secLeft <= 10){
      ui.timerText.style.color = "var(--warn)";
    } else {
      ui.timerText.style.color = "";
    }

    if (secLeft <= 0){
      clearInterval(state.timerId);
      stop(s);
      loseByTimeout();
    }
  };

  tick();
  state.timerId = setInterval(tick, 200);
}

function stopTimer(){
  clearInterval(state.timerId);
  state.timerId = null;
  stop(sounds.clock);
  stop(sounds.clockBlitz);
}

function progressTotal(){
  return SETTINGS[state.mode].totalQuestions;
}

function updateHud(){
  ui.progressText.textContent = `${state.correct}/${progressTotal()}`;
  ui.timerText.textContent = String(state.timer);
  ui.livesBlock.style.display = (state.mode === MODE.NORMAL) ? "" : "none";
  renderHearts();
  setLifelineUI();
}

function pickPool(mode){
  const total = SETTINGS[mode].totalQuestions;
  return shuffle(allQuestions).slice(0, total);
}

function startGame(mode){
  
  state.audioOn = true;
  unlockAllSounds();
unlockAudio();

  state = resetState();
  state.mode = mode;
  state.pool = pickPool(mode);
  state.index = 0;
  state.correct = 0;
  state.lives = SETTINGS[mode].lives;
  state.used5050 = false;
  state.usedFriend = false;
  state.usedAudience = false;
  state.usedHost = false;

  // per question init
  state.disabledOptions = new Set();
  showScreen("game");
  nextQuestion(true);
}

function nextQuestion(first=false){
  state.disabledOptions = new Set();
  const qObj = state.pool[state.index];
  if (!qObj){
    // win
    winGame();
    return;
  }

  state.timer = SETTINGS[state.mode].seconds;
  updateHud();

  // render question
  ui.questionText.textContent = qObj.q;

  ui.answers.innerHTML = "";
  qObj.options.forEach((txt, idx) => {
    const btn = document.createElement("button");
    btn.className = "answer";
    btn.dataset.index = String(idx+1);
    btn.textContent = `${idx+1}) ${txt}`;
    btn.addEventListener("click", () => onAnswer(idx+1, btn));
    ui.answers.appendChild(btn);
  });

  startTimer();
  if (!first) toast("Следующий вопрос");
}

function lockAnswers(lock=true){
  const nodes = ui.answers.querySelectorAll(".answer");
  nodes.forEach(n => {
    if (lock) n.classList.add("disabled");
    n.disabled = lock;
  });
}

function disableOption(index){
  const btn = ui.answers.querySelector(`.answer[data-index="${index}"]`);
  if (btn){
    btn.classList.add("disabled");
    btn.disabled = true;
  }
}

function markCorrectAndWrong(correctIndex, chosenIndex){
  const btnCorrect = ui.answers.querySelector(`.answer[data-index="${correctIndex}"]`);
  const btnChosen = ui.answers.querySelector(`.answer[data-index="${chosenIndex}"]`);
  if (btnCorrect) btnCorrect.classList.add("correct");
  if (btnChosen && chosenIndex !== correctIndex) btnChosen.classList.add("wrong");
}

function onAnswer(chosenIndex, chosenBtn){
  if (chosenBtn.disabled) return;

  const qObj = state.pool[state.index];
  const correctIndex = qObj.answer;

  stopTimer();
  lockAnswers(true);

  if (chosenIndex === correctIndex){
    play(sounds.yes);
    markCorrectAndWrong(correctIndex, chosenIndex);
    state.correct += 1;
    updateHud();

    setTimeout(() => {
      state.index += 1;
      nextQuestion();
    }, 900);
  } else {
    play(sounds.wrong);
    markCorrectAndWrong(correctIndex, chosenIndex);

    if (state.mode === MODE.BLITZ){
      setTimeout(() => failBlitz(), 1000);
      return;
    }

    // NORMAL: lose a life
    state.lives -= 1;
    updateHud();

    if (state.lives <= 0){
      setTimeout(() => failNormal(), 1100);
      return;
    }

    setTimeout(() => {
      state.index += 1;
      nextQuestion();
    }, 1100);
  }
}

function loseByTimeout(){
  if (state.mode === MODE.BLITZ){
    failBlitz(true);
  } else {
    failNormal(true);
  }
}

function failNormal(timeout=false){
  stopTimer();
  showResult({
    title: timeout ? "Время вышло!" : "Игра окончена",
    text: timeout
      ? "Вы не успели ответить и возвращаетесь в меню."
      : "Вы потратили все 3 жизни. Вы можете попробовать блиц игру.",
    actions: [
      {label:"В меню", fn: () => goMenu()},
      {label:"Начать заново", fn: () => startGame(MODE.NORMAL)},
      {label:"Попробовать блиц", fn: () => startGame(MODE.BLITZ)},
    ]
  });
}

function failBlitz(timeout=false){
  stopTimer();
  showResult({
    title: timeout ? "Время вышло!" : "Вы не сдали",
    text: "Вы не сдали, выучите лекцию и попробуйте снова.",
    actions: [
      {label:"Обычная игра", fn: () => startGame(MODE.NORMAL)},
      {label:"Блиц", fn: () => startGame(MODE.BLITZ)},
      {label:"В меню", fn: () => goMenu()},
    ]
  });
}

function winGame(){
  state.passed = true;
stopTimer();
  play(sounds.results);
  const total = progressTotal();
  showResult({
    title: "Победа!",
    text: `Вы ответили правильно на ${state.correct} из ${total}.`,
    actions: [
      {label:"Ещё раз", fn: () => startGame(state.mode)},
      {label:"В меню", fn: () => goMenu()},
      {label:"Сертификат", fn: () => showCertificateForm()},
    ]
  });
}

function showResult({title, text, actions}){
  ui.resultTitle.textContent = title;
  ui.resultText.textContent = text;
  ui.resultActions.innerHTML = "";
  actions.forEach(a => {
    const btn = document.createElement("button");
    btn.className = "btn primary";
    btn.textContent = a.label;
    btn.addEventListener("click", () => { unlockAudio(); a.fn(); });
    ui.resultActions.appendChild(btn);
  });
  showScreen("result");
}

function goMenu(){
  stopTimer();
  showScreen("menu");
}

function lifeline5050(){
  if (state.used5050) return;
  state.used5050 = true;
  play(sounds.s50);

  const qObj = state.pool[state.index];
  const correct = qObj.answer;
  // pick one wrong to keep
  const wrongs = [1,2,3,4].filter(x => x !== correct);
  const keepWrong = wrongs[Math.floor(Math.random()*wrongs.length)];
  wrongs.filter(x => x !== keepWrong).forEach(disableOption);
  toast("50/50 использовано");
  updateHud();
}


function lifelineFriend(){
  if (state.usedFriend) return;
  state.usedFriend = true;
  play(sounds.results);

  const qObj = state.pool[state.index];
  const correct = qObj.answer;
  // 70% friend suggests correct, otherwise random wrong
  const roll = Math.random();
  let pick = correct;
  if (roll > 0.7){
    const wrongs = [1,2,3,4].filter(x => x !== correct);
    pick = wrongs[Math.floor(Math.random()*wrongs.length)];
  }
  const txt = qObj.options[pick-1];
  toast(`Друг: думаю, правильный вариант «${txt}»`);
  updateHud();
}

function lifelineAudience(){
  if (state.usedAudience) return;
  state.usedAudience = true;
  play(sounds.results);

  const qObj = state.pool[state.index];
  const correct = qObj.answer;

  // build simple percentages where correct is highest
  const base = [0,0,0,0];
  let remaining = 100;
  // correct gets 45..70
  const c = Math.floor(45 + Math.random()*26);
  base[correct-1] = c;
  remaining -= c;

  // distribute remaining among others
  const others = [1,2,3,4].filter(x => x !== correct);
  for (let i=0;i<others.length;i++){
    const idx = others[i]-1;
    const val = (i === others.length-1) ? remaining : Math.floor(Math.random()*(remaining+1));
    base[idx] = val;
    remaining -= val;
  }

  const lines = base.map((p,i)=>`${i+1}) ${p}%`).join("  ");
  toast(`Зал: ${lines}`);
  updateHud();
}

function lifelineHost(){
  if (state.usedHost) return;
  state.usedHost = true;
  play(sounds.results); // по ТЗ: results когда использовал помощь ведущего
  const qObj = state.pool[state.index];
  const correctTxt = qObj.options[qObj.answer-1];
  toast(`Ведущий: я бы выбрал вариант «${correctTxt}»`);
  updateHud();
}

// Wire UI
ui.btnStartNormal.addEventListener("click", () => startGame(MODE.NORMAL));
ui.btnStartBlitz.addEventListener("click", () => startGame(MODE.BLITZ));
ui.btnMenuTop.addEventListener("click", goMenu);
ui.btnMenu.addEventListener("click", goMenu);
ui.btnRestart.addEventListener("click", () => startGame(state.mode || MODE.NORMAL));

ui.life5050.addEventListener("click", lifeline5050);
ui.lifeFriend.addEventListener("click", lifelineFriend);
ui.lifeAudience.addEventListener("click", lifelineAudience);
ui.lifeHost.addEventListener("click", lifelineHost);

// Unlock audio on any first interaction
document.addEventListener("pointerdown", unlockAudio, {once:true});

// Init
(async function init(){
  showScreen("menu");
  try{
    await loadQuestions();
  }catch(e){
    showResult({
      title:"Ошибка",
      text:"Не удалось загрузить questions.json. Проверь, что файл рядом с index.html.",
      actions:[{label:"В меню", fn: goMenu}]
    });
  }

  // service worker for github pages / https
  if ("serviceWorker" in navigator){
    try{ await navigator.serviceWorker.register("service-worker.js"); }catch{}
  }
})();



// --- Certificate generation ---
const cert = {
  screen: $("screenCert"),
  canvas: $("certCanvas"),
  name: $("certName"),
  group: $("certGroup"),
  year: $("certYear"),
  make: $("btnCertMake"),
  download: $("btnCertDownload"),
  back: $("btnCertBack"),
};

function showCertificateForm(){
  if(!state.passed){
    toast("Сертификат доступен только после успешной сдачи.");
    return;
  }
if(!state.passed){
    alert("Сертификат доступен только после успешной сдачи теста.");
    return;
  }

  showScreen("cert");
  // defaults
  const y = new Date().getFullYear();
  if(!cert.year.value) cert.year.value = String(y);
  drawCertificatePreview();
  cert.download.setAttribute("aria-disabled","true");
  cert.download.href = "#";
}

function drawStamp(ctx, cx, cy, r){
  ctx.save();
  ctx.strokeStyle = "#1f4fb8";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI*2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r*0.82, 0, Math.PI*2);
  ctx.stroke();

  // repeated text around
  const text = "ДЛЯ КАНЦЕЛЯРИИ • ";
  ctx.fillStyle = "#1f4fb8";
  ctx.font = "bold 26px Arial";
  const chars = (text.repeat(12)).split("");
  const step = (Math.PI*2) / chars.length;
  for(let i=0;i<chars.length;i++){
    const a = -Math.PI/2 + i*step;
    ctx.save();
    ctx.translate(cx + Math.cos(a)*r*0.92, cy + Math.sin(a)*r*0.92);
    ctx.rotate(a + Math.PI/2);
    ctx.fillText(chars[i], -7, 0);
    ctx.restore();
  }
  ctx.font = "bold 34px Arial";
  ctx.fillText("КАНЦ", cx-55, cy+12);

  ctx.restore();
}

function drawCertificatePreview(){
  if(!cert.canvas) return;
  const ctx = cert.canvas.getContext("2d");
  const W = cert.canvas.width = 1240;
  const H = cert.canvas.height = 1754;

  // data
  const fio = (cert.name?.value || "").trim() || "Фамилия Имя Отчество";
  const group = (cert.group?.value || "").trim() || "№ группы";
  const year = (cert.year?.value || "").trim() || String((new Date()).getFullYear());

  // background
  ctx.clearRect(0,0,W,H);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0,0,W,H);

  // blue frame (similar to sample)
  ctx.lineWidth = 24;
  ctx.strokeStyle = "#1c86d1";
  ctx.strokeRect(30,30,W-60,H-60);
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#1c86d1";
  ctx.strokeRect(70,70,W-140,H-140);

  // header text (replace logos block)
  ctx.fillStyle = "#2a2a2a";
  ctx.textAlign = "center";
  ctx.font = "600 32px Arial";
  ctx.fillText('Квест по предмету "Правоведение"', W/2, 170);
  ctx.font = "500 26px Arial";
  ctx.fillText('лекции Развейкиной Н.А.', W/2, 215);

  // title
  ctx.fillStyle = "#0f5bd6";
  ctx.font = "800 88px Arial";
  ctx.fillText("СЕРТИФИКАТ", W/2, 420);
  ctx.font = "800 78px Arial";
  ctx.fillText("УЧАСТНИКА", W/2, 520);

  // awarded
  ctx.fillStyle = "#2a2a2a";
  ctx.font = "600 24px Arial";
  ctx.fillText("ВРУЧАЕТСЯ", W/2, 610);

  ctx.font = "800 44px Arial";
  ctx.fillText(fio.toUpperCase(), W/2, 700);

  ctx.font = "500 28px Arial";
  ctx.fillText(`Группа: ${group}`, W/2, 760);

  ctx.font = "500 24px Arial";
  ctx.fillText("за успешное прохождение теста и сдачу квеста", W/2, 820);

  // footer left: teacher role
  ctx.textAlign = "left";
  ctx.fillStyle = "#666";
  ctx.font = "500 22px Arial";
  ctx.fillText("Преподаватель", 800, 1300);

  // handwritten signature text "Шеремеев"
  ctx.fillStyle = "#1a4ad6";
  ctx.font = "italic 48px cursive";
  ctx.fillText("Шеремеев", 550, 1320);

  // teacher name
  ctx.fillStyle = "#444";
  ctx.font = "600 22px Arial";
  ctx.fillText("Е.Е. Шеремеев", 800, 1350);

  // stamp: "ДЛЯ КАНЦЕЛЯРИИ" circle
  const cx = 260, cy = 1485;
  const rOuter = 120, rInner = 88;

  ctx.strokeStyle = "#7a44d6";
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, rOuter, 0, Math.PI*2); ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, rInner, 0, Math.PI*2); ctx.stroke();

  // repeated text around circle
  const text = "ДЛЯ КАНЦЕЛЯРИИ • ";
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#7a44d6";
  ctx.font = "700 18px Arial";
  const circumference = 2*Math.PI*rInner;
  const step = (text.length*10) / circumference; // rough
  let angle = -Math.PI/2 - 0.9;
  for(let i=0;i<36;i++){
    const t = text;
    ctx.save();
    ctx.rotate(angle + i*(Math.PI*2/36));
    ctx.textAlign = "center";
    ctx.fillText("ДЛЯ КАНЦЕЛЯРИИ", 0, -rInner-10);
    ctx.restore();
  }
  ctx.restore();

  // center stamp text
  ctx.fillStyle = "#7a44d6";
  ctx.textAlign = "center";
  ctx.font = "700 16px Arial";
  ctx.fillText("ДЛЯ КАНЦЕЛЯРИИ", cx, cy+6);

  // city/year bottom
  ctx.fillStyle = "#0f5bd6";
  ctx.textAlign = "center";
  ctx.font = "800 40px Arial";
  ctx.fillText(`Самара, ${year}`, W/2, 1635);

  // reset
  ctx.textAlign = "left";
}


if(cert?.make){
  cert.make.addEventListener("click", () => {
    drawCertificatePreview();
    const url = cert.canvas.toDataURL("image/png");
    cert.download.href = url;
    cert.download.setAttribute("aria-disabled","false");
  });
}
if(cert?.back){
  cert.back.addEventListener("click", () => {
    // return to menu after certificate
    goMenu();
  });
}
if(cert?.name) cert.name.addEventListener("input", drawCertificatePreview);
if(cert?.group) cert.group.addEventListener("input", drawCertificatePreview);
if(cert?.year) cert.year.addEventListener("input", drawCertificatePreview);



// Wire сертификат button if present
try {
  const _bc = document.getElementById('btnCert');
  if (_bc) _bc.addEventListener('click', () => showCertificateForm());
} catch(e) {}



function initAudioPlayerFallback(){
  const el = document.getElementById("bgPlayer");
  if(!el) return;
  // Try multiple possible paths (GitHub Pages sometimes serves from /<repo>/)
  const repo = (location.pathname.split("/").filter(Boolean)[0]) || "";
  const candidates = [
    "results.mp3",
    "./results.mp3",
    (repo ? `/${repo}/results.mp3` : "/results.mp3"),
  ];
  let idx = 0;
  const trySet = () => {
    if(idx >= candidates.length) return;
    const src = candidates[idx++];
    el.src = src;
    el.load();
  };
  el.addEventListener("error", () => {
    // try next candidate
    trySet();
  });
  // first try
  trySet();
}


document.addEventListener('DOMContentLoaded', ()=>{ initAudioPlayerFallback(); });
