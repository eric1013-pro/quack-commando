#!/usr/bin/env node
/* 《꽥꽥 특공대》 세이브 안전 시험: node tools/save-check.js [--old 예전index.html]
 * index.html의 SaveManager를 그대로 불러와 정상·구버전·깨진·악성 기록을 넣어 본다. 하나라도 틀리면 종료 코드 1.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');

const NEED = ['SAVE_KEY', 'safeEncodeB64', 'DUCKS', 'WEAPONS', 'CHAPTERS', 'TALENT_LEFT', 'TALENT_RIGHT', 'MOB_CODEX_INFO', 'EQUIPMENT_SLOTS', 'TROPHY_ROAD', 'DAILY_QUESTS', 'ACHIEVEMENTS', 'STAMP_MISSIONS', 'BATTLE_PASS_TIERS'];
function boot(file, extra = NEED) {
  const html = fs.readFileSync(file, 'utf8');
  const code = [...html.matchAll(/<script(?![^>]*(?:module|src=))[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
  const store = new Map(), noop = () => {};
  const box = {
    console, setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop, requestAnimationFrame: noop, performance: { now: () => 0 }, navigator: {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { addEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, getContext: () => null, classList: { add: noop, remove: noop, toggle: noop } }) }
  };
  box.window = box; box.addEventListener = noop;
  vm.createContext(box);
  vm.runInContext(code + '\n;globalThis.__q = { SaveManager' + extra.map(k => ', ' + k).join('') + ' };', box);
  return Object.assign({ store }, box.__q);
}

const args = process.argv.slice(2), oldFile = args[0] === '--old' ? args[1] : null;
const G = boot(path.join(__dirname, '..', 'index.html')), SM = G.SaveManager;
if (oldFile) {
  // 예전 버전이 만든 새 계정 기록이 지금 버전의 엄격한 검사를 통과하는지만 본다
  const old = boot(oldFile, []).SaveManager.createDefault();
  Object.assign(old, { coins: 7777, trophies: 123, unlockedDucks: ['yellow', 'white', 'purple'], selectedDuck: 'purple', duckShards: { white: 4 }, talents: { t_atk1: true } });
  const { data, bad } = SM.inspect(JSON.parse(JSON.stringify(old)));
  const same = data.coins === 7777 && data.trophies === 123 && data.selectedDuck === 'purple' && data.duckShards.white === 4 && data.talents.t_atk1 === true;
  console.log(same && !bad.length ? '통과' : '실패 ' + bad.join(','));
  process.exit(same && !bad.length ? 0 : 1);
}

const results = [];
const test = (name, fn) => { let ok = false, note = ''; try { const r = fn(); ok = r === true; note = ok ? '' : String(r); } catch (e) { note = '오류: ' + e.message; } results.push([ok, name, note]); };
const mine = () => { const s = SM.createDefault(); Object.assign(s, { coins: 4321, trophies: 210, playerName: '내 기록', unlockedDucks: ['yellow', 'white'], squadWingmen: ['white', null] }); s.stats.runsPlayed = 9; return s; };
const code = o => 'QS1_' + G.safeEncodeB64(typeof o === 'string' ? o : JSON.stringify(o));
const TAG = '<img src=x onerror=alert(1)>';
/** 나쁜 코드: 거부되고 지금 기록이 한 글자도 바뀌지 않아야 한다 */
const refuse = (name, c) => test('거부 · ' + name, () => { G.store.clear(); SM.save(mine()); const before = G.store.get(G.SAVE_KEY); const r = SM.importCode(c); return r !== null ? '받아들였음' : G.store.get(G.SAVE_KEY) !== before ? '지금 기록이 바뀜' : !SM.importError ? '이유가 없음' : true; });

