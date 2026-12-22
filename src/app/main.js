// 앱: 메뉴 → 장 → 문항(장면 재생 → 판정 → 설명)
import * as THREE from 'three';
import { Stage } from './stage.js';
import { Cast, CHAPTER_SCENES } from './chapters.js';
import { answerFor } from './judge.js';
import { Lab } from './lab.js';
import { PITCHES, PITCH_GROUPS, FORMS } from '../play/pitches.js';
import { LEVELS, remember } from './quality.js';
import { LessonPlayer, LESSONS } from './lessons.js';
import { RoleMode, ROLES } from './rolemode.js';
import { sfx } from './sfx.js';
import { MEDIA, mediaReady } from './media.js';

const $ = (s) => document.querySelector(s);
const CHAPTERS = [
  { n: 1, title: '경기 구조와 포지션', ready: true },
  { n: 2, title: '스트라이크 존·볼·스트라이크', ready: true },
  { n: 3, title: '볼카운트와 파울', ready: true },
  { n: 4, title: '페어와 파울', ready: true },
  { n: 5, title: '삼진·뜬공·땅볼 아웃', ready: true }, { n: 6, title: '안타·진루·득점', ready: true }, { n: 7, title: '볼넷·몸에 맞는 공', ready: true },
  { n: 8, title: '포스 아웃과 태그 아웃', ready: true }, { n: 9, title: '태그업', ready: true }, { n: 10, title: '병살과 공수 교대', ready: true },
  // 심화 과정(기본을 다 본 학생용)
  { n: 11, title: '인필드 플라이', ready: true, adv: true }, { n: 12, title: '낫아웃·폭투·포일', ready: true, adv: true },
  { n: 13, title: '도루·견제·보크', ready: true, adv: true }, { n: 14, title: '방해(타격·수비·주루)', ready: true, adv: true },
  { n: 15, title: '베이스 밟기·어필·오버런', ready: true, adv: true }, { n: 16, title: '볼데드와 안전진루권', ready: true, adv: true },
];
const courseOf = (n) => (CHAPTERS.find((c) => c.n === n)?.adv ? 'advanced' : 'basic');
const chLabel = (n) => (courseOf(n) === 'advanced' ? `심화 ${n - 10}장` : `${n}장`);
const store = {
  get() { try { return JSON.parse(localStorage.getItem('bbrules.progress') || '{}') || {}; } catch { return {}; } },
  set(v) { try { localStorage.setItem('bbrules.progress', JSON.stringify(v)); } catch { /* 저장 못 해도 계속 */ } },
};

// 오래된 크롬·사파리에는 둥근 사각형 그리기가 없음 → 간단히 채워 넣음(이름표·판정 글자에 씀)
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(+r || 0, w / 2, h / 2);
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
  };
}
const stage = new Stage($('#view'));
let cast;
const play = { scene: null, t: 0, speed: 1, fired: 0, running: false, onEnd: null };

