#!/usr/bin/env node
/* 《꽥꽥 특공대》 THRE3RIC ID 연결 시험: node tools/id-check.js [--only 글자]
 * index.html의 SaveManager와 IdLink를 그대로 불러와 가짜 ID(t3)와 가짜 예전 저장소에 붙여 돌린다. 인터넷과 브라우저를 쓰지 않는다.
 * 보는 것: 합치기의 성질, 예전 저장소에서 옮기기(어디서 끊겨도), 사람이 바뀔 때, ID 파일을 못 받을 때, 랭킹. 하나라도 틀리면 종료 코드 1.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const NAMES = ['SAVE_KEY', 'SAVE_RULES', 'MERGE_RULES', 'SaveManager', 'IdLink', 'OLD_RANK_END', 't3Address', 'DUCKS', 'WEAPONS', 'CHAPTERS', 'TALENT_LEFT', 'TALENT_RIGHT', 'MOB_CODEX_INFO', 'EQUIPMENT_SLOTS', 'TROPHY_ROAD', 'DAILY_QUESTS', 'ACHIEVEMENTS', 'STAMP_MISSIONS', 'BATTLE_PASS_TIERS', 'DAILY_ACTIVITY_CHESTS', 'GAME_MODES', 'AppController', 'GameEngine'];
const SCRIPT = new vm.Script([...HTML.matchAll(/<script(?![^>]*(?:module|src=))[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n')
  + '\n;globalThis.__q = {' + NAMES.map(n => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(',') + '};');

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const tests = [], test = (name, fn) => { if (!only || name.includes(only)) tests.push([name, fn]); };
const wait = ms => new Promise(ok => setTimeout(ok, ms)), J = JSON.stringify, copy = v => JSON.parse(J(v));
const must = (ok, why) => { if (!ok) throw Error(why); };
const same = (a, b, why) => must(J(a) === J(b), `${why}: ${J(a)} ≠ ${J(b)}`);
const FAST = 30; // 게임이 기다리는 시간을 이만큼 줄여 돌린다

/* ── 가짜 세상 ──────────────────────────────────────────────── */
/** 새 저장소(ID)와 예전 저장소. 기기와 상관없이 하나씩 있다 */
const world = () => ({ net: true, saves: new Map(), links: new Set(), rank: new Map(), nick: {}, old: { net: true, saves: new Map(), rank: new Map(), broken: false, made: 0 } });
/** 기기: 저장 공간, ID 로그인, 게스트 로그인, 예전 저장소의 로그인 */
const device = (w, o = {}) => ({ w, store: new Map(), id: null, guest: null, old: null, pages: [], ...o });

/** 켠 게임 하나. killAt: 바깥으로 나가는 일이 이 번째가 되면 그 자리에서 꺼진다 */
function page(dev, o = {}) {
  const dom = o.dom;
  const P = { dev, step: 0, dead: false, killAt: o.killAt || 0, opened: 0, toasts: [], asks: [], swaps: 0, log: [] };
  /* 꺼진 게임은 아무것도 바꾸지 못하고 아무 답도 받지 못한다 */
  const never = new Promise(() => {});
  P.tick = () => { if (P.dead) return false; if (++P.step === P.killAt) { P.dead = true; return false; } return true; };
  P.out = async fn => { if (!P.tick()) return never; await wait(0); if (P.dead) return never; const r = await fn(); return P.dead ? never : r; };
  const noop = () => {}, on = {};
  const box = {
    console: { log: noop, warn: noop, error: (...a) => P.log.push(a.map(x => (x && x.message) || String(x)).join(' ')) },
    setTimeout: (fn, ms) => setTimeout(() => P.dead || fn(), (ms || 0) / FAST), clearTimeout, setInterval: noop, clearInterval: noop, requestAnimationFrame: noop, performance: { now: () => 0 }, navigator: {},
    URL, URLSearchParams, Path2D: dom ? class { constructor() { return new Proxy({}, { get: () => () => {} }); } } : undefined, innerWidth: 390, innerHeight: 844, location: { protocol: 'https:', hostname: 'eric1013-pro.github.io', href: 'https://eric1013-pro.github.io/quack-commando/', search: '', ...o.location },
    localStorage: {
      getItem: k => dev.store.has(k) ? dev.store.get(k) : null,
      setItem: (k, v) => { if (dev.full && dev.full(k)) throw Error('QuotaExceededError'); if (P.tick()) dev.store.set(k, String(v)); },
      removeItem: k => { if (P.tick()) dev.store.delete(k); }
    },
    document: dom ? Object.assign(dom, { hidden: false, addEventListener: (t, fn) => { (on[t] = on[t] || []).push(fn); } }) : { hidden: false, addEventListener: (t, fn) => { (on[t] = on[t] || []).push(fn); }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, getContext: () => null, classList: { add: noop, remove: noop, toggle: noop } }) }
  };
  box.window = box; box.addEventListener = (t, fn) => { (on[t] = on[t] || []).push(fn); };
  vm.createContext(box); SCRIPT.runInContext(box);
  P.fire = type => Promise.all((on[type] || []).filter(() => type !== 'DOMContentLoaded').map(fn => fn({})));
  const q = P.q = box.__q, SM = P.SM = q.SaveManager, L = P.L = q.IdLink;
  P.game = {
    save: SM.load(), leaderboardCache: { old: 1 }, isCalm: () => o.calm !== false,
    refreshCloudUI: noop, mountIdButtons: noop, saveReplaced: () => { P.swaps++; }, showToast: (m, t) => P.toasts.push(m), askAside: d => P.asks.push(copy(d))
  };
  if (dom) { P.game = q.AppController; dom.app = P.game; P.game.init(); }
  P.t3 = fakeT3(P); P.old = fakeOld(P);
  if (L) {
    L.loadT3 = async () => { P.loads = (P.loads || 0) + 1; if (dev.noFile) throw Error('Failed to fetch dynamically imported module'); return P.t3; };
    L.openOld = async () => { P.olds = (P.olds || 0) + 1; if (dev.noOld) throw Error('Failed to fetch'); return P.old; };
  }
  dev.pages.push(P);
  /** 켠다. 옮기기까지 끝나거나 꺼질 때까지 기다린다 */
  P.start = async () => { let on = true; const done = L.start(P.game).then(() => { on = false; }); await Promise.race([done, (async () => { while (on && !P.dead) await wait(1); })()]); return P.rest(); };
  /** 하던 일이 끝날 때까지 */
  P.rest = async (ms = 0) => { for (let i = 0; i < 4 && !P.dead; i++) { await wait(2); await Promise.race([L.tail, wait(60)]); } if (ms) await wait(ms); return P; };
  P.play = (fn, opts) => { fn(P.game.save); SM.save(P.game.save, opts); return P.rest(); };
  P.close = () => { P.dead = true; };
  return P;
}

/** index.html에 있는 id로 만든 아주 작은 화면. 그리는 일은 하지 않고, 진짜 AppController가 없는 요소를 찾거나 잘못된 글을 넣는지만 본다 */
function screen() {
  const pen = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? () => ({ width: 1 }) : k === 'getTransform' ? () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) : /^create|^getImage/.test(String(k)) ? () => ({ addColorStop() {}, data: [] }) : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  class El {
    constructor(tag, cls = '', hide) { this.tag = tag; this.cls = new Set(cls.split(/\s+/).filter(Boolean)); this.style = { display: hide ? 'none' : '', setProperty() {} }; this.dataset = {}; this.attrs = {}; this.on = {}; this.isConnected = true; this.textContent = ''; this.innerHTML = ''; this.value = ''; this.clientWidth = 390; this.offsetWidth = 390; }
    get className() { return [...this.cls].join(' '); } set className(v) { this.cls = new Set(v.split(/\s+/).filter(Boolean)); }
    get classList() { const c = this.cls; return { add: (...a) => a.forEach(x => c.add(x)), remove: (...a) => a.forEach(x => c.delete(x)), contains: x => c.has(x), toggle: (x, v = !c.has(x)) => (v ? c.add(x) : c.delete(x), v) }; }
    addEventListener(t, fn) { (this.on[t] = this.on[t] || []).push(fn); } setAttribute(k, v) { this.attrs[k] = v; } removeAttribute(k) { delete this.attrs[k]; } getAttribute(k) { return this.attrs[k]; }
    appendChild(x) { return x; } append() {} remove() { this.isConnected = false; } closest() { return new El('div'); } querySelector() { return new El('i'); } querySelectorAll() { return []; } getContext() { return pen; } getBoundingClientRect() { return { left: 0, top: 0, width: 390, height: 844 }; } focus() {} click() { return this.onclick && this.onclick({ target: this }); }
  }
  const ids = new Map(); for (const [, tag, a] of HTML.slice(HTML.indexOf('<body>')).split('<script>')[0].matchAll(/<(\w+)((?:\s[^<>]*)?)>/g)) { const id = (a.match(/\sid="([^"]+)"/) || [])[1]; if (id) ids.set(id, new El(tag, (a.match(/\sclass="([^"]+)"/) || [])[1], /display:\s*none/.test(a))); }
  ids.get('studioCover').remove(); ids.delete('studioCover');
  const some = sel => [...ids.values()].filter(e => sel.split(',').some(one => { const m = one.trim().match(/^((?:\.[\w-]+)+)$/); return m && m[1].slice(1).split('.').every(c => e.cls.has(c)); }));
  return { ids, body: new El('body'), head: new El('head'), documentElement: new El('html'), getElementById: id => ids.get(id) || null, querySelector: s => some(s)[0] || null, querySelectorAll: some, createElement: t => new El(t), createTextNode: t => t };
}

