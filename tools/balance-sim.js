#!/usr/bin/env node
/* 《꽥꽥 특공대》 전투 밸런스 시뮬레이터
 * index.html의 GameEngine을 화면·소리·저장 없이 그대로 돌려 봇으로 플레이합니다.
 *
 *   node tools/balance-sim.js                      1챕터 정규 모드, 새 계정
 *   node tools/balance-sim.js --chap all --cp rec  전 챕터를 권장 전투력으로
 *   node tools/balance-sim.js --mode boss_rush --bot skilled --n 20
 *
 * --career [--days 5 --perday 8 --patrol 2.5]  새 계정이 며칠째 어느 챕터를 깨는지 보는 성장 실험
 * --lab [무기id,...] [--lv 5]  무기 하나만 들고 초당 피해를 재는 실험 모드
 * --chap  park|city|beach|desert|glacier|volcano|night|void|all
 * --mode  normal|boss_rush|endless|daily_ops
 * --bot   casual(반응 0.25초, 꽥!은 둘러싸였을 때만) | novice(casual처럼 움직이고 카드는 아무거나 선택) | skilled(반응 0.08초, 탄을 피하고 꽥!을 딱 맞춰 씀)
 * --cp    new(새 계정) | rec(챕터 권장 전투력까지 성장)
 * --rules few,glass,...  도전 규칙을 켠다
 * --diff  normal|elite|nightmare  (--cp rec이면 권장 전투력도 난이도에 맞춤)
 * --pacing "{ mobHp: t => 20 + t }"  PACING 값을 임시로 바꿔 시험
 * --duck  오리 id    --n 판 수    --max 최대 초    --view 390x844    --timeline  --dmg(무기별 피해 비중)    --hurt(무엇에 맞았는지)    --raw(판마다의 결과를 JSON 한 줄로)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');
const { spawn } = require('child_process');

const args = {};
process.argv.slice(2).forEach((a, i, all) => {
  if (!a.startsWith('--')) return;
  const next = all[i + 1];
  args[a.slice(2)] = next && !next.startsWith('--') ? next : true;
});
const FILE = args.file || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');
const code = [...html.matchAll(/<script(?![^>]*(?:module|src=))[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');

// 같은 시드면 항상 같은 결과가 나오도록 난수를 고정
let seed = Number(args.seed || 1);
const rand = () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const noop = () => {};
const sandbox = {
  console, setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
  requestAnimationFrame: noop, performance: { now: () => 0 }, navigator: {},
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  document: {
    addEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ style: {}, getContext: () => null, classList: { add: noop, remove: noop, toggle: noop } })
  }
};
sandbox.window = sandbox;
sandbox.addEventListener = noop;
vm.createContext(sandbox);
vm.runInContext(code + `
;globalThis.__q = { GameEngine, SaveManager, SoundEngine, DUCKS, CHAPTERS, WEAPONS, EQUIPMENT_SLOTS, TALENT_LEFT, MAX_EQUIP_LV, computeSquadPower, equipCost: typeof equipCost === 'undefined' ? null : equipCost, DIFFS: CHAPTER_DIFFICULTIES, PACING: typeof PACING === 'undefined' ? {} : PACING };
`, sandbox);
// --pacing "{ mobHp: t => 20 + t }" 처럼 index.html을 고치지 않고 조절값만 바꿔 시험
if (args.pacing) vm.runInContext(`Object.assign(__q.PACING, ${args.pacing})`, sandbox);
sandbox.__rand = rand;
vm.runInContext('Math.random = __rand;', sandbox);
const { GameEngine: G, SaveManager, SoundEngine, DUCKS, CHAPTERS, WEAPONS, EQUIPMENT_SLOTS, TALENT_LEFT, MAX_EQUIP_LV, computeSquadPower, DIFFS } = sandbox.__q;
Object.keys(SoundEngine).forEach(k => { if (/^(play|vibrate)/.test(k) && typeof SoundEngine[k] === 'function') SoundEngine[k] = noop; });
SaveManager.save = noop;
// 화면 전용 효과는 전투 결과에 영향이 없으므로 생략해 빠르게 실행
['spawnParticles', 'spawnDecal', 'spawnShockwave', 'addDmgText', 'spawnComicBurst'].forEach(k => { G[k] = noop; });

const [VW, VH] = String(args.view || '390x844').split('x').map(Number);

function makeSave(chap, opts) {
  const s = SaveManager.createDefault();
  s.seenTutorial = true;
  s.gameMode = opts.mode;
  s.selectedDuck = opts.duck;
  s.selectedChapter = chap.id;
  if (opts.diff) { s.selectedDifficulty = opts.diff; s.chapterMastery = { [chap.id]: 2 }; }
  if (opts.cp === 'rec') {
    // 장비와 왼쪽 재능을 번갈아 올려 권장 전투력에 맞춤
    s.talents = s.talents || {};
    let ti = 0;
    for (let guard = 0; guard < 400 && computeSquadPower(s) < chap.recCp * (opts.diff ? DIFFS[opts.diff].cpMult : 1); guard++) {
      if (guard % 3 === 2 && ti < TALENT_LEFT.length) { s.talents[TALENT_LEFT[ti++].id] = true; continue; }
      const slot = EQUIPMENT_SLOTS.slice().sort((a, b) => (s.equipLevels[a.id] || 1) - (s.equipLevels[b.id] || 1))[0];
      if ((s.equipLevels[slot.id] || 1) < MAX_EQUIP_LV) s.equipLevels[slot.id] = (s.equipLevels[slot.id] || 1) + 1;
    }
  }
  return s;
}

// 16방향을 살펴 가장 덜 위험하면서 목표(보급·상자·경험치)에 가까워지는 쪽으로 이동
function steer(skilled) {
  const p = G.player;
  const look = skilled ? 0.32 : 0.24;
  const goals = [];
  if (G.supplyDrop && !G.arenaLocked) goals.push([G.supplyDrop, 2.2]);
  const item = G.items.find(it => (it.kind === 'crate' || (it.kind === 'heal' && p.hp < p.maxHp * 0.7)) && Math.hypot(it.x - p.x, it.y - p.y) < 380);
  if (item) goals.push([item, 1.6]);
  let gem = null, bd = 420;
  for (const g of G.xpGems) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (d < bd) { bd = d; gem = g; } }
  if (gem) goals.push([gem, 1.2]);
  const ev = G.event && G.event.st, evId = ev && G.chapter.id;
  if (ev && G.event.def.points && evId !== 'void') { const pts = G.event.def.points(ev).map(([x, y]) => ({ x, y })).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)); if (pts[0]) goals.push([pts[0], 2.4]); }
  // 상인이 나오면 절반은 들러서 아무 거래나 맺는다
  if (G.trader) { if (G.trader.want === undefined) G.trader.want = rand() < 0.5 ? Math.floor(rand() * 3) : -1; if (G.trader.want >= 0) goals.push([G.trader.mats[G.trader.want], 3]); }
  const nearby = G.enemies.filter(e => Math.abs(e.x - p.x) < 270 && Math.abs(e.y - p.y) < 270);
  let best = -1, bestScore = -Infinity;
  for (let i = 0; i <= 16; i++) {
    const a = i * Math.PI / 8, spd = i === 16 ? 0 : p.speed;
    let score = 0;
    for (const step of [0.5, 1]) {
      const nx = p.x + Math.cos(a) * spd * look * step, ny = p.y + Math.sin(a) * spd * look * step;
      for (const e of nearby) {
        const d = Math.hypot(e.x + (e.vx || 0) * look * step - nx, e.y + (e.vy || 0) * look * step - ny) - e.r - p.r;
        if (d < 110) score -= (e.isBoss ? 6 : e.isElite ? 3 : 1.4) * Math.exp(-Math.max(0, d) / 22);
      }
      for (const h of G.hazards) if (Math.hypot(h.x - nx, h.y - ny) < h.r + p.r + 8) score -= 8;
      if (evId === 'city') for (const c of ev.cars) if (Math.abs(ny - c.y) < 50) score -= 5;
      if (evId === 'volcano') for (const b of ev.bombs) if (Math.hypot(b.x - nx, b.y - ny) < 78) score -= 5;
      if (evId === 'beach') for (const w of ev.waves) if (w.wait <= 0 && (w.x - p.x) * w.dir < 0 && Math.abs(w.x - p.x) < 330) score -= Math.abs(ny - w.gap) / 40;
      for (const m of G.embers || []) if (Math.hypot(m.x - nx, m.y - ny) < m.r + p.r * 0.6) score -= 2;
      for (const e of nearby) if (e.hop > 0 || (e.wind > 0 && e.kind === 'yeti_slime')) { if (Math.hypot(e.hx - nx, e.hy - ny) < 62) score -= 4; }
      for (const b of G.bossBeams) {
        const ba = b.ang + (b.state === 'fire' ? (b.rotSpeed || 0) * look * step : 0), al = (nx - b.x) * Math.cos(ba) + (ny - b.y) * Math.sin(ba), off = Math.abs((nx - b.x) * Math.sin(ba) - (ny - b.y) * Math.cos(ba));
        if (al > -10 && al < b.len + 10 && off < (b.width || 22) / 2 + p.r + 12) score -= 7;
      }
      if (skilled) for (const pr of G.projs) {
        if (pr.fromEnemy && Math.hypot(pr.x + pr.vx * look * step - nx, pr.y + pr.vy * look * step - ny) < pr.r + p.r + 12) score -= 6;
      }
      const cr = Math.hypot(nx, ny);
      if (cr > G.zoneRadius - 90) score -= (cr - G.zoneRadius + 90) / 20;
      if (G.arenaLocked) { const od = Math.hypot(nx - G.arenaX, ny - G.arenaY); if (od > G.arenaR - 70) score -= (od - G.arenaR + 70) / 25; }
      for (const [g, w] of goals) score -= w * Math.min(1, Math.hypot(g.x - nx, g.y - ny) / 420);
    }
    if (score > bestScore) { bestScore = score; best = i; }
  }
  G.keys = {};
  G.joy = best === 16 ? { active: false, dx: 0, dy: 0 } : { active: true, dx: Math.cos(best * Math.PI / 8), dy: Math.sin(best * Math.PI / 8) };
}

function run(chap, opts) {
  const skilled = opts.bot === 'skilled';
  const save = opts.save || makeSave(chap, opts);
  const m = { lvUp: 0, relic: 0, roulette: 0, evoAt: [], bosses: [], byKind: {}, pauses: [] };
  let end = null;
  G.viewW = VW; G.viewH = VH;
  const pick = ch => {
    const evo = ch.find(c => c.kind === 'evo' || c.kind === 'colormix');
    const up = ch.filter(c => c.kind === 'weapon' && c.nextLv > 1).sort((a, b) => b.nextLv - a.nextLv)[0];
    // 3레벨 이상 무기의 진화 짝꿍이 나오면 우선 선택
    const pair = ch.find(c => c.kind === 'passive' && !G.passives[c.id] && Object.keys(G.weapons).some(id => G.weapons[id] >= 3 && WEAPONS[id].evoPassive === c.id));
    const c = opts.bot === 'novice' ? ch[Math.floor(rand() * ch.length)] : evo || pair || (rand() < 0.7 && up) || ch[Math.floor(rand() * ch.length)];
    if (c === evo) m.evoAt.push(Math.round(G.time));
    G.applyLevelChoice(c);
    G.paused = false;
  };
  G.startRun(DUCKS.find(d => d.id === opts.duck), chap, save, {
    rules: args.rules ? String(args.rules).split(',') : [],
    onLevelUpReady: ch => { m.lvUp++; m.pauses.push(G.time); pick(ch); },
    onRelicReady: ch => { m.relic++; m.pauses.push(G.time); G.applyRelic(ch[Math.floor(rand() * ch.length)]); G.paused = false; },
    onRouletteReady: () => { m.roulette++; m.pauses.push(G.time); pick(G.buildLevelUpChoices()); },
    onRunEnd: r => { end = r; }
  });
  // 무엇에 맞았는지: 레이저·폭발·탄환·부딪힘을 구분해 적는다
  const hits = [], hurt = G.onPlayerDamaged;
  G.onPlayerDamaged = function (n, boss) {
    const p = G.player;
    const why = G.hazards.some(h => h.timer <= 0) ? '폭발' : G.projs.some(q => q.fromEnemy && Math.hypot(q.x - p.x, q.y - p.y) < q.r + p.r + 1) ? '탄환' : G.enemies.some(e => Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r - 2) ? (boss ? '보스충돌' : '잡몹충돌') : boss ? '레이저' : '기타';
    hits.push([why, n / p.maxHp * 100]);
    return hurt.call(this, n, boss);
  };
  const samples = [], tl = [];
  let bossStart = null, lost = 0, lastHp = G.player.hp, minHp = 1, steps = 0;
  while (G.active && G.time < opts.max && steps < opts.max * 120) {
    const p = G.player;
    if (steps % (skilled ? 5 : 15) === 0) steer(skilled);
    // 숙련 봇은 공격이 닿기 직전(흰 고리)에 꽥!을 쓴다
    if (skilled && G.hitCue >= 0 && G.hitCue < 0.2) G.triggerQuack();
    if (steps % 15 === 0) {
      const close = G.enemies.filter(e => Math.hypot(e.x - p.x, e.y - p.y) < 90).length;
      if (close >= 4 && p.quackCd <= 0) G.triggerQuack();
    }
    G.update(1 / 60);
    steps++;
    if (p.hp < lastHp) lost += lastHp - p.hp;
    lastHp = p.hp;
    minHp = Math.min(minHp, p.hp / p.maxHp);
    if (G.currentBoss && !bossStart) { bossStart = { t: G.time, kind: G.currentBoss.kind, lost }; }
    if (!G.currentBoss && bossStart) { m.bosses.push(G.time - bossStart.t); (m.byKind[bossStart.kind] = m.byKind[bossStart.kind] || []).push((lost - bossStart.lost) / p.maxHp * 100); bossStart = null; }
    if (steps % 30 === 0) {
      const z = G.camZoom || 1.08;
      const on = G.enemies.filter(e => Math.abs(e.x - p.x) < VW / 2 / z && Math.abs(e.y - p.y) < VH / 2 / z).length;
      samples.push({ t: G.time, on, all: G.enemies.length, boss: !!G.currentBoss });
      if (steps % 1200 === 0) tl.push(`${Math.round(G.time)}s 화면${on}/전체${G.enemies.length} LV${G.lv} 킬${G.kills} HP${Math.round(p.hp / p.maxHp * 100)}%`);
    }
  }
  G.keys = {};
  G.active = false;
  G.onPlayerDamaged = hurt;
  const field = samples.filter(s => !s.boss);
  const avg = (arr, k) => arr.length ? arr.reduce((a, x) => a + x[k], 0) / arr.length : 0;
  return {
    win: !!(end && end.victory), t: G.time, lv: G.lv, kills: G.kills, combo: G.maxCombo, minHp: minHp * 100, lost,
    on: avg(field, 'on'), onLate: avg(field.filter(s => s.t > 90), 'on'), empty: field.filter(s => s.on === 0).length / Math.max(1, field.length) * 100,
    peak: Math.max(0, ...samples.map(s => s.all)),
    pauses: m.lvUp + m.relic + m.roulette, lvUp: m.lvUp, relic: m.relic, evos: m.evoAt.length, firstEvo: m.evoAt[0], bosses: m.bosses, tl,
    byKind: m.byKind, hits, end,
    weapons: Object.keys(G.weaponDamage).map(k => [k, G.weaponDamage[k]])
  };
}

const opts = { mode: args.mode || 'normal', bot: args.bot || 'casual', cp: args.cp || 'new', duck: args.duck || 'yellow', diff: args.diff, max: Number(args.max || 600) };
const N = Number(args.n || 12);
const med = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : NaN;
const chaps = args.chap === 'all' ? CHAPTERS : CHAPTERS.filter(c => c.id === (args.chap || 'park'));
console.log(`모드 ${opts.mode} · 봇 ${opts.bot} · 전투력 ${opts.cp} · 오리 ${opts.duck} · ${N}판 · 화면 ${VW}x${VH}`);

function simulate(chap) {
  const rs = [];
  for (let i = 0; i < N; i++) { seed = Number(args.seed || 1) * 1000 + i; rs.push(run(chap, opts)); }
  const mean = k => +(rs.reduce((a, r) => a + (r[k] || 0), 0) / N).toFixed(1);
  const bossN = Math.max(0, ...rs.map(r => r.bosses.length));
  const row = {
    챕터: chap.id, 승: rs.filter(r => r.win).length + '/' + N, 시간: Math.round(mean('t')), 최대콤보: Math.round(mean('combo')), 사망초: rs.filter(r => !r.win).map(r => Math.round(r.t)).sort((a, b) => a - b).join(' '), 레벨: mean('lv'), 킬: Math.round(mean('kills')),
    화면적: mean('on'), 후반적: mean('onLate'), '빈화면%': Math.round(mean('empty')), 최대적: Math.max(...rs.map(r => r.peak)),
    최저HP: Math.round(mean('minHp')), 잃은HP: Math.round(mean('lost')),
    선택창: mean('pauses'), 레벨업: mean('lvUp'), 유물: mean('relic'), 진화: mean('evos'), 첫진화: Math.round(med(rs.map(r => r.firstEvo).filter(Boolean))),
    보스초: Array.from({ length: bossN }, (_, i) => Math.round(med(rs.map(r => r.bosses[i]).filter(x => x !== undefined)))).join('/')
  };
  // 보스별로 잃은 체력(최대 체력 대비 %, 중앙값)
  const bk = {}; rs.forEach(r => Object.entries(r.byKind).forEach(([k, v]) => (bk[k] = bk[k] || []).push(...v)));
  row['보스별피해%'] = Object.entries(bk).map(([k, v]) => k + ' ' + Math.round(med(v))).join(' ');
  if (args.hurt) {
    const h = {}; rs.forEach(r => r.hits.forEach(([k, v]) => { const o = h[k] = h[k] || [0, 0]; o[0]++; o[1] += v; }));
    rs[0].tl = Object.entries(h).sort((a, b) => b[1][1] - a[1][1]).map(([k, [c, v]]) => `${k}: 판당 ${(c / N).toFixed(1)}번, 한 번에 체력 ${(v / c).toFixed(1)}%, 합계 ${(v / N).toFixed(0)}%`);
    args.timeline = true;
  }
  if (args.dmg) {
    // 무기별 피해 비중
    const sum = {}; rs.forEach(x => x.weapons.forEach(([k, v]) => { sum[k] = (sum[k] || 0) + v; }));
    const all = Object.values(sum).reduce((a, b) => a + b, 0) || 1;
    rs[0].tl = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + Math.round(v / all * 100) + '%');
    args.timeline = true;
  }
  if (args.raw) console.log('@@RAW' + JSON.stringify(rs.map(r => ({ win: r.win, t: r.t, lv: r.lv, kills: r.kills, on: r.on, pauses: r.pauses, evos: r.evos, bosses: r.bosses }))));
  return { row, tl: args.timeline ? rs[0].tl : [] };
}

/** 무기 실험: 무기 하나만 들고 중반 잡몹(70~108초)과 보스(15초)를 상대로 초당 피해를 잰다 */
function lab(id) {
  const w = WEAPONS[id], lv = w.isEvo ? 1 : Number(args.lv || 5), out = { mob: 0, kill: 0, boss: 0 }, reps = Number(args.n || 3);
  G.viewW = VW; G.viewH = VH;
  for (let r = 0; r < reps; r++) {
    seed = 9000 + r;
    const save = makeSave(CHAPTERS[0], { mode: 'normal', duck: 'yellow', cp: 'new' });
    G.startRun(DUCKS[0], CHAPTERS[0], save, {});
    G.weapons = { [id]: lv }; G.weaponTimers = { [id]: 0 }; G.passives = { chili: 2 }; G.syncPassivesToPlayer();
    G.time = 70; G.bossStep = 1; G.waveEventStep = 9;
    const step = () => {
      if (steps % 15 === 0) steer(false);
      G.player.hp = G.player.maxHp; G.player.invuln = 1; G.xp = 0; G.pendingLevelUps = 0; G.pendingRelics = 0; G.paused = false; G.feverTimer = 0; G.combo = 0;
      G.update(1 / 60); steps++;
    };
    let steps = 0;
    while (G.time < 78) step();
    let d0 = G.weaponDamage[id] || 0, k0 = G.kills, t0 = G.time;
    while (G.time < 108) step();
    out.mob += ((G.weaponDamage[id] || 0) - d0) / (G.time - t0); out.kill += (G.kills - k0) / (G.time - t0);
    G.time = 114.5; while (!G.currentBoss && G.time < 125) step();
    const b = G.currentBoss; let dealt = 0, bt = 0;
    while (b && bt < 15) { const hp = b.hp = b.maxHp = 1e7; b.guardRoom = 1e9; b.fightT = 0; step(); dealt += hp - b.hp; bt += 1 / 60; }
    out.boss += dealt / 15;
  }
  G.active = false;
  return { 무기: id, 이름: w.name, 잡몹초당: Math.round(out.mob / reps), 처치초당: +(out.kill / reps).toFixed(1), 보스초당: Math.round(out.boss / reps) };
}