refuse('빈 칸', ''); refuse('다른 글자', 'hello'); refuse('앞부분만 맞는 코드', 'QS1_'); refuse('잘린 코드', code(mine()).slice(0, 300));
refuse('가운데가 바뀐 코드', code(mine()).replace(/^(.{200})..../, '$1!!!!')); refuse('6만 자가 넘는 코드', 'QS1_' + 'A'.repeat(70000));
refuse('배열', code([])); refuse('숫자', code('5')); refuse('null', code('null')); refuse('오리 목록이 없음', code({ coins: 5 }));
for (const k of ['coins', 'gems', 'dna', 'trophies', 'accountLv', 'energy', 'bpXp', 'bestEndlessSec']) refuse(k + '에 태그', code({ ...mine(), [k]: TAG }));
refuse('조각에 태그', code({ ...mine(), duckShards: { yellow: TAG } })); refuse('장비 레벨에 태그', code({ ...mine(), equipLevels: { weapon: TAG } }));
refuse('통계에 태그', code({ ...mine(), stats: { totalKills: TAG } })); refuse('목록에 태그', code({ ...mine(), claimedDeals: [TAG] }));
refuse('음수 옥수수', code({ ...mine(), coins: -1 })); refuse('너무 큰 옥수수', code({ ...mine(), coins: 1e12 })); refuse('무한대', code(JSON.stringify(mine()).replace('"coins":4321', '"coins":1e999')));
refuse('100레벨 장비', code({ ...mine(), equipLevels: { weapon: 100 } })); refuse('별 99개', code({ ...mine(), duckStars: { yellow: 99 } })); refuse('없는 오리 선택', code({ ...mine(), selectedDuck: 'dragon' }));
refuse('없는 챕터 선택', code({ ...mine(), selectedChapter: '../x' })); refuse('21자 닉네임', code({ ...mine(), playerName: '가'.repeat(21) }));

test('정상 코드 왕복', () => { G.store.clear(); const s = mine(); SM.save(s); const r = SM.importCode(SM.exportCode(s)); return !!r && r.coins === 4321 && r.playerName === '내 기록' && r.squadWingmen[0] === 'white' || SM.importError; });
test('불러오기 직전 기록을 따로 보관', () => { G.store.clear(); SM.save(mine()); const other = { ...mine(), coins: 1 }; SM.importCode(code(other)); return JSON.parse(G.store.get(G.SAVE_KEY + '_keep')).coins === 4321; });
test('닉네임의 태그는 글자로만 남는다', () => { const r = SM.importCode(code({ ...mine(), playerName: '<b>x</b>' })); return !!r && r.playerName === '<b>x</b>'; });
test('__proto__로 숨긴 값은 무시', () => { const r = SM.importCode(code(JSON.stringify(mine()).replace('{', '{"__proto__":{"coins":9,"hacked":1},'))); return !!r && r.hacked === undefined && ({}).hacked === undefined && r.coins === 4321; });
test('모르는 항목은 버린다', () => { const r = SM.importCode(code({ ...mine(), junk: 'x'.repeat(500) })); return !!r && r.junk === undefined; });
test('갖지 않은 오리를 고른 기록은 노랑 오리로', () => SM.inspect({ ...mine(), selectedDuck: 'purple' }).data.selectedDuck === 'yellow');

test('깨진 기기 기록: 새로 시작하되 원본을 남긴다', () => { G.store.clear(); G.store.set(G.SAVE_KEY, '{"coins":12'); const s = SM.load(); return s.coins === 500 && G.store.get(G.SAVE_KEY + '_broken') === '{"coins":12'; });
test('일부만 틀린 기기 기록: 틀린 항목만 고친다', () => { G.store.clear(); G.store.set(G.SAVE_KEY, JSON.stringify({ ...mine(), gems: TAG, trophies: 5e9 })); const s = SM.load(); return s.coins === 4321 && s.gems === 150 && s.trophies === 1000000; });
test('항목이 몇 개뿐인 아주 오래된 기록', () => { G.store.clear(); G.store.set(G.SAVE_KEY, JSON.stringify({ coins: 900, gems: 20, unlockedDucks: ['yellow', 'blue'], selectedDuck: 'blue', duckStars: { blue: 3 }, equipLevels: { weapon: 7 } })); const s = SM.load(); return s.coins === 900 && s.selectedDuck === 'blue' && s.duckStars.blue === 3 && s.equipLevels.weapon === 7 && s.equipLevels.boots === 1; });