/** 가짜 ID. 저장의 규칙은 THRE3RIC ID의 saves.js를 그대로 줄인 것이다(받아 간 다음에만 저장, 주인이 바뀌면 stale, 둘 다 바뀌었으면 merge) */
function fakeT3(P) {
  const { dev } = P, { w } = dev, fans = new Set(), subs = new Set(), key = u => 't3id:quack:' + (u || 'guest');
  const memo = new Map(), read = u => JSON.parse(memo.get(key(u)) || dev.store.get(key(u)) || 'null');
  /* 저장 공간이 꽉 차 못 적은 칸은 진짜(disk.js)처럼 메모리에만 둔다. 끄면 사라진다 */
  const write = (u, c) => { if (dev.full && dev.full(key(u))) memo.set(key(u), J(c)); else if (P.tick()) { memo.delete(key(u)); dev.store.set(key(u), J(c)); } return c; };
  const err = code => Object.assign(Error(code), { code });
  let merge, owner = '', seen = null, me = null, serial = 0;
  const cell = (base, dirty, data) => ({ id: P.dev.pages.indexOf(P) + '-' + (++serial) + '-' + Math.random(), base, n: 1, dirty, data });
  const next = (u, c, base, dirty, data) => write(u, { id: c.id, base, n: c.n + 1, dirty, data });
  const took = c => { seen = c ? { id: c.id, n: c.n } : { id: null, n: 0 }; };
  const tell = c => { if (!subs.size) return; took(c); for (const fn of [...subs]) fn(copy(c.data)); };
  /** 서버와 맞춘다 */
  const sync = async (u, say = tell) => {
    if (!u) return true;
    for (let i = 0; i < 5; i++) {
      const r = await P.out(async () => { if (!w.net) throw err('offline'); return copy(w.saves.get(u) || null); }), rev = r ? r.rev : 0, c = read(u);
      if (!c) { if (r) say(write(u, cell(rev, false, JSON.parse(r.json)))); return true; }
      if (c.base === rev && !c.dirty) return true;
      if (rev && c.base !== rev && !c.dirty) { say(next(u, c, rev, false, JSON.parse(r.json))); return true; }
      const both = rev && c.base !== rev, data = both ? merge(copy(c.data), JSON.parse(r.json)) : c.data;
      const ok = await P.out(async () => { if (!w.net) throw err('offline'); if (((w.saves.get(u) || {}).rev || 0) !== rev) return false; w.saves.set(u, { rev: rev + 1, json: J(data) }); return true; });
      if (!ok) continue;
      const now = read(u), quiet = now.n === c.n;
      if (!both) write(u, { ...now, base: rev + 1, dirty: !quiet }); else say(next(u, now, rev + 1, !quiet, quiet ? data : merge(now.data, data)));
      return !read(u).dirty;
    }
    return false;
  };
  const setMe = uid => { const m = uid ? { uid, nick: w.nick[uid] || uid, face: 'duck' } : null; if (J(m) === J(me)) return; me = m; for (const fn of [...fans]) fn(m && { ...m }); };
  const own = uid => { if (owner !== uid) { owner = uid; seen = null; } };
  const enter = async uid => { own(uid); setMe(uid); await sync(uid).catch(() => {}); const c = read(uid); if (c && !(seen && seen.id === c.id && seen.n === c.n)) tell(c); };
  const waits = uid => { const g = read(''); return !!g && g.kept !== uid; };
  const t3 = {
    get me() { return me && { ...me }; },
    async init(o) {
      merge = o.merge; t3.find = o.find; must(o.work === 'quack' && typeof o.merge === 'function' && typeof o.find === 'function', 'init 인자'); await wait(0);
      if (dev.id && w.links.has(dev.id) && !waits(dev.id)) await enter(dev.id);
    },
    onChange: fn => { fans.add(fn); }, button: (el, look) => { (P.buttons = P.buttons || []).push([el, look]); return () => { P.buttons = P.buttons.filter(b => b[0] !== el); }; }, async open() { if (!P.dead) P.opened++; return null; },
    async signOut() { const u = owner; if (u) await sync(u).catch(() => {}); const saved = !u || !(read(u) || {}).dirty; dev.id = null; for (const p of dev.pages) if (!p.dead) p.t3.left(); return { saved }; },
    left() { own(''); setMe(null); },
    save: {
      async get() { await wait(0); if (P.dead) return new Promise(() => {}); const u = owner; if (read(u)) await sync(u).catch(() => {}); else if (u) await sync(u).catch(() => {}); if (u !== owner) return t3.save.get(); const c = read(u); took(c); return c && copy(c.data); },
      async put(d) {
        await null; if (P.dead) return new Promise(() => {});
        P.puts = (P.puts || 0) + 1; const u = owner, c = read(u);
        if (!seen || (seen.id && seen.id !== (c || {}).id)) throw err('stale');
        const behind = c && (seen.id === null || c.n !== seen.n);
        if (!c) took(write(u, cell(0, true, copy(d)))); else if (behind) tell(next(u, c, c.base, true, merge(copy(d), c.data))); else took(next(u, c, c.base, true, copy(d)));
        if (P.dead) return new Promise(() => {});
      },
      onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
    },
    rank: {
      async put(r) {
        return P.out(async () => {
          if (!w.net) throw err('offline');
          for (const k of ['level', 'trophies', 'endless', 'boss', 'kills']) must(Number.isInteger(r[k]) && r[k] >= (k === 'level' ? 1 : 0), '랭킹 숫자 ' + k); must(r.nick && r.nick.trim() === r.nick && [...r.nick].length <= 20, '랭킹 이름 ' + r.nick);
          const id = owner || (dev.guest = dev.guest || 'guest-' + Math.random().toString(36).slice(2, 8)); w.rank.set(id, { ...r, uid: id, id: !!owner, nick: owner ? w.nick[owner] || owner : r.nick, at: Date.now() });
        });
      },
      async top({ by, n }) { return P.out(async () => { if (!w.net) throw err('offline'); must(['trophies', 'endless', 'kills'].includes(by) && n <= 50, '랭킹 인자'); return [...w.rank.values()].sort((a, b) => b[by] - a[by]).slice(0, n).map(copy); }); },
      async uid() { await null; return owner || dev.guest; }
    },
    guest: async () => P.out(async () => { if (!w.net) throw err('offline'); must(!owner, '연결한 사람인데 게스트를 만든다'); return { uid: dev.guest = dev.guest || 'guest-' + Math.random().toString(36).slice(2, 8) }; }),
    /* 시험이 창 대신 하는 일. keep: 이 기기의 기록을 합치지 않고 둔다 */
    async link(uid, keep) {
      dev.id = uid; w.links.add(uid); const g = read('');
      if (g && keep) write('', { ...g, kept: uid });
      if (g && !keep) {
        await sync(uid, () => {}); const r = w.saves.get(uid), all = r ? merge(copy(g.data), JSON.parse(r.json)) : g.data; w.saves.set(uid, { rev: (r ? r.rev : 0) + 1, json: J(all) });
        const c = read(uid); write(uid, c ? { ...c, n: c.n + 1, base: (r ? r.rev : 0) + 1, dirty: false, data: all } : cell((r ? r.rev : 0) + 1, false, all)); memo.delete(key('')); dev.store.delete(key('')); if (dev.guest) { w.rank.delete(dev.guest); dev.guest = null; }
      }
      await enter(uid); await P.rest();
    },
    cell: u => { const c = read(u || ''); return c && c.data; }, flush: () => sync(owner).catch(() => false)
  };
  return t3;
}

/** 가짜 예전 저장소(OldStore가 여는 것과 같은 모양) */
function fakeOld(P) {
  const { dev } = P, { w } = dev, bad = () => { if (!w.old.net) throw Object.assign(Error('unavailable'), { code: 'offline' }); };
  const read = uid => { bad(); const raw = w.old.saves.get(uid); return raw === undefined ? null : typeof raw === 'string' ? raw : copy(raw); };
  return {
    user: () => P.out(async () => dev.old && { uid: dev.old.uid, google: !!dev.old.google }),
    read: uid => P.out(async () => { must(dev.old && dev.old.uid === uid, '남의 세이브를 읽는다'); return read(uid); }),
    dropRank: uid => P.out(async () => { bad(); must(dev.old && dev.old.uid === uid, '남의 랭킹을 지운다'); w.old.rank.delete(uid); }),
    top: (metric, n) => P.out(async () => { bad(); must(n <= 50, '51줄'); return [...w.old.rank.values()].sort((a, b) => b[metric] - a[metric]).slice(0, n).map(copy); }),
    warm() {},
    find() { P.popups = (P.popups || 0) + 1; const pick = dev.pick; return P.out(async () => { if (pick instanceof Error) throw pick; if (!pick) return null; const save = read(pick); return save && { uid: pick, save, dropRank: () => P.out(async () => { bad(); w.old.rank.delete(pick); }) }; }); }
  };
}