stage.updaters.add((dt) => {
  if (!cast) return;
  const d = dt * play.speed;
  cast.rate = play.speed;                          // 답을 고른 뒤 재생(판정 결과)도 '느리게'를 따름
  cast.update(d);
  const sc = play.scene;
  if (!sc || !play.running) return;
  play.t += d;
  while (play.fired < sc.events.length && sc.events[play.fired].t <= play.t) sc.events[play.fired++].fn();
  sc.update(Math.min(play.t, sc.duration));
  if (!$('#wait').hidden) $('#wait i').style.width = `${Math.min(100, (play.t / sc.duration) * 100)}%`;
  if (play.t >= sc.duration) {
    play.running = false;
    $('#wait').hidden = true;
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
  clearTimeout(quiz.replayTimer);
  restoreSpeed();
  lesson?.stop();
  roleMode?.stop();
  $('#role').hidden = true;
  $('#lesson').hidden = true;
  $('#menu').hidden = false;
  $('#quiz').hidden = true;
  $('#lab').hidden = true;
  $('#lab').classList.remove('folded');
  quiz.picking = false;
  stage.follow = null;
  play.speed = 1;
  lab?.clear();
  const prog = store.get();
  $('#chapters').innerHTML = CHAPTERS.map((c) => {
    const head = c.n === 1 ? '<h3 class="course">기본 과정</h3>' : c.n === 11 ? '<h3 class="course">심화 과정 <small>기본을 다 본 뒤에 도전해요</small></h3>' : '';
    const p = prog['ch' + c.n];
    const badge = p ? `<span class="badge">${p.best}/${p.total || 10}</span>` : '';
    return `${head}<button class="ch ${c.ready ? '' : 'locked'} ${c.adv ? 'adv' : ''}" data-n="${c.n}" ${c.ready ? '' : 'disabled'}>
      ${MEDIA.art.has('ch' + c.n) ? `<img class="thumb" src="./assets/art/ch${c.n}.webp" alt="" loading="lazy">` : '<span class="thumb blank"></span>'}<span class="num">${chLabel(c.n)}</span><span class="t">${c.title}</span>${c.ready ? badge : '<span class="soon">준비 중</span>'}<span class="watch" data-w="${c.n}" title="규칙 영상 보기">영상</span></button>`;
  }).join('');
  // 아직 풀지 않은 첫 장을 '이어서 하기'로 바로 열 수 있게 한다
  const ready = CHAPTERS.filter((c) => c.ready);
  const nextCh = ready.find((c) => !prog['ch' + c.n]);
  const doneN = ready.filter((c) => prog['ch' + c.n]).length;
  $('#goOn').hidden = !nextCh;
  if (nextCh) {
    $('#goOn').innerHTML = `<span>${doneN ? '이어서 하기' : '처음부터 시작하기'} · ${chLabel(nextCh.n)} ${nextCh.title}</span><span>${doneN}/${ready.length}장 풀었어요</span>`;
    $('#goOn').onclick = () => openChapter(nextCh.n);
    $(`#chapters .ch[data-n="${nextCh.n}"]`)?.classList.add('nextup');
  }
  $('#chapters').querySelectorAll('.watch').forEach((w) => (w.onclick = (e) => { e.stopPropagation(); if (cast) openLesson(+w.dataset.w); }));
  $('#chapters').querySelectorAll('button.ch:not(.locked)').forEach((b) => (b.onclick = () => openChapter(+b.dataset.n)));
  if (cast) { cast.resetLineup(); cast.setZone(1, 0.5, false); }
  stage.setCamera('tour');
  chips($('#pHand'), [['R', '우완'], ['L', '좌완']], hands.pitcher, (k) => { hands.pitcher = k; saveHands(); });
  chips($('#bHand'), [['R', '우타'], ['L', '좌타']], hands.batter, (k) => { hands.batter = k; saveHands(); });
  chips($('#quality'), ['low', 'mid', 'high'].map((k) => [k, LEVELS[k].label]), stage.qName, (k) => { stage.qFixed = true; stage.setQuality(k); remember(k); });
}

const quiz = { n: 0, data: null, i: 0, score: 0, answered: false, sc: null, ans: null, order: [], wrong: [], round: 1 };
const curQ = () => quiz.data.questions[quiz.order[quiz.i]];

const qCache = {};
async function loadChapter(n) {
  if (!qCache[n]) qCache[n] = await (await fetch(`./data/courses/${courseOf(n)}/ch${String(n).padStart(2, '0')}.json`)).json();
  return qCache[n];
}
// ── 규칙 영상(장마다 문제 전에) ─────────────────────────
let lesson = null;
function openLesson(n) {
  quiz.picking = false;                            // 1장 고르기 문제 도중 영상으로 가도 화면 누르기가 채점되지 않게
  $('#menu').hidden = true; $('#quiz').hidden = true; $('#lesson').hidden = false;
  $('#lsTitle').textContent = `${chLabel(n)} 규칙 영상 · ${CHAPTERS.find((c) => c.n === n).title}`;
  play.speed = 1;
  lesson = lesson || new LessonPlayer({
    stage, cast, startScene, play,
    loadQuestion: async (ch, i) => (await loadChapter(ch)).questions[i],
    onShot: (i, total, text) => {
      $('#lsText').textContent = text;
      $('#lsBar i').style.width = `${((i + 1) / total) * 100}%`;
      $('#lsPrev').disabled = i === 0;
      $('#lsPause').textContent = '⏸ 멈춤';
      $('#lsQuiz').className = i === total - 1 ? 'end' : 'go';
    },
    onEnd: () => { const prog = store.get(); prog['seen' + lesson.n] = true; store.set(prog);   // 끝까지 본 뒤에만 '본 영상'으로 기록
      $('#lsText').textContent = '규칙을 다 봤어요! 이제 문제를 풀며 심판이 되어 볼까요?'; $('#lsQuiz').className = 'end'; },
  });
  const voiceLabel = () => { $('#lsSound').textContent = lesson.canSpeak ? (lesson.sound ? '목소리 켬' : '목소리 끔') : '목소리 없음'; $('#lsSound').disabled = !lesson.canSpeak; };
  voiceLabel(); setTimeout(voiceLabel, 800);
  $('#lsSound').onclick = () => { lesson.setSound(!lesson.sound); voiceLabel(); };
  $('#lsPrev').onclick = () => lesson.go(lesson.i - 1);
  $('#lsNext').onclick = () => lesson.go(lesson.i + 1);
  $('#lsPause').onclick = () => { lesson.pause(!lesson.paused); $('#lsPause').textContent = lesson.paused ? '▶ 계속' : '⏸ 멈춤'; };
  $('#lsHome').onclick = () => { lesson.stop(); $('#lesson').hidden = true; showMenu(); };
  $('#lsQuiz').onclick = () => { lesson.stop(); $('#lesson').hidden = true; openChapter(n, { skipLesson: true }); };
  lesson.start(n);
}

async function openChapter(n, { skipLesson = false } = {}) {
  if (!skipLesson && LESSONS[n] && !store.get()['seen' + n]) { openLesson(n); return; }   // 처음 여는 장은 규칙 영상부터
  const data = await loadChapter(n);
  Object.assign(quiz, { n, data, i: 0, score: 0, order: data.questions.map((_, k) => k), wrong: [], round: 1 });
  $('#menu').hidden = true;
  $('#quiz').hidden = false;
  $('#chTitle').textContent = `${courseOf(n) === 'advanced' ? '' : '기본 '}${chLabel(n)} · ${data.title}`;
  $('#intro').textContent = data.intro;
  $('#zoneToggle').hidden = n !== 2;
  $('#endBtns').hidden = true;
  $('#rewatch').onclick = () => openLesson(n);
  showQuestion();
}

function setButtons(options, enabled) {
  $('#answers').innerHTML = options.map((o) => `<button class="ans" ${enabled ? '' : 'disabled'}>${o}</button>`).join('');
  $('#answers').querySelectorAll('button').forEach((b) => (b.onclick = () => answer(b.textContent)));
}

function showQuestion() {
  restoreSpeed();
  quiz.done = false;
  const q = curQ();
  quiz.answered = false;
  quiz.ans = answerFor(quiz.n, q, quiz.data);
  $('#progress').innerHTML = quiz.order.map((_, k) => `<i class="${k < quiz.i ? 'done' : k === quiz.i ? 'now' : ''}"></i>`).join('');
  $('#feedback').hidden = true;
  $('#next').hidden = true;
  let ask = q.ask;
  if (quiz.n === 3) ask = `지금 볼카운트는 ${q.start.balls}볼 ${q.start.strikes}스트라이크예요. 이번 공 뒤에 어떻게 될까요?`;
  // 2·4장: 문제 글이 공의 위치(=답의 근거)를 먼저 말하지 않게. 원래 글은 답을 고른 뒤 '장면 정리'로 보여 줌
  if (quiz.n === 2) ask = `${q.pitch?.swung ? '타자가 배트를 휘둘렀어요.' : '타자가 치지 않았어요.'} 공이 존을 지나는지 잘 보고 판정해 보세요.`;
  if (quiz.n === 4) ask = '공이 처음 떨어진 곳, 멈춘 곳, 베이스를 지난 곳을 잘 보세요. 페어일까요, 파울일까요?';
  $('#ask').textContent = ask;
  // 볼카운트·아웃·주자 표시판
  const st0 = q.start || q.state || q.spec?.state;
  $('#count').hidden = !(quiz.n === 3 || (quiz.n >= 5 && st0));
  if (quiz.n === 3) drawCount(q.start.balls, q.start.strikes, 0);
  else if (st0) drawCount(st0.balls || 0, st0.strikes || 0, st0.outs || 0, st0.bases);
  const sc = quiz.sc = CHAPTER_SCENES[quiz.n](cast, q, quiz.data);
  stage.setCamera(sc.camera || 'broadcast');
  markCamButton(sc.camera || 'broadcast');
  $('#ctrl').classList.toggle('pickmode', !!sc.pick);
  if (sc.pick) {
    setButtons([], false);
    $('#hint').textContent = '노란 ? 표시가 있는 선수(또는 발밑 동그라미)를 눌러 보세요. 끌면 화면이 돌고, 휠·두 손가락으로 확대돼요.';
    quiz.picking = true;
    startScene(sc, null);
    return;
  }
  quiz.picking = false;
  $('#hint').textContent = sc.duration > 0.5 ? '장면을 잘 보고 판정해 보세요. 장면이 끝나면 답을 고를 수 있어요.' : '';
  $('#wait').hidden = sc.duration <= 0.5;
  $('#wait i').style.width = '0';
  setButtons(quiz.ans.options, sc.duration <= 0.5);
  startScene(sc, () => setButtons(quiz.ans.options, true));
}

function drawCount(b, s, o, bases) {
  const dots = (n, max, cls) => Array.from({ length: max }, (_, k) => `<i class="${k < n ? cls : ''}"></i>`).join('');
  const on = (k) => (bases && bases[k - 1] ? 'on' : '');
  const dia = bases ? `<div class="dia"><span class="b2 ${on(2)}"></span><span class="b3 ${on(3)}"></span><span class="b1 ${on(1)}"></span></div>` : '';
  $('#count').innerHTML = `${dia}<div><b>B</b>${dots(b, 3, 'g')}</div><div><b>S</b>${dots(s, 2, 'y')}</div><div><b>O</b>${dots(Math.min(o, 3), o >= 3 ? 3 : 2, 'r')}</div>`;
}

function answer(choice) {
  if (quiz.answered) return;
  quiz.answered = true;
  const q = curQ();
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
  const recap = (quiz.n === 2 || quiz.n === 4) ? `<p class="recap">장면 정리: ${q.ask}</p>` : '';
  fb.innerHTML = `<strong>${head}</strong>${recap}<p>${q.explain}</p><small>근거: ${q.rule}</small>`;
  if (!ok && !quiz.wrong.includes(quiz.order[quiz.i])) quiz.wrong.push(quiz.order[quiz.i]);
  if (quiz.n === 3 && quiz.ans.result) drawCount(quiz.ans.result.state.balls, quiz.ans.result.state.strikes, quiz.ans.result.state.outs);
  // 5장부터: 플레이가 끝난 뒤의 아웃·주자로 표시판을 바꿈(공수 교대면 3아웃)
  const after = quiz.ans.plan ? { st: quiz.ans.plan.result.state, s0: quiz.ans.plan.startState } : quiz.ans.result?.state ? { st: quiz.ans.result.state, s0: null } : null;
  if (quiz.n >= 5 && after) {
    const over = after.s0 && (after.st.half !== after.s0.half || after.st.inning !== after.s0.inning);
    drawCount(after.st.balls, after.st.strikes, over ? 3 : after.st.outs, over ? [0, 0, 0] : after.st.bases);
  }
  if (quiz.n === 1) cast.labelAll('#ffffff');
  if (quiz.sc?.reveal && stage.cameraName === 'umpire') { stage.setCamera('broadcast'); markCamButton('broadcast'); }
  quiz.sc?.reveal?.(quiz.ans);
  // 틀리면: 판정 결과를 잠깐 보여 준 뒤, 같은 장면을 느리게 다시 보여 주고 끝에서 결과를 다시 짚어 줌
  if (!ok && q.type !== 'pick' && (quiz.sc?.duration || 0) > 1) {
    const at = quiz.i, n = quiz.n;
    $('#hint').textContent = '어디를 놓쳤는지 느린 화면으로 다시 보여 줄게요.';
    clearTimeout(quiz.replayTimer);
    quiz.replayTimer = setTimeout(() => { if (quiz.i === at && quiz.n === n && quiz.answered && !quiz.done && !$('#quiz').hidden) replay(play.speed === 1 ? 0.5 : play.speed); }, 1800);
  }
  $('#next').hidden = false;
  $('#next').textContent = quiz.i + 1 < quiz.order.length ? '다음 문제' : '결과 보기';
}

function next() {
  clearTimeout(quiz.replayTimer);
  if (quiz.i + 1 < quiz.order.length) { quiz.i++; showQuestion(); return; }
  const total = quiz.data.questions.length;
  const prog = store.get();
  const key = 'ch' + quiz.n;
  if (quiz.round === 1) prog[key] = { ...prog[key], best: Math.max(prog[key]?.best || 0, quiz.score), last: quiz.score, total };
  if (!quiz.wrong.length) prog[key] = { ...prog[key], mastered: true };    // 틀린 문제를 모두 고쳐 풀었음
  store.set(prog);
  $('#progress').querySelectorAll('i').forEach((i) => (i.className = 'done'));
  const left = quiz.wrong.length;
  $('#ask').textContent = quiz.round === 1
    ? `${chLabel(quiz.n)}을 마쳤어요! ${total}문제 중 ${quiz.score}문제를 맞혔어요.`
    : (left ? `다시 푼 문제 중 ${left}문제가 아직 헷갈려요.` : '틀렸던 문제를 모두 맞혔어요! 이제 이 장의 규칙을 다 익혔어요.');
  $('#answers').innerHTML = '';
  $('#feedback').hidden = true;
  $('#hint').textContent = left ? '틀린 문제만 다시 풀며 장면을 한 번 더 보세요. 모두 맞히면 이 장을 다 익힌 거예요.'
    : quiz.round === 1 ? '모두 맞혔어요! 다음 장에 도전해 볼까요?' : '다음 장에 도전해 볼까요?';
  $('#next').hidden = true;
  $('#endBtns').hidden = false;
  const nxt = CHAPTERS.find((c) => c.n === quiz.n + 1 && c.ready);
  $('#nextCh').hidden = !nxt;
  $('#nextCh').classList.toggle('big', !left);
  $('#nextCh').onclick = () => nxt && openChapter(nxt.n);
  $('#retryWrong').hidden = !left;
  $('#retryWrong').textContent = `틀린 ${left}문제 다시 풀기`;
  $('#retryWrong').onclick = () => {                     // 틀린 문제만 다시(점수 기록은 첫 판만)
    Object.assign(quiz, { order: [...quiz.wrong], wrong: [], i: 0, score: 0, round: quiz.round + 1 });
    $('#endBtns').hidden = true;
    showQuestion();
  };
  $('#retry').onclick = () => openChapter(quiz.n, { skipLesson: true });
  $('#toMenu').onclick = showMenu;
  quiz.done = true;
}

// ── 3D에서 선수 누르기(1장) ───────────────────────────
// 끌어서 시점을 돌린 것은 고르기로 치지 않음(누른 곳에서 8px 안에서 뗐을 때만)
const ray = new THREE.Raycaster();
let downAt = null;
stage.renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
function pickAt(e) {
  const r = stage.renderer.domElement.getBoundingClientRect();
  const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(m, stage.camera);
  const targets = [...Object.values(cast.f).map((p) => p.obj), ...Object.values(cast.marks || {})];
  const hit = ray.intersectObjects(targets, true).find((h) => h.object.userData.player || h.object.userData.pickN);
  if (hit) return hit.object.userData.player?.id ?? hit.object.userData.pickN;
  // 화면에서 가장 가까운 선수(허리 높이)를 70px 안이면 고름
  let best = 70, n = null;
  for (const pl of Object.values(cast.f)) {
    const w = pl.obj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1, 0)).project(stage.camera);
    if (w.z > 1) continue;
    const d = Math.hypot((w.x + 1) / 2 * r.width - (e.clientX - r.left), (1 - w.y) / 2 * r.height - (e.clientY - r.top));
    if (d < best) { best = d; n = pl.id; }
  }
  return n;
}
stage.renderer.domElement.addEventListener('pointerup', (e) => {
  if (!quiz.picking || quiz.answered || !cast) return;
  if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
  const n = pickAt(e);
  if (!n) return;
  const q = curQ();
  const ok = n === q.pos;
  answer(ok ? quiz.ans.label : '__wrong__');
  // 결과: 누른 선수와 정답 선수에 이름표, 나머지도 번호·이름을 보여 줌
  cast.labelAll('#ffffff');
  cast.f[n].setLabel(`${n} ${NAMES_KO[n]}`, ok ? '#7CFC9A' : '#ff8a80');
  cast.pickMark(n, ok ? 0x5be38a : 0xff6b6b);
  if (!ok) { cast.pickMark(q.pos, 0x5be38a); cast.f[q.pos].setLabel(`${q.pos} ${NAMES_KO[q.pos]}`, '#7CFC9A'); }
});
const NAMES_KO = { 1: '투수', 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수', 6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수' };
// 고르기 표식 위에 손을 올리면 밝게
stage.renderer.domElement.addEventListener('pointermove', (e) => {
  if (!quiz.picking || quiz.answered || !cast?.marks || e.buttons) return;
  const n = pickAt(e);
  for (const [k, m] of Object.entries(cast.marks)) m.fill.material.opacity = +k === n ? 0.5 : 0.18;
  stage.renderer.domElement.style.cursor = n ? 'pointer' : '';
});