/** 성장 실험: 새 계정 하나로 연달아 출격하며 보상으로 장비·재능을 올린다. 며칠째 어느 챕터를 깨는지 본다 */
function career(no) {
  const s = SaveManager.createDefault(), log = [], first = {}, perDay = Number(args.perday || 8), days = Number(args.days || 5);
  s.seenTutorial = true; s.gameMode = 'normal';
  const cost = eq => sandbox.__q.equipCost(eq, s.equipLevels[eq.id] || 1);
  const spend = () => {
    for (let g = 0; g < 200; g++) {
      const tal = TALENT_LEFT.find(t => !s.talents[t.id]);
      const eq = EQUIPMENT_SLOTS.filter(q => (s.equipLevels[q.id] || 1) < MAX_EQUIP_LV).sort((a, b) => cost(a) - cost(b))[0];
      const useTal = tal && (!eq || tal.cost / 14 <= cost(eq) / 11);
      if (useTal && s.coins >= tal.cost) { s.coins -= tal.cost; s.talents[tal.id] = true; }
      else if (!useTal && eq && s.coins >= cost(eq)) { s.coins -= cost(eq); s.equipLevels[eq.id] = (s.equipLevels[eq.id] || 1) + 1; }
      else break;
    }
    while (s.gems >= 180) { s.gems -= 180; s.coins += 380; } // 정예 상자(옥수수 몫만 계산)
  };
  let income = 0;
  for (let d = 1; d <= days; d++) {
    // 하루 수입: 일일 퀘스트·활약 상자 + 8시간 순찰(1분에 --patrol × 챕터 배율)
    s.coins += 1150 + (d > 1 ? 480 * Number(args.patrol || 2.5) * CHAPTERS.filter(c => s.trophies >= c.unlockTrophies).pop().coinMult : 0); s.gems += 260; spend();
    for (let k = 0; k < perDay; k++) {
      const cp = computeSquadPower(s);
      const open = CHAPTERS.filter(c => s.trophies >= c.unlockTrophies);
      const chap = open.filter(c => cp >= c.recCp * 0.85).pop() || open[0];
      s.selectedChapter = chap.id;
      const base = no * 7919 + d * 101 + k; seed = base;
      const r = run(chap, { ...opts, save: s });
      const got = r.end || { coins: 0, gems: 0, trophies: 0 };
      s.coins += got.coins + (k % 2 ? 150 : 0); s.gems += got.gems + (k % 2 ? 20 : 0); s.trophies += got.trophies; income += got.coins;
      s.stats.totalKills += r.kills;
      if (r.win && !first[chap.id]) { first[chap.id] = `${(d - 1) * perDay + k + 1}판째`; s.trophies += 15; s.gems += 50; }
      spend();
    }
    log.push(`${d}일째 끝: 전투력 ${computeSquadPower(s)} · 트로피 ${s.trophies} · 장비 평균 ${(EQUIPMENT_SLOTS.reduce((a, q) => a + (s.equipLevels[q.id] || 1), 0) / 6).toFixed(1)}레벨 · 재능 ${Object.keys(s.talents).filter(t => s.talents[t]).length}개 · 갈 수 있는 챕터 ${CHAPTERS.filter(c => s.trophies >= c.unlockTrophies).length}`);
  }
  return { first, log, avgCoins: Math.round(income / (days * perDay)) };
}