/* ── 기록 만들기 ────────────────────────────────────────────── */
let seed = 20261224;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1)), some = list => list.filter(() => rnd() < 0.4), pick = list => list[int(0, list.length - 1)];
const lab = page(device(world())), Q = lab.q, SM = Q.SaveManager, IDS = a => a.map(x => x.id);
const NOW = Date.now(), DAYS = ['', '2026-12-23', '2026-12-24', '2026-12-25'];
const mapOf = (keys, lo, hi) => Object.fromEntries(some(keys).map(k => [k, int(lo, hi)]));
/** 진짜 이름표로 채운 아무 기록. 시각과 날짜가 일부러 자주 겹친다 */
function anySave() {
  const ducks = ['yellow', ...some(IDS(Q.DUCKS))], chaps = IDS(Q.CHAPTERS), s = SM.createDefault();
  Object.assign(s, {
    coins: int(0, 90000), gems: int(0, 5000), dna: int(0, 90), energy: int(0, 60), maxEnergy: pick([30, 40]), trophies: int(0, 900), accountLv: int(1, 40), accountXp: int(0, 119),
    selectedDuck: pick(ducks), selectedChapter: pick(chaps), gameMode: pick(IDS(Q.GAME_MODES)), selectedDifficulty: pick(['normal', 'elite', 'nightmare']), bestEndlessSec: int(0, 900), bossRushClears: int(0, 9), maxComboEver: int(0, 3000),
    chapterMastery: mapOf(chaps, 0, 3), bestTimes: mapOf(chaps, 0, 600), firstClearedChapters: some(chaps), dailyOpsClearedDay: pick(DAYS),
    dailyQuestDayKey: pick(DAYS), dailyQuestStats: { runs: int(0, 9), kills: int(0, 9000), bosses: int(0, 9), levelUps: int(0, 60), opsOrShop: int(0, 3) }, claimedQuests: some(IDS(Q.DAILY_QUESTS)), dailyChestClaimed: some(IDS(Q.DAILY_ACTIVITY_CHESTS)),
    shopDayKey: pick(DAYS), shopDailySeed: int(0, 3), shopRerollsUsed: int(0, 2), shopExchangeCounts: mapOf(['ex_energy', 'ex_dna', 'shard_yellow'], 0, 3), claimedDeals: some(['deal_free', 'deal_a', 'deal_b', 'deal_c']),
    unlockedDucks: [...new Set(ducks)], duckStars: { yellow: int(1, 5), ...mapOf(ducks, 1, 5) }, duckShards: mapOf(IDS(Q.DUCKS), 0, 80), squadWingmen: [pick([null, ...ducks]), pick([null, ...ducks])],
    talents: Object.fromEntries(some(IDS(Q.TALENT_LEFT.concat(Q.TALENT_RIGHT))).map(k => [k, true])), equipLevels: mapOf(IDS(Q.EQUIPMENT_SLOTS), 1, 20),
    claimedTrophies: some(IDS(Q.TROPHY_ROAD)), claimedAchievements: some(IDS(Q.ACHIEVEMENTS)), claimedStamps: some(IDS(Q.STAMP_MISSIONS)), claimedChapterChests: some(chaps.flatMap(c => [60, 120, 180].map(t => c + '_' + t))),
    codexWeapons: some(Object.keys(Q.WEAPONS)), codexMobs: some(Q.MOB_CODEX_INFO.map(m => m.kind)), chestPityCount: int(0, 9), bpXp: int(0, 1500), bpPremium: rnd() < 0.3, bpClaimedFree: some(Q.BATTLE_PASS_TIERS.map(t => t.lv)), bpClaimedPrem: some(Q.BATTLE_PASS_TIERS.map(t => t.lv)),
    lastFreeSupplyTime: int(0, 5) * 1e5, lastCheckInTime: pick([0, NOW - 9e7, NOW - 1e6]), checkInDay: int(0, 6), lastPatrolTime: NOW - int(0, 9) * 6e5, lastEnergyTime: NOW - int(0, 9) * 6e4,
    seenTutorial: rnd() < 0.5, stats: Object.fromEntries(['totalKills', 'runsPlayed', 'bossesKilled', 'totalJustDodges', 'totalRelics', 'totalEvos'].map(k => [k, int(0, 90000)])),
    soundMuted: rnd() < 0.5, soundVolume: pick([0, 0.5, 1]), musicVolume: pick([0, 0.3, 0.6]), bgmEnabled: rnd() < 0.5, hapticEnabled: rnd() < 0.5, leftHanded: rnd() < 0.5, showDmgNums: rnd() < 0.5, screenShakeEnabled: rnd() < 0.5, graphicsQuality: pick(['high', 'medium']),
    playerName: pick(['', '', '하얀 오리', '노을', '특공 대장']), nameAt: 0, updatedAt: NOW - int(0, 3) * 1e6
  });
  if (s.playerName) s.nameAt = NOW - int(0, 2) * 1e6;
  if (rnd() < 0.3) { delete s.nameAt; } // 이름을 정한 때를 적지 않던 예전 기록
  if (rnd() < 0.1) for (const k of some(Object.keys(s))) if (k !== 'unlockedDucks') delete s[k]; // 항목이 빠진 아주 오래된 기록
  return s;
}
const clean = s => SM.inspect(copy(s)).data;
/** 뒤 기록에 있던 것이 앞 기록에서 줄었으면 그 항목 이름들. 날짜가 바뀌면 새로 시작하는 것은 같은 날일 때만 본다 */
function lost(all, one) {
  const a = clean(all), b = clean(one), out = [], day = k => a[k] === b[k];
  for (const k of ['coins', 'gems', 'dna', 'energy', 'maxEnergy', 'trophies', 'accountLv', 'accountXp', 'bestEndlessSec', 'bossRushClears', 'maxComboEver', 'chestPityCount', 'bpXp', 'lastFreeSupplyTime', 'lastCheckInTime', 'dailyOpsClearedDay', 'dailyQuestDayKey', 'shopDayKey']) if (!(a[k] >= b[k])) out.push(k);
  for (const k of ['chapterMastery', 'bestTimes', 'duckStars', 'duckShards', 'equipLevels', 'stats', 'talents', ...(day('dailyQuestDayKey') ? ['dailyQuestStats'] : []), ...(day('shopDayKey') ? ['shopExchangeCounts'] : [])]) for (const id of Object.keys(b[k])) if (!((a[k][id] || 0) >= b[k][id])) out.push(k + '.' + id);
  for (const k of ['unlockedDucks', 'firstClearedChapters', 'claimedTrophies', 'claimedAchievements', 'claimedStamps', 'claimedChapterChests', 'codexWeapons', 'codexMobs', 'bpClaimedFree', 'bpClaimedPrem', ...(day('dailyQuestDayKey') ? ['claimedQuests', 'dailyChestClaimed'] : []), ...(day('shopDayKey') && a.shopRerollsUsed === b.shopRerollsUsed && a.shopDailySeed === b.shopDailySeed ? ['claimedDeals'] : [])]) for (const id of b[k]) if (!a[k].includes(id)) out.push(k + ':' + id);
  for (const k of ['bpPremium', 'seenTutorial']) if (b[k] && !a[k]) out.push(k);
  if (b.playerName && !a.playerName) out.push('playerName');
  return out;
}
const kept = (all, one, why) => { must(all, why + ': 기록이 없다'); const l = lost(all, one); must(!l.length, `${why}: 줄어든 항목 ${l.slice(0, 6)}`); };
/** 이야기에 쓰는 기록: 서로 다른 것을 가진 두 벌 */
const HOME = () => ({ ...SM.createDefault(), coins: 4321, gems: 90, trophies: 210, accountLv: 7, playerName: '내 기록', unlockedDucks: ['yellow', 'white'], duckStars: { yellow: 3 }, duckShards: { white: 7 }, bpXp: 640, bpPremium: true, bpClaimedPrem: [1, 2], equipLevels: { weapon: 9 }, stats: { runsPlayed: 9, totalKills: 9000 }, updatedAt: NOW - 5e6 });
const AWAY = () => ({ ...SM.createDefault(), coins: 100, gems: 700, trophies: 180, accountLv: 6, playerName: '내 기록', unlockedDucks: ['yellow', 'red'], duckStars: { yellow: 2, red: 4 }, bpXp: 90, talents: { t_atk1: true }, equipLevels: { boots: 8 }, stats: { runsPlayed: 12, totalKills: 7000 }, updatedAt: NOW - 9e6 });
const local = dev => JSON.parse(dev.store.get(Q.SAVE_KEY) || 'null');
const moved = dev => JSON.parse(dev.store.get(Q.SAVE_KEY + '_moved') || '{}');
const oldRow = (uid, s) => ({ uid, nickname: s.playerName || '특공대 #' + uid.slice(-4).toUpperCase(), selectedDuck: 'yellow', accountLv: s.accountLv, trophies: s.trophies, bestEndlessSec: s.bestEndlessSec, bossRushClears: s.bossRushClears, totalKills: s.stats.totalKills || 0, isGoogle: false });
const oldUser = (w, uid, save) => { if (save) w.old.saves.set(uid, copy(save)); w.old.rank.set(uid, oldRow(uid, save || HOME())); };
const seedId = (w, uid, save, nick) => { w.links.add(uid); if (nick) w.nick[uid] = nick; if (save) w.saves.set(uid, { rev: 1, json: J(save) }); };
const inCloud = (w, uid) => { const r = w.saves.get(uid); return r && JSON.parse(r.json); };

/* ── 1. 합치기 ──────────────────────────────────────────────── */
test('표: 저장 항목이 하나도 빠지지 않았다', () => {
  same(Object.keys(Q.MERGE_RULES).sort(), Object.keys(Q.SAVE_RULES).sort(), '합치기 표'); same(Object.keys(SM.createDefault()).sort(), Object.keys(Q.SAVE_RULES).sort(), '새 기록');
});
test('합치기: 순서를 바꿔도 같다 (3,000쌍)', () => { for (let i = 0; i < 3000; i++) { const a = anySave(), b = anySave(); same(SM.merge(a, b), SM.merge(b, a), i + '번째'); } });
test('합치기: 같은 것을 다시 합쳐도 같다 (3,000쌍)', () => { for (let i = 0; i < 3000; i++) { const a = anySave(), b = anySave(), ab = SM.merge(a, b); same(SM.merge(ab, b), ab, i + '번째 b'); same(SM.merge(a, ab), ab, i + '번째 a'); same(SM.merge(ab, ab), ab, i + '번째 ab'); } });
test('합치기: 셋을 어떤 차례로 묶어도 같다 (3,000벌)', () => { for (let i = 0; i < 3000; i++) { const a = anySave(), b = anySave(), c = anySave(); same(SM.merge(SM.merge(a, b), c), SM.merge(a, SM.merge(b, c)), i + '번째'); } });
test('합치기: 어느 항목도 줄지 않는다 (5,000쌍)', () => { for (let i = 0; i < 5000; i++) { const a = anySave(), b = anySave(), ab = SM.merge(a, b); kept(ab, a, i + '번째 앞'); kept(ab, b, i + '번째 뒤'); } });
test('합치기: 결과가 검사 표를 그대로 통과하고 넣은 기록은 바뀌지 않는다', () => {
  for (let i = 0; i < 800; i++) { const a = anySave(), b = anySave(), before = J([a, b]), ab = SM.merge(a, b), r = SM.inspect(copy(ab)); same(r.bad, [], '틀린 항목'); must(J([a, b]) === before, '넣은 기록이 바뀜'); same({ ...r.data, updatedAt: 0 }, { ...ab, updatedAt: 0 }, '다시 읽은 것'); must(J(ab).length < 32768, '너무 큼'); }
});
test('합치기: 고른 것과 설정은 더 최근에 저장한 쪽', () => {
  const a = { ...HOME(), selectedDuck: 'white', soundMuted: true, leftHanded: true }, b = { ...AWAY(), selectedDuck: 'red', soundMuted: false }, r = SM.merge(b, a); same([r.selectedDuck, r.soundMuted, r.leftHanded], ['white', true, true], '최근 쪽'); same(SM.merge({ ...a, updatedAt: 5 }, b).selectedDuck, 'red', '반대');
});
test('합치기: 하루 기록은 날이 다르면 늦은 날, 같은 날이면 모두', () => {
  const day = (k, o) => ({ ...HOME(), dailyQuestDayKey: k, shopDayKey: k, ...o });
  const r = SM.merge(day('2026-12-24', { claimedQuests: ['q_a'], dailyQuestStats: { runs: 5, kills: 10 }, claimedDeals: ['deal_free'] }), day('2026-12-24', { claimedQuests: ['q_b'], dailyQuestStats: { runs: 2, kills: 90 }, claimedDeals: ['deal_a'] }));
  same([r.claimedQuests, r.dailyQuestStats.runs, r.dailyQuestStats.kills, r.claimedDeals], [['q_a', 'q_b'], 5, 90, ['deal_a', 'deal_free']], '같은 날');
  const d = SM.merge(day('2026-12-23', { claimedQuests: ['q_a'], updatedAt: NOW }), day('2026-12-24', { claimedQuests: ['q_b'], updatedAt: 5 })); same([d.dailyQuestDayKey, d.claimedQuests], ['2026-12-24', ['q_b']], '다른 날');
});
test('합치기: 새 기기에서 잠깐 한 기록이 패스와 이름을 지우지 않는다', () => {
  const fresh = { ...SM.createDefault(), bpXp: 35, stats: { runsPlayed: 1, totalKills: 300 }, updatedAt: NOW }, r = SM.merge(fresh, HOME()); same([r.bpXp, r.bpPremium, r.bpClaimedPrem, r.playerName], [640, true, [1, 2], '내 기록'], '패스');
});
test('합치기: 읽을 수 없는 쪽은 버리고 나머지를 쓴다', () => { kept(SM.merge(HOME(), null), HOME(), '뒤가 null'); kept(SM.merge('x', HOME()), HOME(), '앞이 글자'); same(SM.merge({ ...HOME(), coins: '<img>' }, AWAY()).coins, 500, '태그'); });