// ── 조작 버튼 ─────────────────────────────────────────
function markCamButton(name) {
  document.querySelectorAll('#cams button').forEach((b) => b.classList.toggle('on', b.dataset.cam === name));
}
document.querySelectorAll('#cams button').forEach((b) => (b.onclick = () => {
  if (b.dataset.cam === 'free') stage.freeCamera(); else stage.setCamera(b.dataset.cam);
  markCamButton(b.dataset.cam);
}));
// 틀린 뒤 자동으로 느리게 다시 볼 때 바꾼 속도를 되돌림(다음 문제로 넘어가도)
function restoreSpeed() { if (play.restore != null) { play.speed = play.restore; play.restore = null; } }
function replay(speed = null) {
  if (!quiz.sc) return;
  const keep = quiz.answered;
  const q = curQ();
  quiz.sc = CHAPTER_SCENES[quiz.n](cast, q, quiz.data);
  if (speed) { play.restore = play.speed; play.speed = speed; }
  startScene(quiz.sc, () => {
    restoreSpeed();
    if (keep) quiz.sc.reveal?.(quiz.ans);
    else if (!quiz.answered && !quiz.picking) setButtons(quiz.ans.options, true);   // 장면 도중 다시 보기를 눌러도 답 버튼이 켜지게
  });
}
$('#replay').onclick = () => replay();
$('#slow').onclick = () => {
  play.restore = null;                             // 직접 누른 속도가 자동 느린 재생보다 우선
  play.speed = play.speed === 1 ? 0.25 : 1;
  $('#slow').classList.toggle('on', play.speed !== 1);
  $('#slow').textContent = play.speed === 1 ? '느리게 ×¼' : '보통 속도';
};
$('#zoneToggle').onclick = () => { cast.zone.visible = !cast.zone.visible; };
$('#next').onclick = next;
$('#home').onclick = showMenu;