if (args.career) {
  if (args.worker) process.stdout.write('@@' + JSON.stringify(career(Number(args.career))));
  else {
    const n = Math.min(Number(args.n || 4), Math.floor(os.cpus().length / 2));
    Promise.all(Array.from({ length: n }, (_, i) => new Promise(res => {
      const rest = process.argv.slice(2).filter((a, k, all) => a !== '--career' && a !== '--n' && all[k - 1] !== '--n');
      const p = spawn(process.execPath, [__filename, ...rest, '--career', String(i + 1), '--worker'], { stdio: ['ignore', 'pipe', 'inherit'] });
      let buf = ''; p.stdout.on('data', d => { buf += d; }); p.on('close', () => res(JSON.parse(buf.slice(buf.indexOf('@@') + 2))));
    }))).then(rs => rs.forEach((r, i) => { console.log(`\n계정 ${i + 1} · 판당 옥수수 평균 ${r.avgCoins}`); r.log.forEach(l => console.log('  ' + l)); console.log('  첫 승리: ' + CHAPTERS.map(c => c.num + '챕터 ' + (r.first[c.id] || '-')).join(' · ')); }));
  }
} else if (args.lab) {
  const ids = Object.keys(WEAPONS).filter(id => args.lab === true || String(args.lab).split(',').includes(id));
  if (args.worker) process.stdout.write('@@' + JSON.stringify(ids.map(lab)));
  else {
    const n = Math.max(1, Math.floor(os.cpus().length / 2)), groups = Array.from({ length: n }, (_, i) => ids.filter((_, k) => k % n === i)).filter(g => g.length);
    Promise.all(groups.map(g => new Promise(res => {
      const p = spawn(process.execPath, [__filename, '--lab', g.join(','), '--worker', ...(args.file ? ['--file', args.file] : []), '--n', String(args.n || 3), '--lv', String(args.lv || 5)], { stdio: ['ignore', 'pipe', 'inherit'] });
      let buf = ''; p.stdout.on('data', d => { buf += d; }); p.on('close', () => res(JSON.parse(buf.slice(buf.indexOf('@@') + 2))));
    }))).then(rs => {
      const all = rs.flat(), sort = evo => all.filter(x => !!WEAPONS[x['무기']].isEvo === evo).sort((a, b) => b['잡몹초당'] - a['잡몹초당']);
      console.log('기본 무기 ' + (args.lv || 5) + '레벨'); console.table(sort(false)); console.log('초월·색채 조합'); console.table(sort(true));
    });
  }
} else if (args.raw) {
  chaps.forEach(simulate);
} else if (args.worker) {
  process.stdout.write('@@' + JSON.stringify(simulate(chaps[0])));
} else {
  // 챕터마다 별도 프로세스로 동시에 실행 (코어 절반까지만 사용)
  const queue = chaps.map((c, i) => ({ c, i }));
  const out = [];
  const next = () => {
    const job = queue.shift();
    if (!job) return Promise.resolve();
    return new Promise(resolve => {
      const argv = [__filename, ...process.argv.slice(2).filter((a, k, all) => a !== '--chap' && all[k - 1] !== '--chap'), '--chap', job.c.id, '--worker'];
      const p = spawn(process.execPath, argv, { stdio: ['ignore', 'pipe', 'inherit'] });
      let buf = '';
      p.stdout.on('data', d => { buf += d; });
      p.on('close', () => { out[job.i] = JSON.parse(buf.slice(buf.indexOf('@@') + 2)); resolve(); });
    }).then(next);
  };
  Promise.all(Array.from({ length: Math.max(1, Math.floor(os.cpus().length / 2)) }, next)).then(() => {
    out.forEach(o => o.tl.forEach(x => console.log('  ' + o.row['챕터'] + ' ' + x)));
    console.table(out.map(o => o.row));
  });
}