/* ── 2. 예전 저장소에서 옮기기 ──────────────────────────────── */
/** 예전 기록 세 가지를 가진 기기에서 켠 다음 확인할 것 */
const settled = (dev, uid, why) => { const m = moved(dev); must(m.saved && m.ranked && m.uid === uid, `${why}: 옮김 표시 ${J(m)}`); must(!dev.w.old.rank.has(uid), why + ': 예전 랭킹 줄이 남음'); must(dev.w.old.saves.has(uid), why + ': 예전 세이브를 지움'); must(dev.w.old.made === 0, why + ': 예전 저장소에 로그인을 만듦'); };
test('옮기기 · 게스트: 기기와 예전 저장소의 기록이 모두 새 저장에 남는다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'old-anon' } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'old-anon', AWAY());
  const p = await page(dev).start(); for (const [n, s] of [['기기', local(dev)], ['새 저장', p.t3.cell()], ['게임', p.game.save]]) { kept(s, HOME(), n); kept(s, AWAY(), n); }
  settled(dev, 'old-anon', '게스트'); same([...w.rank.values()].map(r => [r.nick, r.trophies, r.id]), [['내 기록', 210, false]], '새 랭킹'); same(p.opened, 0, '창'); same(w.saves.size, 0, '서버 저장');
  p.close(); const again = await page(dev).start(); same([again.opened, again.olds || 0], [0, 0], '다음에 켤 때'); kept(again.game.save, HOME(), '다음에 켤 때');
});
test('옮기기 · Google 연동: 기록을 옮기고 연결 창을 딱 한 번 권한다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'old-goo', google: true } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'old-goo', AWAY());
  const p = await page(dev).start(); kept(p.t3.cell(), AWAY(), '새 저장'); kept(p.t3.cell(), HOME(), '새 저장'); settled(dev, 'old-goo', 'Google'); same(p.opened, 1, '창'); p.close();
  for (let i = 0; i < 2; i++) { const q = await page(dev).start(); same(q.opened, 0, '다시 켰을 때 창'); q.close(); }
});
test('옮기기 · Google 연동: 로비가 바쁘면 창을 미루고, 이미 연결했으면 권하지 않는다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'old-goo', google: true } }); oldUser(w, 'old-goo', AWAY()); const p = await page(dev, { calm: false }).start(); same(p.opened, 0, '바쁠 때'); must(!moved(dev).asked, '권하지도 않고 권했다고 적음'); p.close();
  const q = page(dev, { calm: false }); await q.start(); await q.t3.link('ID1'); q.game.isCalm = () => true; await p.rest(60); same(q.opened, 0, '연결한 뒤');
});
test('옮기기 · 두 기기: 어느 쪽 기록도 잃지 않고 한 ID로 모인다', async () => {
  const w = world(), cloud = AWAY(), A = device(w, { old: { uid: 'G', google: true } }), B = device(w, { old: { uid: 'G', google: true } }), onB = { ...SM.createDefault(), gems: 5000, unlockedDucks: ['yellow', 'blue'], stats: { runsPlayed: 3, totalKills: 10 } };
  oldUser(w, 'G', cloud); A.store.set(Q.SAVE_KEY, J(HOME())); B.store.set(Q.SAVE_KEY, J(onB));
  const a = await page(A).start(); await a.t3.link('ID1'); await a.play(s => { s.coins += 1000; }); await a.t3.flush();
  const b = await page(B).start(); await b.t3.link('ID1'); await b.t3.flush(); for (const s of [HOME(), cloud, onB]) kept(inCloud(w, 'ID1'), s, '서버'); same(inCloud(w, 'ID1').coins, 5321, '두 기기의 옥수수'); kept(b.game.save, HOME(), '나중 기기의 게임');
  await a.t3.save.get(); await a.rest(); kept(a.game.save, onB, '먼저 기기의 게임'); settled(A, 'G', '먼저 기기'); same(moved(B).saved, true, '나중 기기');
});
test('옮기기 · 새 기기: 아무것도 하지 않은 처음 상태는 올리지 않는다', async () => {
  const w = world(), dev = device(w), p = await page(dev).start(); await p.play(s => { s.dailyQuestDayKey = '2026-12-24'; s.shopDayKey = '2026-12-24'; s.energy = 29; }); await p.play(s => { s.soundMuted = true; });
  same([p.t3.cell(), p.puts || 0, w.rank.size, dev.guest], [null, 0, 0, null], '올린 것'); await p.play(s => { s.coins += 5; }); must(p.t3.cell(), '하고 나서도 올리지 않음');
});
test('새 기기 · 예전 기록 찾기: 누른 순간 Google 창을 열고, 찾은 것을 ID에 합친다', async () => {
  const w = world(), dev = device(w, { pick: 'G' }); oldUser(w, 'G', AWAY()); seedId(w, 'ID1'); const p = await page(dev).start(); await p.play(s => { s.gems = 9000; }); await p.t3.link('ID1'); await p.L.old();
  const asked = p.t3.find(); same(p.popups, 1, '누른 순간 연 창'); same(await asked, true, '찾음'); await p.t3.flush(); await p.rest(60); kept(inCloud(w, 'ID1'), AWAY(), '서버'); same([p.game.save.gems, inCloud(w, 'ID1').gems], [9000, 9000], '이 기기에서 한 것'); must(!w.old.rank.has('G') && w.rank.has('ID1'), '예전 랭킹 줄'); must(w.old.saves.has('G'), '예전 세이브');
  same(await p.t3.find(), true, '한 번 더'); kept(p.game.save, AWAY(), '한 번 더');
});
test('새 기기 · 예전 기록 찾기: 없으면 false, 닫거나 끊기면 던지고 기록은 그대로', async () => {
  const w = world(), dev = device(w), p = await page(dev).start(); await p.play(s => { s.coins = 777; }); same(await p.t3.find(), false, '없음');
  for (const code of ['closed', 'blocked', 'offline']) { dev.pick = Object.assign(Error(code), { code }); same(await p.t3.find().then(() => '던지지 않음', e => e.code), code, code); } dev.pick = 'G'; w.old.saves.set('G', '깨진 글'); same(await p.t3.find(), false, '읽을 수 없는 세이브'); same(p.game.save.coins, 777, '기록');
});
test('옮기기: 세이브 읽기가 실패하면 표시하지 않고 다음에 다시 한다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G', google: true } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY()); w.old.net = false;
  const p = await page(dev).start(); must(!moved(dev).saved, '실패했는데 옮겼다고 적음'); must(w.old.rank.has('G'), '실패했는데 랭킹을 지움'); same(p.opened, 0, '창'); kept(p.t3.cell(), HOME(), '기기 기록'); p.close(); w.old.net = true;
  const q = await page(dev).start(); kept(q.t3.cell(), AWAY(), '다음에'); settled(dev, 'G', '다음에'); same(q.opened, 1, '다음에 창');
});
test('옮기기: 예전 저장소 파일을 못 받아도 게임은 되고, 다시 이어지면 그 자리에서 옮긴다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G' }, noOld: true }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY()); const p = await page(dev).start(); must(!moved(dev).saved, '표시'); await p.play(s => { s.coins += 1; }); same(p.t3.cell().coins, 4322, '저장'); dev.noOld = false; await p.fire('online'); await p.rest(60); kept(p.t3.cell(), AWAY(), '이어진 뒤'); settled(dev, 'G', '이어진 뒤');
});
test('옮기기: 예전 세이브가 없는 사람은 기기 기록만 옮기고 끝낸다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G' } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', null); const p = await page(dev).start(); kept(p.t3.cell(), HOME(), '새 저장'); must(moved(dev).saved && moved(dev).ranked && !w.old.rank.has('G'), '표시와 랭킹');
});
test('옮기기: 예전 로그인이 없으면 세 번 켜 보고 그만 찾는다', async () => { const dev = device(world()); for (let i = 0; i < 5; i++) { const p = await page(dev).start(); same(p.olds || 0, i < 3 ? 1 : 0, i + 1 + '번째'); p.close(); } });
test('옮기기: 새 저장을 다시 읽어 다르면 옮겼다고 적지 않는다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G' } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY()); const p = page(dev), get = p.t3.save.get; let n = 0; p.t3.save.get = async () => { const d = await get(); return ++n > 1 && d ? { ...d, unlockedDucks: ['yellow'] } : d; }; await p.start(); must(!moved(dev).saved && w.old.rank.has('G'), '적었다'); p.close(); const q = await page(dev).start(); kept(q.t3.cell(), AWAY(), '다음에');
});
test('옮기기: 새 랭킹에 못 올렸으면 예전 줄을 남기고 다음에 지운다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G' } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY()); w.net = false; const p = await page(dev).start(); must(moved(dev).saved && !moved(dev).ranked && w.old.rank.has('G'), '표시'); p.close(); w.net = true; const q = await page(dev).start(); settled(dev, 'G', '다음에'); same(w.rank.size, 1, '새 줄');
});
/** 어느 순간에 꺼져도 다음에 켜면 다 있다. one(k)는 k번째 일에서 꺼 보고, 끊기기 전에 다 끝났으면 false */
const everywhere = async one => { let total = 0; for (let k = 1; k < 200; k += 8) { const cut = await Promise.all(Array.from({ length: 8 }, (_, i) => one(k + i))); total += cut.filter(Boolean).length; if (cut.includes(false)) { must(total > 6, `끊어 본 곳이 ${total}곳뿐`); return total + '곳'; } } throw Error('끝나지 않는다'); };
for (const [name, old, link] of [['게스트', { uid: 'G' }], ['Google 연동', { uid: 'G', google: true }], ['이미 연결한 기기', { uid: 'G', google: true }, 'ID1']]) test(`옮기기 · 도중에 끊김: ${name}, 바깥 일 하나하나에서 꺼 본다`, () => everywhere(async k => {
  const mine = { ...SM.createDefault(), coins: 99999, unlockedDucks: ['yellow', 'gold'], stats: { runsPlayed: 50, totalKills: 5 }, updatedAt: NOW - 1e6 };
  const w = world(), dev = device(w, { old }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY()); if (link) { seedId(w, link, mine); dev.id = link; }
  const p = await page(dev, { killAt: k }).start(), cut = p.dead; p.close();
  if (link) { kept(inCloud(w, link), mine, `${k}번째: ID의 기록`); must(!inCloud(w, link).unlockedDucks.includes('white'), `${k}번째: 묻지 않고 섞음`); }
  let opened = p.opened;
  for (let i = 0; i < 2; i++) { const q = await page(dev).start(); await q.rest(30); opened += q.opened; if (i && link) { must(q.asks.length, `${k}번째: 묻지 않음`); must(await q.L.joinAside(), `${k}번째: 합치지 못함`); } q.close(); }
  const q = await page(dev).start(); for (const s of [HOME(), AWAY(), ...(link ? [mine] : [])]) kept(q.game.save, s, `${k}번째에서 끊긴 뒤`);
  must(moved(dev).saved && !w.old.rank.has('G') && w.old.saves.has('G'), `${k}번째: 표시와 랭킹 ${J(moved(dev))}`); must(opened <= 1, `${k}번째: 창 ${opened}번`); q.close(); return cut;
}));
test('예전 기록 찾기 · 도중에 끊김: 하나하나에서 꺼도 다시 찾으면 다 있다', () => everywhere(async k => {
  const w = world(), dev = device(w, { pick: 'G' }); oldUser(w, 'G', AWAY()); seedId(w, 'ID1', HOME()); dev.id = 'ID1'; const p = await page(dev).start(); p.killAt = p.step + k;
  const r = await Promise.race([p.t3.find(), (async () => { while (!p.dead) await wait(1); })()]); await p.rest(60); const cut = p.dead; p.close();
  const q = await page(dev).start(); kept(q.game.save, HOME(), `${k}번째: 있던 기록`); if (r === true) kept(q.game.save, AWAY(), `${k}번째: 찾았다고 한 기록`);
  same(await q.t3.find(), true, `${k}번째: 다시`); await q.t3.flush(); kept(inCloud(w, 'ID1'), AWAY(), `${k}번째: 다시 찾은 것`); q.close(); return cut;
}));