// ── 구종 연구실 ───────────────────────────────────────
let lab = null;
const labState = { type: 'four', form: 'three', speed: 0.1, cam: 'plate', sc: null };
// 투수·타자 손(메뉴와 연구실이 함께 씀, 다음 접속에도 기억)
const HANDS_KEY = 'bbsim.hands';
const hands = (() => { try { return { pitcher: 'R', batter: 'R', ...JSON.parse(localStorage.getItem(HANDS_KEY) || '{}') }; } catch { return { pitcher: 'R', batter: 'R' }; } })();
function saveHands() { try { localStorage.setItem(HANDS_KEY, JSON.stringify(hands)); } catch { /* 저장 안 돼도 괜찮음 */ } if (cast) Object.assign(cast.hands, hands); }
const SPEEDS = [[1, '×1'], [0.25, '×¼'], [0.1, '×1/10'], [0.025, '×1/40']];
const LAB_CAMS = [['plate', '포수 눈높이'], ['side', '옆에서'], ['ball', '공 따라가기'], ['hand', '손 가까이'], ['broadcast', '중계 화면'], ['free', '자유 회전']];
const clock = (h) => { const hh = Math.floor(h) || 12, mm = Math.round((h % 1) * 60); return `${hh}시 ${String(mm).padStart(2, '0')}분`; };
function chips(el, items, cur, onPick) {
  el.innerHTML = items.map(([k, label]) => `<button data-k="${k}" class="${String(k) === String(cur) ? 'on' : ''}">${label}</button>`).join('');
  el.querySelectorAll('button').forEach((b) => (b.onclick = () => { onPick(b.dataset.k); el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }));
}
function labCamera() {
  const c = labState.cam;
  cast.f[2].show(c !== 'plate');                 // 포수 눈높이 = 내가 포수 → 포수 헬멧이 화면을 가리지 않게
  if (c === 'free') { stage.freeCamera(); return; }
  if (c === 'ball' || c === 'hand') {
    const fm = labState.sc?.followModes;
    if (!fm) return;
    stage.follow = c === 'ball' ? () => fm.ball() || fm.hand() : () => (play.t < FORMS[labState.form].release ? fm.hand() : fm.ball());
    return;
  }
  stage.setCamera(c);
}
function labInfo(info) {
  const K = PITCHES[labState.type];
  const v = info ? `${info.vBreak >= 0 ? '위로' : '아래로'} ${Math.abs(info.vBreak).toFixed(0)}cm` : '-';
  const h = info ? `${info.hBreak >= 0 ? '글러브 쪽' : '팔 쪽'} ${Math.abs(info.hBreak).toFixed(0)}cm` : '-';
  $('#labInfo').innerHTML = `<h2>${K.name} <small style="font-weight:500;color:#5d6b62">· ${FORMS[labState.form].name}</small></h2>
    <div class="stats"><div>구속<b>${info ? info.speed : K.kmh} km/h</b></div><div>회전수<b>${K.rpm} rpm</b></div><div>회전 방향<b>${clock(info ? (info.hand === 'L' ? (24 - info.tilt) % 12 || 12 : info.tilt) : K.tilt)}</b></div>
    <div>휘는 데 쓰는 회전<b>${Math.round(K.eff * 100)}%</b></div><div>무회전 대비 위아래<b>${v}</b></div><div>무회전 대비 좌우<b>${h}</b></div></div>
    <p><b>어떻게 날아가나요?</b> ${K.how}</p><p><b>그립</b> ${K.gripTip}</p>
    <p class="legend">노란 선 = 실제 궤적 · 회색 점선 = 같은 힘으로 회전 없이 던졌을 때 · 회전 방향은 투수 쪽에서 본 시계(12시 = 위로 뜨는 힘)</p>`;
}
function labThrow() {
  labState.sc = lab.scene({ type: labState.type, form: labState.form, camera: labState.cam, hand: hands.pitcher });
  play.speed = labState.speed;
  labCamera();
  labInfo(labState.sc.info);
  startScene(labState.sc, null);
}
function openLab() {
  $('#menu').hidden = true;
  $('#lab').hidden = false;
  lab = lab || new Lab(stage, cast);
  // 구종: 갈래별로 묶어 보여 줌(한 갈래에서 고르면 다른 갈래의 선택은 꺼짐)
  $('#labTypes').innerHTML = PITCH_GROUPS.map(([g], i) => `<div class="pgroup"><small>${g}</small><div class="chips" data-g="${i}"></div></div>`).join('');
  $('#labTypes').querySelectorAll('.chips').forEach((el) => {
    const ks = PITCH_GROUPS[+el.dataset.g][1];
    chips(el, ks.map((k) => [k, PITCHES[k].name]), labState.type, (k) => {
      labState.type = k;
      $('#labTypes').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
      labThrow();
    });
  });
  chips($('#labForms'), Object.entries(FORMS).map(([k, f]) => [k, f.name]), labState.form, (k) => { labState.form = k; labThrow(); });
  chips($('#labHand'), [['R', '오른손(우완)'], ['L', '왼손(좌완)']], hands.pitcher, (k) => { hands.pitcher = k; saveHands(); labThrow(); });
  chips($('#labSpeeds'), SPEEDS, labState.speed, (k) => { labState.speed = +k; play.speed = +k; });
  chips($('#labCams'), LAB_CAMS, labState.cam, (k) => { labState.cam = k; labCamera(); });
  $('#labThrow').onclick = labThrow;
  $('#labGrip').onclick = () => {
    play.running = false;
    const g = lab.gripView(labState.type);
    stage.follow = null;
    stage.camera.position.copy(g.cam);
    stage.camera.fov = 35; stage.camera.updateProjectionMatrix();
    stage.lastLook = g.target.clone();
    stage.freeCamera();
    stage.controls.target.copy(g.target);
    stage.controls.minDistance = 0.12;
    labState.cam = 'free';
    chips($('#labCams'), LAB_CAMS, 'free', (k) => { labState.cam = k; labCamera(); });
    labInfo(null);
  };
  $('#labAxis').onchange = (e) => { lab.showAxis = e.target.checked; };
  $('#labHome').onclick = showMenu;
  $('#labFold').onclick = foldLab;
  labThrow();
}
$('#openLab').onclick = () => cast && openLab();
// ── 선수 되어 보기 ─────────────────────────────────────
let roleMode = null;
// 효과음(방망이·미트·심판 콜) 켜고 끄기
const sfxLabel = () => { $('#sfxBtn').textContent = sfx.on ? '효과음 켬' : '효과음 끔'; };
$('#sfxBtn').onclick = () => { sfx.setOn(!sfx.on); sfxLabel(); if (sfx.on) setTimeout(() => sfx.pop(1), 50); };
sfxLabel();
function renderRoles() {
  $('#roleBtns').innerHTML = Object.entries(ROLES).map(([k, r]) => `<button data-role="${k}" title="${r.desc}">${MEDIA.art.has('role_' + k) ? `<img src="./assets/art/role_${k}.webp" alt="">` : `<i class="ico">${r.icon}</i>`}<span>${r.name}</span></button>`).join('');
  $('#roleBtns').querySelectorAll('button').forEach((b) => (b.onclick = () => cast && openRole(b.dataset.role)));
}
renderRoles();
mediaReady.then(() => { renderRoles(); if (!$('#menu').hidden) showMenu(); });
function openRole(role) {
  $('#menu').hidden = true; $('#quiz').hidden = true; $('#lab').hidden = true; $('#role').hidden = false;
  play.speed = 1;
  roleMode = roleMode || new RoleMode({ stage, cast, play, startScene });
  if (window.__bb) window.__bb.role = roleMode;
  $('#rlHome').onclick = showMenu;
  roleMode.start(role);
}
function foldLab() {
  const f = $('#lab').classList.toggle('folded');
  $('#labFold').textContent = f ? '조작판 펴기' : '조작판 접기';
}