test('음악 크기가 없던 기록: 쓰던 소리 크기에 맞춘다', () => { const o = mine(); delete o.musicVolume; o.soundVolume = 0.5; o.soundMuted = false; const r = SM.inspect(o).data; return r.musicVolume === 0.4 && r.bgmEnabled === true; });
test('음악 크기가 없던 기록: 소리를 껐던 사람에게 음악이 갑자기 나오지 않는다', () => { const o = mine(); delete o.musicVolume; o.soundMuted = true; o.bgmEnabled = true; return SM.inspect(o).data.bgmEnabled === false; });
test('음악 크기를 정한 기록은 그대로', () => { const r = SM.inspect({ ...mine(), musicVolume: 0, soundMuted: true, bgmEnabled: true }).data; return r.musicVolume === 0 && r.bgmEnabled === true; });
test('클라우드: 숫자 자리에 태그가 오면 기기 값을 쓴다', () => { const r = SM.mergeCloudSave(mine(), { ...mine(), trophies: 900, coins: TAG, stats: { totalKills: 50, runsPlayed: 99 } }); return r.trophies === 900 && r.coins === 4321 && r.stats.runsPlayed === 99 || JSON.stringify([r.trophies, r.coins]); });
test('클라우드: 객체가 아니면 기기 기록 그대로', () => { const m = mine(); return SM.mergeCloudSave(m, 'x') === m && SM.mergeCloudSave(m, null) === m && SM.mergeCloudSave(m, []) === m && SM.mergeCloudSave(m, { coins: 1 }) === m; });
test('클라우드: 더 많이 진행한 쪽을 고르고 오리는 합친다', () => { const r = SM.mergeCloudSave(mine(), { ...mine(), trophies: 5, coins: 1, unlockedDucks: ['yellow', 'red'] }); return r.coins === 4321 && ['yellow', 'white', 'red'].every(d => r.unlockedDucks.includes(d)); });
test('다 모은 기록도 32KB 아래', () => {
  const s = mine(), all = a => a.map(x => x.id);
  Object.assign(s, { coins: 999999999, gems: 99999999, trophies: 1000000, playerName: '가'.repeat(20), unlockedDucks: all(G.DUCKS), codexWeapons: Object.keys(G.WEAPONS), codexMobs: G.MOB_CODEX_INFO.map(m => m.kind), firstClearedChapters: all(G.CHAPTERS), claimedTrophies: all(G.TROPHY_ROAD), claimedQuests: all(G.DAILY_QUESTS), claimedAchievements: all(G.ACHIEVEMENTS), claimedStamps: all(G.STAMP_MISSIONS), claimedDeals: Array.from({ length: 60 }, (_, i) => 'deal_long_name_example_' + i), claimedChapterChests: G.CHAPTERS.flatMap(c => [60, 120, 180].map(t => c.id + '_' + t)), bpClaimedFree: G.BATTLE_PASS_TIERS.map(t => t.lv), bpClaimedPrem: G.BATTLE_PASS_TIERS.map(t => t.lv) });
  G.DUCKS.forEach(d => { s.duckStars[d.id] = 5; s.duckShards[d.id] = 999999; }); [...G.TALENT_LEFT, ...G.TALENT_RIGHT].forEach(t => { s.talents[t.id] = true; }); G.EQUIPMENT_SLOTS.forEach(e => { s.equipLevels[e.id] = 20; });
  const { data, bad } = SM.inspect(JSON.parse(JSON.stringify(s))), n = JSON.stringify(data).length;
  test.size = n; return !bad.length && n < 32768 || `${n}자 ${bad}`;
});

const failed = results.filter(r => !r[0]);
results.forEach(([ok, name, note]) => console.log(`${ok ? '통과' : '실패'}  ${name}${note ? ' → ' + note : ''}`));
console.log(`\n${results.length}개 중 ${results.length - failed.length}개 통과 · 가장 큰 세이브 ${test.size}자 / 32768자`);
process.exit(failed.length ? 1 : 0);