/* ── 3. 사람이 바뀔 때 ──────────────────────────────────────── */
test('사람: 게스트가 연결하면 기록이 그대로 이어진다', async () => {
  const w = world(), dev = device(w), p = await page(dev).start(); await p.play(s => { Object.assign(s, HOME()); }); const obj = p.game.save; await p.t3.link('ID1'); must(p.game.save === obj, '전투 엔진이 들고 있는 기록이 떨어져 나감'); kept(p.game.save, HOME(), '연결한 뒤'); same(local(dev).idOwner, 'ID1', '기기 기록의 주인'); await p.rest(60); same([...w.rank.keys()], ['ID1'], '랭킹'); same(p.asks, [], '물음');
  await p.play(s => { s.coins = 10; }); await p.t3.flush(); same(inCloud(w, 'ID1').coins, 10, '쓴 옥수수'); p.close(); const q = await page(dev).start(); same([q.game.save.coins, inCloud(w, 'ID1').coins], [10, 10], '다시 켰을 때 되살아남');
});
test('사람: 로그아웃하면 게스트로 돌아가고, ID의 기록을 게스트로 올리지 않는다', async () => {
  const w = world(), dev = device(w), p = await page(dev).start(); await p.play(s => { Object.assign(s, HOME(), { soundMuted: true }); }); await p.t3.link('ID1'); await p.play(s => { s.trophies = 500; }); await p.L.signOut(); await p.rest(60);
  same([p.game.save.trophies, p.game.save.coins, p.game.save.playerName, p.game.save.soundMuted, local(dev).idOwner || ''], [0, 500, '', true, ''], '게스트의 새 게임(소리 설정은 그대로)'); same([p.t3.cell(), dev.guest, w.rank.has('ID1')], [null, null, true], '게스트로 올린 것'); same(inCloud(w, 'ID1').trophies, 500, 'ID의 기록');
  p.close(); const q = await page(dev).start(); same([q.game.save.trophies, q.t3.cell(), dev.guest], [0, null, null], '다시 켠 뒤');
});
test('사람: 이 기기에 그대로 두었던 게스트 기록은 로그아웃하면 돌아온다', async () => {
  const w = world(), dev = device(w); seedId(w, 'ID1', AWAY()); const p = await page(dev).start(); await p.play(s => { Object.assign(s, HOME()); }); await p.t3.link('ID1', true); same([p.game.save.coins, p.game.save.unlockedDucks.includes('white')], [100, false], 'ID의 기록'); same(p.asks, [], '다시 묻지 않음');
  await p.play(s => { s.coins = 50; }); await p.t3.flush(); must(!inCloud(w, 'ID1').unlockedDucks.includes('white'), '섞임'); await p.L.signOut(); await p.rest(60); kept(p.game.save, HOME(), '게스트 기록'); same(p.game.save.coins, 4321, '게스트 옥수수');
});
test('사람: 앞 사람의 기록이 다음 사람의 ID로 올라가지 않는다', async () => {
  for (const next of [null, AWAY()]) {
    const w = world(), dev = device(w); seedId(w, 'AAA', HOME()); seedId(w, 'BBB', next); dev.id = 'AAA'; const p = await page(dev).start(); kept(p.game.save, HOME(), '앞 사람'); await p.L.signOut(); await p.rest(60); await p.t3.link('BBB'); await p.play(s => { s.dna += 1; }); await p.t3.flush(); const b = inCloud(w, 'BBB'); must(b && !b.unlockedDucks.includes('white') && b.coins !== 4321 && !b.bpPremium, '섞임 ' + J(b && b.unlockedDucks)); same(inCloud(w, 'AAA').coins, 4321, '앞 사람의 기록'); must(!local(dev).unlockedDucks.includes('white'), '기기에 섞임');
  }
});
test('사람: 꺼진 사이 다른 사람이 들어와 있어도 섞이지 않는다', async () => {
  const w = world(), dev = device(w); seedId(w, 'AAA', HOME()); seedId(w, 'BBB', AWAY()); dev.id = 'AAA'; const p = await page(dev).start(); p.close(); dev.id = 'BBB'; const q = await page(dev).start(); same(q.game.save.unlockedDucks.includes('white'), false, '게임'); await q.play(s => { s.dna++; }); await q.t3.flush(); must(!inCloud(w, 'BBB').unlockedDucks.includes('white'), '서버');
});
test('사람: ID를 부르지 못한 동안 앞 사람이 한 것은 따로 두었다가 그 사람이 오면 합친다', async () => {
  const w = world(), dev = device(w); seedId(w, 'AAA', HOME()); seedId(w, 'BBB', AWAY()); dev.id = 'AAA'; (await page(dev).start()).close(); dev.noFile = true; const off = await page(dev).start(); await off.play(s => { s.unlockedDucks.push('gold'); s.coins = 9999; }); off.close(); dev.noFile = false; dev.id = 'BBB';
  const b = await page(dev).start(); await b.play(s => { s.dna++; }); await b.t3.flush(); must(!inCloud(w, 'BBB').unlockedDucks.includes('gold'), '다음 사람에게 섞임'); same(b.asks, [], '남의 기록을 합치겠냐고 물음'); await b.L.signOut(); await b.rest(); must(!b.game.save.unlockedDucks.includes('gold'), '게스트에 섞임'); await b.t3.link('AAA'); await b.rest(60); must(b.game.save.unlockedDucks.includes('gold') && b.game.save.coins === 9999, '돌아온 사람의 기록이 없음'); await b.t3.flush(); must(inCloud(w, 'AAA').unlockedDucks.includes('gold'), '서버');
});
test('사람: 이미 연결된 기기에 있던 옛 기록은 묻고 나서만 합친다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G', google: true } }); seedId(w, 'ID1', { ...SM.createDefault(), coins: 60, stats: { runsPlayed: 1 } }); dev.id = 'ID1'; dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY());
  const p = await page(dev).start(); same(p.game.save.coins, 60, 'ID의 기록으로 시작'); same(p.asks.length, 1, '물음'); kept(p.asks[0], HOME(), '묻는 기록'); kept(p.asks[0], AWAY(), '묻는 기록'); same(p.opened, 0, '창'); must(!inCloud(w, 'ID1').unlockedDucks.includes('white'), '묻기 전에 섞음');
  p.L.leaveAside(); must(w.old.rank.has('G'), '합치지 않은 기록의 랭킹을 지움'); p.close(); const q = await page(dev).start(); same(q.asks, [], '따로 두기로 한 뒤'); same(q.olds || 0, 0, '옮긴 뒤 또 부름'); must(q.L.asideOf(), '설정에서 볼 기록'); must(await q.L.joinAside(), '합치기'); await q.t3.flush(); kept(inCloud(w, 'ID1'), HOME(), '합친 뒤'); kept(inCloud(w, 'ID1'), AWAY(), '합친 뒤'); same(q.L.asideOf(), null, '남은 것'); await q.rest(30); must(!w.old.rank.has('G') && w.rank.has('ID1'), '합친 뒤의 랭킹');
});
test('사람: 따로 둔 기록은 로그아웃하면 게스트로 돌아온다', async () => {
  const w = world(), dev = device(w); seedId(w, 'ID1', AWAY()); dev.id = 'ID1'; dev.store.set(Q.SAVE_KEY, J(HOME())); const p = await page(dev).start(); p.L.leaveAside(); await p.L.signOut(); await p.rest(60); kept(p.game.save, HOME(), '게스트'); must(!p.game.save.unlockedDucks.includes('red'), 'ID의 기록이 섞임'); kept(p.t3.cell(), HOME(), '게스트 저장'); same(p.L.asideOf(), null, '남은 것');
});
test('사람: 주인이 바뀐 줄 모르고 저장하면(stale) 새 기록을 받아 이어 간다', async () => {
  const w = world(), dev = device(w); seedId(w, 'AAA', HOME()); dev.id = 'AAA'; const p = await page(dev).start(); const put = p.t3.save.put; let once = true; p.t3.save.put = async d => { if (once) { once = false; throw Object.assign(Error('stale'), { code: 'stale' }); } return put(d); }; await p.play(s => { s.coins = 9; }); await p.rest(60); same([p.game.save.coins, p.t3.cell('AAA').coins], [9, 9], '이어 감');
});
test('사람: 다른 탭에서 로그아웃하면 이 탭도 앞 사람의 기록을 놓는다', async () => {
  const w = world(), dev = device(w); seedId(w, 'AAA', HOME()); dev.id = 'AAA'; const a = await page(dev).start(), b = await page(dev).start(); await a.L.signOut(); await b.rest(); same([a.game.save.coins, b.game.save.coins], [500, 500], '두 탭'); await b.play(s => { s.gems += 1; }); same(b.t3.cell().coins, 500, '게스트 저장'); must(!local(dev).unlockedDucks.includes('white'), '기기');
});
test('기기 저장이 꽉 차도 주인이 섞이지 않는다', async () => {
  const w = world(), dev = device(w); dev.store.set(Q.SAVE_KEY, J(HOME())); seedId(w, 'ID1', AWAY()); const p = await page(dev).start(); dev.full = k => k === Q.SAVE_KEY; await p.t3.link('ID1', true); await p.rest(60); p.close(); dev.full = null; const q = await page(dev).start(); same(q.game.save.unlockedDucks.includes('white'), false, 'ID의 게임'); await q.play(s => { s.dna++; }); await q.t3.flush(); must(!inCloud(w, 'ID1').unlockedDucks.includes('white'), '서버에 섞임');
});