// ── 편의: 전체 화면·카드 접기·키보드 ─────────────────
function fullscreen() {
  const d = document;
  if (d.fullscreenElement) d.exitFullscreen?.(); else d.documentElement.requestFullscreen?.().catch(() => {});
}
document.querySelectorAll('.fs').forEach((b) => (b.onclick = fullscreen));
document.addEventListener('fullscreenchange', () => document.querySelectorAll('.fs').forEach((b) => (b.textContent = document.fullscreenElement ? '창으로' : '전체 화면')));
$('#fold').onclick = () => { const f = $('#card').classList.toggle('folded'); $('#fold').textContent = f ? '펴기 ▴' : '접기 ▾'; };
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'f') { fullscreen(); return; }
  if (!$('#quiz').hidden) {
    if (/^[1-4]$/.test(k)) { $('#answers').querySelectorAll('button')[+k - 1]?.click(); return; }
    if (k === 'enter' || k === ' ') {
      e.preventDefault();
      if (quiz.done) (!$('#retryWrong').hidden ? $('#retryWrong') : $('#nextCh').hidden ? $('#toMenu') : $('#nextCh')).click();
      else if (!$('#next').hidden) $('#next').click();
      return;
    }
    if (k === 'r') $('#replay').click();
    else if (k === 's') $('#slow').click();
    else if (k === 'escape') showMenu();
    return;
  }
  if (!$('#role').hidden && roleMode) {
    if (k === ' ') { e.preventDefault(); roleMode.keySwing?.(); }
    else if (/^[1-9]$/.test(k)) roleMode.keyPitch?.(k);
    else if (k === 'escape') showMenu();
    return;
  }
  if (!$('#lesson').hidden && lesson) {
    if (k === ' ') { e.preventDefault(); $('#lsPause').click(); }
    else if (k === 'arrowright') $('#lsNext').click();
    else if (k === 'arrowleft') $('#lsPrev').click();
    else if (k === 'escape') $('#lsHome').click();
    else if (k === 'enter') $('#lsQuiz').click();
    return;
  }
  if (!$('#lab').hidden) {
    if (k === ' ') { e.preventDefault(); labThrow(); }
    else if (k === 'g') $('#labGrip').click();
    else if (k === 'h') foldLab();
    else if (k === 'escape') showMenu();
  }
});

