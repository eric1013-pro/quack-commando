#!/usr/bin/env node
/* firestore.rules 논리 시험: node tools/rules-check.js
 * 규칙 파일을 자바스크립트로 옮겨 그대로 실행한다. 공식 에뮬레이터(Java 필요)를 대신하는 1차 점검이며,
 * 배포 전에는 Firebase 콘솔의 규칙 플레이그라운드나 에뮬레이터로 한 번 더 확인할 것.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\/[^\n]*/g, '');
const js = t => t.replace(/([\w.]+(?:\[[^\]]*\])?) is (\w+)/g, "T($1,'$2')").replace(/('[\w]+'|\bval) in (\[[\s\S]*?\]|[\w.]+)/g, 'IN($1,$2)');
const fns = [...src.matchAll(/function (\w+)\(([^)]*)\) \{([\s\S]*?)\n    \}/g)].map(m => `function ${m[1]}(${m[2]}) {${js(m[3])}\n}`).join('\n');
const allow = {};
for (const m of src.matchAll(/match \/(\w+)\/\{userId\} \{([\s\S]*?)\n    \}/g)) for (const r of m[2].matchAll(/allow (\w+): if ([\s\S]*?);/g)) allow[m[1] + '.' + r[1]] = js(r[2]);
const box = { console };
vm.createContext(box);
vm.runInContext(`
const T = (v, t) => t === 'int' ? Number.isInteger(v) : t === 'string' ? typeof v === 'string' : t === 'bool' ? typeof v === 'boolean' : t === 'timestamp' ? !!v && v.ts === true : false;
const IN = (k, o) => Array.isArray(o) ? o.includes(k) : !!o && Object.prototype.hasOwnProperty.call(o, k);
Object.defineProperties(String.prototype, { size: { value() { return Array.from(String(this)).length; } }, matches: { value(re) { return new RegExp('^(?:' + re.replace('(?s)', '') + ')$', 's').test(String(this)); } } });
const listOf = a => Object.assign(a, { hasOnly: f => a.every(k => f.includes(k)), hasAll: f => f.every(k => a.includes(k)), hasAny: f => f.some(k => a.includes(k)) });
const mapOf = o => o && Object.defineProperties(Object.assign({}, o), { keys: { value: () => listOf(Object.keys(o)) }, diff: { value: b => ({ affectedKeys: () => listOf([...new Set([...Object.keys(o), ...Object.keys(b)])].filter(k => o[k] !== b[k])) }) } });
var request, resource;
${fns}
globalThis.run = (expr, c) => { request = { auth: c.auth || null, time: c.time, query: c.query || {}, resource: { data: mapOf(c.data) } }; resource = { data: mapOf(c.old) }; const userId = c.id; try { return !!eval(expr); } catch (e) { return false; } };
`, box);

const now = { ts: true }, ana = { uid: 'ana', token: { firebase: { sign_in_provider: 'anonymous' } } }, goo = { uid: 'goo', token: { firebase: { sign_in_provider: 'google.com' } } };
const save = o => ({ schemaVersion: 2, updatedAt: 1700000000000, serverUpdatedAt: now, nickname: '하얀 오리', selectedDuck: 'white', trophies: 100, accountLv: 5, saveJson: '{"a":1}', ...o });
const rank = o => ({ uid: 'ana', nickname: '특공대 #ABCD', selectedDuck: 'purple', accountLv: 5, trophies: 100, bestEndlessSec: 300, bossRushClears: 1, totalKills: 9000, isGoogle: false, updatedAt: now, ...o });
const drop = (o, k) => { const c = { ...o }; delete c[k]; return c; };
let bad = 0, n = 0;
const t = (name, want, rule, c) => { const got = box.run(allow[rule], { time: now, id: 'ana', auth: ana, ...c }); n++; if (got !== want) bad++; console.log(`${got === want ? '통과' : '실패'}  ${want ? '허용' : '거부'} · ${name}`); };

t('내 세이브 만들기', true, 'saves.create', { data: save() }); t('내 세이브 고치기', true, 'saves.update', { data: save({ trophies: 120 }), old: save() }); t('내 세이브 읽기', true, 'saves.get', {});
t('남의 세이브 읽기', false, 'saves.get', { id: 'other' }); t('남의 세이브 쓰기', false, 'saves.create', { id: 'other', data: save() }); t('로그인 없이 쓰기', false, 'saves.create', { auth: null, data: save() }); t('세이브 목록 훑기', false, 'saves.list', { query: { limit: 1 } });
t('남의 세이브 지우기', false, 'saves.delete', { id: 'other' });
for (const [name, o] of [['음수 트로피', { trophies: -1 }], ['백만 넘는 트로피', { trophies: 1000001 }], ['글자로 된 트로피', { trophies: '100' }], ['소수 레벨', { accountLv: 1.5 }], ['1000레벨', { accountLv: 1000 }], ['없는 오리', { selectedDuck: 'dragon' }], ['21자 이름', { nickname: '가'.repeat(21) }], ['빈칸뿐인 이름', { nickname: '   ' }], ['태그가 든 이름', { nickname: '<img src=x>' }], ['줄바꿈이 든 이름', { nickname: 'a\nb' }], ['32KB 넘는 기록', { saveJson: 'x'.repeat(32769) }], ['모르는 항목', { admin: true }], ['지어낸 서버 시각', { serverUpdatedAt: { ts: true } }], ['옛 형식 번호', { schemaVersion: 1 }]]) t('세이브 · ' + name, false, 'saves.create', { data: save(o) });
t('세이브 · 항목 빠짐', false, 'saves.create', { data: drop(save(), 'nickname') });
t('내 랭킹 올리기', true, 'leaderboard.create', { data: rank() }); t('내 랭킹 고치기', true, 'leaderboard.update', { data: rank({ trophies: 140 }), old: rank() }); t('Google 인증 표시', true, 'leaderboard.create', { id: 'goo', auth: goo, data: rank({ uid: 'goo', isGoogle: true }) });
t('랭킹 20줄 읽기(로그인 없이)', true, 'leaderboard.list', { auth: null, query: { limit: 20 } }); t('랭킹 51줄 읽기', false, 'leaderboard.list', { query: { limit: 51 } }); t('개수 제한 없이 읽기', false, 'leaderboard.list', { query: {} });
t('남의 랭킹 쓰기', false, 'leaderboard.create', { id: 'goo', data: rank({ uid: 'goo' }) }); t('다른 사람 uid로 쓰기', false, 'leaderboard.create', { data: rank({ uid: 'goo' }) }); t('uid 바꾸기', false, 'leaderboard.update', { data: rank({ uid: 'x' }), old: rank() }); t('가짜 Google 표시', false, 'leaderboard.create', { data: rank({ isGoogle: true }) });
t('하루 넘는 생존 기록', false, 'leaderboard.create', { data: rank({ bestEndlessSec: 86401 }) }); t('이메일 끼워 넣기', false, 'leaderboard.create', { data: rank({ email: 'a@b.c' }) }); t('남의 랭킹 지우기', false, 'leaderboard.delete', { id: 'goo' });
console.log(`\n${n}개 중 ${n - bad}개 통과`);
process.exit(bad ? 1 : 0);