test('기기 저장이 꽉 찬 뒤 한 것이 다음에 켤 때 옛 기록에 덮이지 않는다', async () => {
  const w = world(), dev = device(w, { id: 'ID1' }); seedId(w, 'ID1', HOME()); const p = await page(dev).start(); dev.full = k => k === Q.SAVE_KEY; await p.play(s => { s.unlockedDucks.push('gold'); s.trophies = 400; }); await p.t3.flush(); p.close(); dev.full = null; const q = await page(dev).start(); await q.t3.flush(); for (const s of [q.game.save, inCloud(w, 'ID1')]) must(s.unlockedDucks.includes('gold') && s.trophies === 400, '사라짐');
});
test('두 탭이 따로 둔 기록을 서로 지우지 않는다', async () => {
  const w = world(), dev = device(w); seedId(w, 'AAA', AWAY()); const a = await page(dev).start(), b = await page(dev).start(); a.L.keep('', HOME()); b.L.keep('BBB', AWAY()); a.L.note({ uid: 'G', saved: true }); b.L.note({ asked: true }); b.L.leaveAside(); const all = JSON.parse(dev.store.get(Q.SAVE_KEY + '_aside')); same(Object.keys(all).sort(), ['', 'BBB'], '따로 둔 기록'); same([moved(dev).saved, moved(dev).asked], [true, true], '옮긴 자리');
});

const tickTab = p => { Object.assign(p.game.save, { energy: 10, lastEnergyTime: Date.now() - 130000 }); must(p.SM.tickEnergy(p.game.save), '기운'); p.SM.save(p.game.save, { skipCloud: true, preserveTimestamp: true }); }; // 로비의 frameLoop가 하는 일
for (const id of [null, 'ID1']) test('두 탭: 다른 탭이 기운만 채워 적어도 이 탭에서 한 것이 남는다 · ' + (id || '게스트'), async () => {
  const w = world(), dev = device(w, { id }); if (id) seedId(w, id, HOME()); else dev.store.set(Q.SAVE_KEY, J(HOME())); const a = await page(dev).start(), b = await page(dev).start(); await a.play(s => { s.trophies = 900; s.unlockedDucks.push('gold'); s.coins = 50; }); if (id) await a.t3.flush(); tickTab(b); a.close(); b.close();
  const q = await page(dev).start(); if (id) await q.t3.flush(); for (const s of [q.game.save, id ? inCloud(w, id) : q.t3.cell(), local(dev)]) same([s.trophies, s.unlockedDucks.includes('gold'), s.coins], [900, true, 50], '새 기록');
});
test('두 탭: 옛 버전이 열려 있던 탭이 덮어 적어도 새 버전에서 한 것이 남는다', async () => {
  const w = world(), dev = device(w); dev.store.set(Q.SAVE_KEY, J(HOME())); const a = await page(dev).start(); await a.play(s => { s.trophies = 900; s.unlockedDucks.push('gold'); }); a.close(); dev.store.set(Q.SAVE_KEY, J({ ...HOME(), energy: 12 })); const q = await page(dev).start(); for (const s of [q.game.save, q.t3.cell()]) { kept(s, { ...HOME(), energy: 0 }, '옛 탭'); must(s.trophies === 900 && s.unlockedDucks.includes('gold'), '새 기록'); }
});
test('ID 쪽 칸만 꽉 차도 게스트가 한 것이 다음에 켤 때 남는다', async () => {
  const w = world(), dev = device(w); dev.store.set(Q.SAVE_KEY, J(HOME())); const a = await page(dev).start(); dev.full = k => k === 't3id:quack:guest'; await a.play(s => { s.trophies = 900; s.unlockedDucks.push('gold'); }); same(local(dev).trophies, 900, '기기'); a.close(); dev.full = null; const q = await page(dev).start(); for (const s of [q.game.save, q.t3.cell()]) must(s.trophies === 900 && s.unlockedDucks.includes('gold'), '사라짐');
});
test('옮기는 때 저장이 꽉 찼으면 옮겼다고 적지 않고 다음에 다시 한다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G' } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY()); dev.full = k => k === Q.SAVE_KEY || k === 't3id:quack:guest'; const p = await page(dev).start(); await p.rest(60); must(!moved(dev).saved && w.old.rank.has('G'), '옮겼다고 적음'); p.close(); dev.full = null; const q = await page(dev).start(); await q.rest(60); kept(q.game.save, HOME(), '기기'); kept(q.game.save, AWAY(), '예전 저장소'); must(moved(dev).saved && !w.old.rank.has('G'), '다시 옮김');
});
test('따로 둘 자리가 없으면 앞 기록을 버리지 않고 알린다', async () => {
  const w = world(), dev = device(w, { id: 'ID1' }); seedId(w, 'ID1', AWAY()); dev.store.set(Q.SAVE_KEY, J(HOME())); dev.full = k => k === Q.SAVE_KEY + '_aside'; const p = await page(dev).start(); await p.rest(60); kept(p.game.save, HOME(), '게임'); must(/저장 공간/.test(p.L.getState().error), '알리지 않음'); await p.play(s => { s.dna++; }); await p.t3.flush(); must(!inCloud(w, 'ID1').unlockedDucks.includes('white') && !w.rank.has('ID1'), '남의 ID로 올라감'); kept(local(dev), HOME(), '기기'); p.close();
  dev.full = null; const q = await page(dev).start(); await q.rest(60); same(q.game.save.unlockedDucks.includes('white'), false, '자리가 나면 ID의 기록'); kept(q.L.asideOf(), HOME(), '따로 둔 것'); same(q.L.getState().error, '', '남은 알림');
});
test('두 탭: 한 탭에서 합친 "따로 둔 기록"이 다른 탭에서 되살아나지 않는다', async () => {
  const w = world(), dev = device(w, { id: 'ID1' }); seedId(w, 'ID1', AWAY()); dev.store.set(Q.SAVE_KEY, J(HOME())); const a = await page(dev).start(), b = await page(dev).start(); must(await a.L.joinAside(), '합치기'); b.L.leaveAside(); same([J(JSON.parse(dev.store.get(Q.SAVE_KEY + '_aside'))), b.L.asideOf()], ['{}', null], '되살아남');
});