// ── 시작 ─────────────────────────────────────────────
(async () => {
  try {
    const wantMannequin = new URLSearchParams(location.search).get('model') === 'mannequin';
    // 쓰는 모델 하나만 받음(웨일북에서 처음 여는 시간을 줄이려고)
    await stage.load('./assets/field.glb', wantMannequin ? { mannequin: './assets/player.glb' } : { human: './assets/player_human.glb' },
      (f) => { $('#loadBar i').style.width = `${Math.round(f * 100)}%`; $('#loadMsg').textContent = `야구장을 짓는 중이에요… ${Math.round(f * 100)}%`; });
    cast = new Cast(stage);
    Object.assign(cast.hands, hands);
    window.__bb = { stage, cast, play, startScene };   // 점검용(개발자 도구·자동 스크린숏에서 자세·카메라·장면을 직접 잡을 때)
    stage.onCamera = (name) => {
      if ($('#lab').hidden) cast.ump.obj.visible = name !== 'umpire' && name !== 'bat';   // 타석 카메라에서는 심판이 존을 가리지 않게   // 연구실에서는 심판을 계속 숨김
      if (name === 'free') {                        // 화면을 끌거나 확대하면 '자유 회전' 버튼이 켜짐
        markCamButton('free');
        document.querySelectorAll('#labCams button').forEach((b) => b.classList.toggle('on', b.dataset.k === 'free'));
        if (!$('#lab').hidden) labState.cam = 'free';
      }
    };
    $('#loading').hidden = true;
    showMenu();
  } catch (e) {
    $('#loadMsg').textContent = '3D 파일을 불러오지 못했어요. 새로고침해 보세요. (' + e.message + ')';
    console.error(e);
  }
})();
