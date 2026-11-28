// 앱: 메뉴 → 장 → 문항(장면 재생 → 판정 → 설명)
import * as THREE from 'three';
import { Stage } from './stage.js';
import { Cast, CHAPTER_SCENES } from './chapters.js';
import { answerFor } from './judge.js';

const $ = (s) => document.querySelector(s);
const CHAPTERS = [
  { n: 1, title: '경기 구조와 포지션', ready: true },
  { n: 2, title: '스트라이크 존·볼·스트라이크', ready: true },
  { n: 3, title: '볼카운트와 파울', ready: true },
  { n: 4, title: '페어와 파울', ready: true },
  { n: 5, title: '삼진·뜬공·땅볼 아웃' }, { n: 6, title: '안타·진루·득점' }, { n: 7, title: '볼넷·몸에 맞는 공' },
  { n: 8, title: '포스 아웃과 태그 아웃' }, { n: 9, title: '태그업' }, { n: 10, title: '병살과 공수 교대' },
];
const store = {
  get() { try { return JSON.parse(localStorage.getItem('bbrules.progress') || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem('bbrules.progress', JSON.stringify(v)); } catch { /* 저장 못 해도 계속 */ } },
};

const stage = new Stage($('#view'));
let cast;
const play = { scene: null, t: 0, speed: 1, fired: 0, running: false, onEnd: null };

stage.updaters.add((dt) => {
  if (!cast) return;
  const d = dt * play.speed;
  cast.update(d);
  const sc = play.scene;
  if (!sc || !play.running) return;
  play.t += d;
  while (play.fired < sc.events.length && sc.events[play.fired].t <= play.t) sc.events[play.fired++].fn();
  sc.update(Math.min(play.t, sc.duration));
  if (play.t >= sc.duration) {
    play.running = false;
    const cb = play.onEnd; play.onEnd = null;
    cb && cb();
  }
});

function startScene(sc, onEnd) {
  sc.events.sort((a, b) => a.t - b.t);
  play.scene = sc; play.t = 0; play.fired = 0; play.running = true; play.onEnd = onEnd;
}

// ── 화면 전환 ─────────────────────────────────────────
function showMenu() {
  $('#menu').hidden = false;
  $('#quiz').hidden = true;
  const prog = store.get();
  $('#chapters').innerHTML = CHAPTERS.map((c) => {
    const p = prog['ch' + c.n];
    const badge = p ? `<span class="badge">${p.best}/10</span>` : '';
    return `<button class="ch ${c.ready ? '' : 'locked'}" data-n="${c.n}" ${c.ready ? '' : 'disabled'}>
      <span class="num">${c.n}장</span><span class="t">${c.title}</span>${c.ready ? badge : '<span class="soon">준비 중</span>'}</button>`;
  }).join('');
  $('#chapters').querySelectorAll('button.ch:not(.locked)').forEach((b) => (b.onclick = () => openChapter(+b.dataset.n)));
  if (cast) { cast.resetLineup(); cast.setZone(1, 0.5, false); }
  stage.setCamera('tour');
}

const quiz = { n: 0, data: null, i: 0, score: 0, answered: false, sc: null, ans: null };

async function openChapter(n) {
  const data = await (await fetch(`./data/courses/basic/ch${String(n).padStart(2, '0')}.json`)).json();
  Object.assign(quiz, { n, data, i: 0, score: 0 });
  $('#menu').hidden = true;
  $('#quiz').hidden = false;
  $('#chTitle').textContent = `기본 ${n}장 · ${data.title}`;
  $('#intro').textContent = data.intro;
  $('#zoneToggle').hidden = n !== 2;
  showQuestion();
}

function setButtons(options, enabled) {
  $('#answers').innerHTML = options.map((o) => `<button class="ans" ${enabled ? '' : 'disabled'}>${o}</button>`).join('');
  $('#answers').querySelectorAll('button').forEach((b) => (b.onclick = () => answer(b.textContent)));
}

function showQuestion() {
  const q = quiz.data.questions[quiz.i];
  quiz.answered = false;
  quiz.ans = answerFor(quiz.n, q, quiz.data);
  $('#progress').innerHTML = quiz.data.questions.map((_, k) => `<i class="${k < quiz.i ? 'done' : k === quiz.i ? 'now' : ''}"></i>`).join('');
  $('#feedback').hidden = true;
  $('#next').hidden = true;
  let ask = q.ask;
  if (quiz.n === 3) ask = `지금 볼카운트는 ${q.start.balls}볼 ${q.start.strikes}스트라이크예요. 이번 공 뒤에 어떻게 될까요?`;
  if (quiz.n === 4) ask = `${q.ask} 페어일까요, 파울일까요?`;
  $('#ask').textContent = ask;
  $('#count').hidden = quiz.n !== 3;
  if (quiz.n === 3) drawCount(q.start.balls, q.start.strikes, 0);
  const sc = quiz.sc = CHAPTER_SCENES[quiz.n](cast, q, quiz.data);
  stage.setCamera(sc.camera || 'broadcast');
  markCamButton(sc.camera || 'broadcast');
  if (sc.pick) {
    setButtons([], false);
    $('#hint').textContent = '선수를 손가락이나 마우스로 눌러 보세요.';
    quiz.picking = true;
    startScene(sc, null);
    return;
  }
  quiz.picking = false;
  $('#hint').textContent = sc.duration > 0.5 ? '장면을 잘 보고 판정해 보세요.' : '';
  setButtons(quiz.ans.options, sc.duration <= 0.5);
  startScene(sc, () => setButtons(quiz.ans.options, true));
}

function drawCount(b, s, o) {
  const dots = (n, max, cls) => Array.from({ length: max }, (_, k) => `<i class="${k < n ? cls : ''}"></i>`).join('');
  $('#count').innerHTML = `<div><b>B</b>${dots(b, 3, 'g')}</div><div><b>S</b>${dots(s, 2, 'y')}</div><div><b>O</b>${dots(o, 2, 'r')}</div>`;
}

function answer(choice) {
  if (quiz.answered) return;
  quiz.answered = true;
  const q = quiz.data.questions[quiz.i];
  const ok = choice === quiz.ans.correct || (q.type === 'pick' && choice === quiz.ans.correct);
  if (ok) quiz.score++;
  $('#answers').querySelectorAll('button').forEach((b) => {
    b.disabled = true;
    const isRight = b.textContent === quiz.ans.correct;
    if (isRight) b.classList.add('right');
    else if (b.textContent === choice) b.classList.add('wrong');
  });
  const fb = $('#feedback');
  fb.hidden = false;
  fb.className = ok ? 'ok' : 'no';
  const head = ok ? '맞았어요!' : `아쉬워요. 정답은 「${q.type === 'pick' ? quiz.ans.label : quiz.ans.correct}」이에요.`;
  fb.innerHTML = `<strong>${head}</strong><p>${q.explain}</p><small>근거: ${q.rule}</small>`;
  if (quiz.n === 3 && quiz.ans.result) drawCount(quiz.ans.result.state.balls, quiz.ans.result.state.strikes, quiz.ans.result.state.outs);
  if (quiz.n === 1) cast.labelAll('#ffffff');
  if (quiz.sc?.reveal && stage.cameraName === 'umpire') { stage.setCamera('broadcast'); markCamButton('broadcast'); }
  quiz.sc?.reveal?.(quiz.ans);
  $('#next').hidden = false;
  $('#next').textContent = quiz.i + 1 < quiz.data.questions.length ? '다음 문제' : '결과 보기';
}

function next() {
  if (quiz.i + 1 < quiz.data.questions.length) { quiz.i++; showQuestion(); return; }
  const prog = store.get();
  const key = 'ch' + quiz.n;
  prog[key] = { best: Math.max(prog[key]?.best || 0, quiz.score), last: quiz.score };
  store.set(prog);
  $('#ask').textContent = `${quiz.n}장을 마쳤어요! 10문제 중 ${quiz.score}문제를 맞혔어요.`;
  $('#answers').innerHTML = '';
  $('#feedback').hidden = true;
  $('#hint').textContent = quiz.score >= 8 ? '배지를 얻었어요. 다음 장에 도전해 볼까요?' : '설명을 다시 읽고 한 번 더 도전해 보세요.';
  $('#next').textContent = '장 고르기로';
  $('#next').onclick = () => { $('#next').onclick = next; showMenu(); };
}

// ── 3D에서 선수 누르기(1장) ───────────────────────────
const ray = new THREE.Raycaster();
stage.renderer.domElement.addEventListener('pointerup', (e) => {
  if (!quiz.picking || quiz.answered || !cast) return;
  const r = stage.renderer.domElement.getBoundingClientRect();
  const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(m, stage.camera);
  const hits = ray.intersectObjects(Object.values(cast.f).map((p) => p.obj), true);
  const hit = hits.find((h) => h.object.userData.player);
  if (!hit) return;
  const p = hit.object.userData.player;
  const q = quiz.data.questions[quiz.i];
  const okName = quiz.ans.label;
  answer(p.id === q.pos ? okName : '__wrong__');
  p.setLabel(`${p.id}`, p.id === q.pos ? '#7CFC9A' : '#ff8a80');
});

// ── 조작 버튼 ─────────────────────────────────────────
function markCamButton(name) {
  document.querySelectorAll('#cams button').forEach((b) => b.classList.toggle('on', b.dataset.cam === name));
}
document.querySelectorAll('#cams button').forEach((b) => (b.onclick = () => {
  if (b.dataset.cam === 'free') stage.freeCamera(); else stage.setCamera(b.dataset.cam);
  markCamButton(b.dataset.cam);
}));
$('#replay').onclick = () => {
  if (!quiz.sc) return;
  const keep = quiz.answered;
  const q = quiz.data.questions[quiz.i];
  quiz.sc = CHAPTER_SCENES[quiz.n](cast, q, quiz.data);
  startScene(quiz.sc, () => { if (keep) quiz.sc.reveal?.(quiz.ans); });
};
$('#slow').onclick = () => {
  play.speed = play.speed === 1 ? 0.25 : 1;
  $('#slow').classList.toggle('on', play.speed !== 1);
  $('#slow').textContent = play.speed === 1 ? '느리게 ×¼' : '보통 속도';
};
$('#zoneToggle').onclick = () => { cast.zone.visible = !cast.zone.visible; };
$('#next').onclick = next;
$('#home').onclick = showMenu;

// ── 시작 ─────────────────────────────────────────────
(async () => {
  try {
    await stage.load('./assets/field.glb', './assets/player.glb');
    cast = new Cast(stage);
    stage.onCamera = (name) => { cast.ump.obj.visible = name !== 'umpire'; };
    $('#loading').hidden = true;
    showMenu();
  } catch (e) {
    $('#loading').textContent = '3D 파일을 불러오지 못했어요: ' + e.message;
    console.error(e);
  }
})();