/* ── 4. 파일을 못 받을 때, 여러 기기 ────────────────────────── */
test('ID 파일을 못 받아도 게임은 그대로 되고, 나중에 받으면 그동안 한 것을 올린다', async () => {
  const w = world(), dev = device(w); seedId(w, 'ID1', HOME()); dev.id = 'ID1'; (await page(dev).start()).close(); dev.noFile = true; const p = await page(dev).start(); same(p.L.getState().status, 'off', '상태'); same(p.game.save.coins, 4321, '기록'); await p.play(s => { s.coins = 4000; s.unlockedDucks.push('blue'); }); same([local(dev).coins, local(dev).idOwner], [4000, 'ID1'], '기기 저장');
  dev.noFile = false; await p.fire('online'); await p.rest(60); await p.t3.flush(); same([p.loads, p.L.getState().status, inCloud(w, 'ID1').coins, inCloud(w, 'ID1').unlockedDucks.includes('blue')], [2, 'on', 4000, true], '이어진 뒤');
});
test('file://로 열면 ID와 예전 저장소를 부르지 않는다', async () => { const dev = device(world(), { old: { uid: 'G' } }); dev.store.set(Q.SAVE_KEY, J(HOME())); const p = await page(dev, { location: { protocol: 'file:', hostname: '', href: 'file:///C:/x/index.html' } }).start(); await p.play(s => { s.coins++; }); same([p.loads || 0, p.olds || 0, p.L.getState().status, local(dev).coins], [0, 0, 'file', 4322], 'file'); await p.L.ranking('trophies', 20).then(() => must(false, '랭킹을 받았다'), () => {}); });
test('인터넷이 없어도 기기에 저장되고, 이어지면 ID에 올라간다', async () => {
  const w = world(), dev = device(w); seedId(w, 'ID1', HOME()); dev.id = 'ID1'; const p = await page(dev).start(); w.net = false; await p.play(s => { s.coins = 1; }); p.close(); const q = await page(dev).start(); same(q.game.save.coins, 1, '끊긴 채 다시 켬'); w.net = true; await q.fire('online'); await q.rest(); await q.t3.flush(); same(inCloud(w, 'ID1').coins, 1, '서버');
});
test('다른 기기에서 쓴 옥수수가 되살아나지 않는다', async () => {
  const w = world(), A = device(w, { id: 'ID1' }), B = device(w, { id: 'ID1' }); seedId(w, 'ID1', HOME()); const a = await page(A).start(); a.close(); const b = await page(B).start(); await b.play(s => { s.coins = 21; s.equipLevels.weapon = 12; }); await b.t3.flush();
  /* 다음 날 첫 기기를 켜면 하루 기록이 저절로 새로 시작된다. 이것만으로 "둘 다 바뀌었다"고 보지 않는다 */
  const c = page(A); Object.assign(c.game.save, { dailyQuestDayKey: '2026-12-25', shopDayKey: '2026-12-25', claimedQuests: [], energy: 30 }); c.SM.save(c.game.save); await c.start(); same([c.game.save.coins, c.game.save.equipLevels.weapon], [21, 12], '첫 기기'); await c.play(s => { s.dna++; }); await c.t3.flush(); same(inCloud(w, 'ID1').coins, 21, '서버');
});
test('두 기기에서 따로 했으면 합친다', async () => {
  const w = world(), A = device(w, { id: 'ID1' }), B = device(w, { id: 'ID1' }); seedId(w, 'ID1', HOME()); (await page(A).start()).close(); const b = await page(B).start(); await b.play(s => { s.unlockedDucks.push('red'); s.coins = 9000; }); await b.t3.flush(); A.noFile = true; const off = await page(A).start(); await off.play(s => { s.unlockedDucks.push('gold'); }); off.close(); A.noFile = false; const a = await page(A).start(); await a.t3.flush(); for (const s of [a.game.save, inCloud(w, 'ID1')]) must(s.unlockedDucks.includes('red') && s.unlockedDucks.includes('gold') && s.coins === 9000, '합친 것 ' + J(s.unlockedDucks));
});
test('기기 기록이 깨졌거나 지워졌으면 새 게임으로 덮지 않고 새 저장에서 되찾는다', async () => {
  for (const bad of [null, '{"coins":12', '5']) { const w = world(), dev = device(w); const p = await page(dev).start(); await p.play(s => { Object.assign(s, HOME()); }); p.close(); if (bad === null) dev.store.delete(Q.SAVE_KEY); else dev.store.set(Q.SAVE_KEY, bad); const q = await page(dev).start(); kept(q.game.save, HOME(), String(bad)); kept(q.t3.cell(), HOME(), '새 저장'); }
});
test('기기 기록이 지워진 채 ID 없이 한 번 켜도, 다음에 되찾는다', async () => {
  for (const id of [null, 'ID1']) { const w = world(), dev = device(w, { id }); if (id) seedId(w, id, HOME()); const p = await page(dev).start(); if (!id) await p.play(s => { Object.assign(s, HOME()); }); p.close(); dev.store.delete(Q.SAVE_KEY); dev.noFile = true; const off = await page(dev).start(); await off.play(s => { s.shopDayKey = '2026-12-24'; }); off.close(); dev.noFile = false; const q = await page(dev).start(); kept(q.game.save, HOME(), id || '게스트'); if (id) await q.t3.flush(); kept(id ? inCloud(w, id) : q.t3.cell(), HOME(), '새 저장'); }
});
test('초기화와 백업 코드는 새 저장에도 그대로 옮겨진다', async () => {
  const w = world(), dev = device(w); seedId(w, 'ID1', HOME()); dev.id = 'ID1'; const p = await page(dev).start(); const code = p.SM.exportCode(p.game.save); must(!Buffer.from(code.slice(4), 'base64').toString().includes('ID1'), '백업 코드에 주인이 들어감'); p.game.save = p.SM.createDefault(); p.SM.save(p.game.save); await p.rest(60); await p.t3.flush(); same(inCloud(w, 'ID1').coins, 500, '초기화'); p.close(); const q = await page(dev).start(); same(q.game.save.coins, 500, '초기화한 뒤 다시 켬'); const r = q.SM.importCode(code); must(r, '불러오기'); q.game.save = r; await q.rest(); await q.t3.flush(); kept(inCloud(w, 'ID1'), HOME(), '불러온 기록');
});
test('두 탭에서 번갈아 해도 어느 쪽도 사라지지 않는다', async () => {
  const w = world(), dev = device(w), a = await page(dev).start(), b = await page(dev).start(); await a.play(s => { s.unlockedDucks.push('red'); s.trophies = 30; }); await b.play(s => { s.unlockedDucks.push('blue'); s.gems = 800; }); await a.play(s => { s.dna += 1; }); for (const s of [a.game.save, a.t3.cell(), local(dev)]) must(s.unlockedDucks.includes('red') && s.unlockedDucks.includes('blue') && s.trophies === 30 && s.gems === 800, J(s.unlockedDucks));
});
test('시험용 주소는 localhost에서만 듣는다', () => {
  const at = (hostname, search) => Q.t3Address({ hostname, search, href: `http://${hostname}/a/index.html${search}` }), real = 'https://eric1013-pro.github.io/thre3ric-id/v1/t3id.js'; same(at('eric1013-pro.github.io', '?t3=https://x.y/a.js'), real, '공개 주소'); same(at('localhost', ''), real, '값 없음'); same(at('localhost', '?t3=/fake/t3id.js'), 'http://localhost/fake/t3id.js', '시험'); same(at('localhost.evil.com', '?t3=/a.js'), real, '비슷한 이름');
});

/* ── 5. 랭킹 ────────────────────────────────────────────────── */
const newRow = (uid, o) => ({ uid, nick: uid, face: '', id: false, duck: 'white', level: 3, trophies: 0, endless: 0, boss: 0, kills: 1, at: NOW, ...o });
test('랭킹: 두 저장소를 합쳐 차례대로 보여 주고 20줄로 자른다', async () => {
  const w = world(), dev = device(w); for (let i = 0; i < 25; i++) { w.rank.set('n' + i, newRow('n' + i, { trophies: i * 2, endless: 100 - i, kills: i + 1 })); w.old.rank.set('o' + i, { ...oldRow('o' + i, HOME()), trophies: i * 2 + 1, totalKills: 5000 + i }); } const p = await page(dev).start(), rows = await p.L.ranking('trophies', 20); same([rows.length, rows[0].uid, rows[1].uid, rows[19].trophies], [20, 'o24', 'n24', 30], '차례'); must(rows.every((r, i) => !i || rows[i - 1].trophies >= r.trophies), '큰 것부터'); same((await p.L.ranking('bestEndlessSec', 20))[0].bestEndlessSec, 100, '무한 생존'); same((await p.L.ranking('totalKills', 20))[0].totalKills, 5024, '누적 처치'); same(rows[1].nickname, 'n24', '이름'); same(rows[1].selectedDuck, 'white', '오리');
});
test('랭킹: 같은 사람이 두 번 나오지 않는다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G' } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY()); w.old.rank.set('X', { ...oldRow('X', HOME()), trophies: 77, totalKills: 1234, accountLv: 4 }); w.rank.set('x2', newRow('x2', { trophies: 77, kills: 1234, level: 4 })); const p = await page(dev).start();
  w.old.rank.set('G', oldRow('G', AWAY())); /* 다른 기기의 옛 화면이 예전 줄을 다시 올렸다 */ const rows = await p.L.ranking('trophies', 20); same(rows.filter(r => r.isMe).length, 1, '나'); same(rows.length, 2, J(rows.map(r => r.uid)));
});
test('랭킹: 한쪽이 끊겨도 보여 주고, 둘 다 끊기면 던진다', async () => {
  const w = world(), dev = device(w); w.rank.set('n', newRow('n')); w.old.rank.set('o', oldRow('o', HOME())); const p = await page(dev).start(); w.old.net = false; same((await p.L.ranking('trophies', 20)).map(r => r.uid), ['n'], '예전이 끊김'); w.old.net = true; w.net = false; same((await p.L.ranking('trophies', 20)).map(r => r.uid), ['o'], '새 것이 끊김'); w.old.net = false; same(await p.L.ranking('trophies', 20).then(() => 'x', () => '던짐'), '던짐', '둘 다');
});
test('랭킹: 2027-02-28이 지나면 예전 목록을 부르지 않는다', async () => {
  same(new Date(Q.OLD_RANK_END + 9 * 36e5).toISOString().slice(0, 10), '2027-02-28', '끝나는 날'); const w = world(), dev = device(w); w.rank.set('n', newRow('n')); w.old.rank.set('o', oldRow('o', HOME())); const p = await page(dev).start(); p.L.today = () => Q.OLD_RANK_END + 1; same((await p.L.ranking('trophies', 20)).map(r => r.uid), ['n'], '지난 뒤'); p.L.today = () => Q.OLD_RANK_END - 1; same((await p.L.ranking('trophies', 20)).length, 2, '전날');
});
test('랭킹: 게스트는 닉네임, ID는 ID 이름으로 올리고, 이름이 없으면 번호 이름을 쓴다', async () => {
  const w = world(), dev = device(w); w.nick.ID1 = '노을'; const p = await page(dev).start(); await p.play(s => { s.trophies = 5; s.stats.runsPlayed = 1; }); p.L.afterRun(); await p.rest(80); must(/^특공대 #[0-9A-Z]{4}$/.test(w.rank.get(dev.guest).nick), '번호 이름 ' + J([...w.rank.values()])); await p.play(s => { s.playerName = '<b>꽥</b>'; }); p.L.renamed(); await p.rest(80); same(w.rank.get(dev.guest).nick, 'b꽥/b', '닉네임'); same(J(p.game.leaderboardCache), '{}', '보여 주던 목록'); await p.t3.link('ID1'); await p.rest(60); same([...w.rank.values()].map(r => r.nick), ['노을'], 'ID 이름');
});
test('랭킹: ID의 이름을 바꾸면 다음에 켤 때 랭킹 이름도 바뀐다', async () => { const w = world(), dev = device(w, { id: 'ID1' }); seedId(w, 'ID1', HOME(), '노을'); const p = await page(dev).start(); await p.play(s => { s.trophies++; }); p.L.afterRun(); await p.rest(80); same(w.rank.get('ID1').nick, '노을', '처음'); p.close(); w.nick.ID1 = '새벽'; if (w.rename) w.rename('ID1'); const q = await page(dev).start(); await q.rest(80); same(w.rank.get('ID1').nick, '새벽', '바꾼 뒤'); });
test('랭킹: 게스트의 줄을 옮기다 끊긴 뒤 다른 사람이 다녀가도 게스트의 줄이 다시 생긴다', async () => {
  const w = world(), dev = device(w, { old: { uid: 'G' } }); dev.store.set(Q.SAVE_KEY, J(HOME())); oldUser(w, 'G', AWAY()); seedId(w, 'FFF', { ...SM.createDefault(), coins: 1, trophies: 3, stats: { runsPlayed: 1 } }); const p = page(dev), put = p.t3.rank.put; p.t3.rank.put = async () => { throw Object.assign(Error('offline'), { code: 'offline' }); }; await p.start(); p.t3.rank.put = put; await p.t3.link('FFF', true); await p.rest(200); await p.L.signOut(); await p.rest(100); p.close(); const q = await page(dev).start(); await q.rest(100); same([...w.rank.values()].filter(r => !r.id).map(r => r.trophies), [210], '게스트의 줄');
});
test('랭킹: 판이 끝날 때 못 올렸으면 다음에 켤 때 올린다', async () => { const w = world(), dev = device(w); const p = await page(dev).start(); w.net = false; await p.play(s => { s.trophies = 5; s.stats.runsPlayed = 1; }); p.L.afterRun(); await p.rest(80); same(w.rank.size, 0, '끊김'); p.close(); w.net = true; await (await page(dev).start()).rest(80); same(w.rank.size, 1, '다음에'); });

/* ── 6. 화면(진짜 AppController) ────────────────────────────── */
const shown = (d, id) => d.ids.get(id).style.display !== 'none', text = (d, id) => d.ids.get(id).textContent;
test('화면: 게스트로 켜서 연결하고 로그아웃할 때까지', async () => {
  const w = world(), dev = device(w), d = screen(), p = page(dev, { dom: d }); dev.store.clear(); w.nick.ID1 = '노을'; same([text(d, 'idSlotNote'), shown(d, 'idSlotNote')], ['불러오는 중이에요', true], '켜는 중'); await p.start(); same(p.log, [], '오류');
  same([shown(d, 'idSlotNote'), shown(d, 'nickRow'), shown(d, 'idOutBtn'), shown(d, 'idFindBtn'), shown(d, 'asideRow'), text(d, 'cloudStatusPill')], [false, true, false, true, false, '이 기기에만 저장'], '게스트'); same(p.buttons.map(b => [b[1].look, !!b[1].fixed, b[1].label]), [['small', true, undefined], ['blue', false, undefined]], '버튼 두 곳: 로비는 로그인해도 크기가 그대로');
  await p.play(s => { Object.assign(s, HOME()); }); await p.t3.link('ID1'); await p.rest(60); same([shown(d, 'nickRow'), shown(d, 'idOutBtn'), text(d, 'cloudStatusPill'), text(d, 'idMeta')], [false, true, '내 ID에 저장', '내 ID로 하고 있어요'], '연결한 뒤'); must(d.ids.get('cloudStatusDot').cls.has('is-online'), '점');
  p.game.switchTab('Challenge'); p.game.switchChallengeSubTab('rank'); await p.rest(60); must(/is-me/.test(d.ids.get('leaderboardList').innerHTML) && /노을/.test(d.ids.get('leaderboardList').innerHTML), '랭킹에서 나 ' + d.ids.get('leaderboardList').innerHTML); must(!/rankIdBtn/.test(d.ids.get('myRankCard').innerHTML), '연결했는데 연결 버튼');
  p.game.openSettingsModal(); const out = d.ids.get('idOutBtn'); await out.click(); same([text(d, 'idOutBtn'), !!p.t3.me], ['정말요?', true], '한 번'); await out.click(); await p.rest(60); same([p.t3.me, p.game.save.coins, shown(d, 'nickRow')], [null, 500, true], '두 번'); same(p.log, [], '오류');
});
test('화면: 이름 저장, 예전 기록 찾기, 초기화', async () => {
  const w = world(), dev = device(w), d = screen(), p = await page(dev, { dom: d }).start(), get = id => d.ids.get(id); get('nickInput').value = '  <b>노을  '; get('nickSaveBtn').click(); same(p.game.save.playerName, 'b노을', '이름'); must(p.game.save.nameAt > 0, '정한 때'); await p.play(s => { s.coins = 900; }); await p.rest(80); same([...w.rank.values()].map(r => r.nick), ['b노을'], '랭킹 이름');
  get('idFindBtn').click(); same([p.popups, text(d, 'idFindBtn')], [1, '찾는 중이에요'], '찾는 중'); await p.rest(30); same([text(d, 'gameToast'), text(d, 'idFindBtn')], ['예전에 연동한 기록이 없어요', '예전 기록 찾기'], '없음'); dev.pick = 'G'; oldUser(w, 'G', AWAY()); get('idFindBtn').click(); same(p.popups, 2, '누른 순간'); await p.rest(60); same(text(d, 'gameToast'), '예전 기록을 합쳤어요', '찾음'); kept(p.game.save, AWAY(), '합친 기록');
  const before = p.t3.cell().gems; get('resetSaveBtn').click(); get('resetSaveBtn').click(); await p.rest(80); same([before, p.t3.cell().gems, p.game.save.unlockedDucks, [...w.rank.values()].map(r => r.trophies)], [700, 150, ['yellow'], [0]], '초기화'); same(p.log, [], '오류');
});
test('화면: 따로 있던 기록을 묻고 합친다', async () => {
  const w = world(), dev = device(w, { id: 'ID1' }), d = screen(), get = id => d.ids.get(id); seedId(w, 'ID1', AWAY()); dev.store.set(Q.SAVE_KEY, J(HOME())); const p = await page(dev, { dom: d }).start(); await p.rest(40); must(get('asideModal').cls.has('open'), '묻지 않음'); same([text(d, 'asideHere'), text(d, 'asideMine')], ['LV 7 · 오리 2마리 · 트로피 210', 'LV 6 · 오리 2마리 · 트로피 180'], '두 기록');
  get('asideLeaveBtn').click(); same([get('asideModal').cls.has('open'), shown(d, 'asideRow')], [false, true], '따로 두기'); get('asideOpenBtn').click(); await get('asideJoinBtn').click(); same([get('asideModal').cls.has('open'), shown(d, 'asideRow'), p.game.save.unlockedDucks.length], [false, false, 3], '합치기'); same(p.log, [], '오류');
});
test('화면: ID 파일을 못 받으면 알려 주고 게임은 그대로', async () => {
  const w = world(), dev = device(w, { noFile: true }), d = screen(), p = await page(dev, { dom: d }).start(); same([text(d, 'idSlotNote'), shown(d, 'idSlotNote'), shown(d, 'nickRow')], ['지금은 ID를 부를 수 없어요', true, true], '못 받음'); must(!p.buttons, '버튼'); dev.noFile = false; await p.fire('online'); await p.rest(); same([shown(d, 'idSlotNote'), p.buttons.length], [false, 2], '받은 뒤');
});

test('화면: 전투 중에 다른 기기의 기록이 와도 이긴 챕터에 적힌다', async () => {
  const w = world(), dev = device(w, { id: 'ID1' }), d = screen(); seedId(w, 'ID1', { ...HOME(), selectedChapter: 'park' }); (await page(dev).start()).close(); w.saves.set('ID1', { rev: 2, json: J({ ...HOME(), selectedChapter: 'volcano', coins: 9 }) }); const p = page(dev, { dom: d }), G = p.q.GameEngine, real = p.L.loadT3; let go; p.L.loadT3 = async () => { await new Promise(ok => { go = ok; }); return real(); };
  const job = p.start(); await wait(20); G.startRun(p.q.DUCKS[0], p.q.CHAPTERS.find(c => c.id === 'park'), p.game.save); go(); await job; await p.rest(60); same([G.active, p.game.save.selectedChapter], [true, 'volcano'], '전투 중에 바뀜'); const was = p.game.save.firstClearedChapters.includes('volcano'); p.game.showResultsModal({ victory: true, coins: 100, gems: 0, trophies: 9, kills: 500, bossesDown: 3, time: 200, mode: 'normal', difficultyId: 'normal', acctXp: 10 }); same([p.game.save.firstClearedChapters.includes('park'), p.game.save.firstClearedChapters.includes('volcano')], [true, was], '첫 승리');
});

/* ── 7. 파일에 있어야 할 것 ─────────────────────────────────── */
test('index.html: 필요한 주소만 더했고, 예전 저장소에 익명 로그인을 만들지 않는다', () => {
  const csp = HTML.match(/Content-Security-Policy" content="([^"]+)"/)[1]; same(csp, "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com https://eric1013-pro.github.io; script-src-attr 'none'; object-src 'none'; base-uri 'none'; form-action 'none'", 'CSP'); must(!HTML.includes('signInAnonymously'), '익명 로그인'); must(!/^import .* from 'https/m.test(HTML), '게임이 Firebase를 기다린다'); must(!HTML.includes('FirebaseBridge'), '옛 연결 코드'); must(!/Google 연동/.test(HTML.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), '옛 문구');
});

(async () => {
  let bad = 0; process.on('unhandledRejection', e => { console.log('놓친 오류', e); bad++; });
  for (const [name, fn] of tests) { let note = '', ok = true; try { note = (await fn()) || ''; } catch (e) { ok = false; bad++; note = e instanceof TypeError || e instanceof ReferenceError ? e.stack.split('\n').slice(0, 3).join(' ') : e.message; } console.log(`${ok ? '통과' : '실패'}  ${name}${note ? ' → ' + note : ''}`); }
  console.log(`\n${tests.length}개 중 ${tests.length - Math.min(bad, tests.length)}개 통과`); process.exit(bad ? 1 : 0);
})();
