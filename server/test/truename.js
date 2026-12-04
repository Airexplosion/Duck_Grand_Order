'use strict';
/* 真名看破：猜错可以再猜，猜中后锁定；猜中后对手视图里能看到属性等级和色卡分布；对手的 HP/AC/手牌数不外泄 */
const path = require('node:path');
const assert = require('node:assert');
const { loadEngines } = require('../engines.js');
const { Gm } = loadEngines(path.join(__dirname, '..', '..', 'index.html'));

const sv = (trueName, tactic) => ({ trueName, cls: 'Saber', attrs: { str: 3, end: 1, agi: 0, mag: 4, luk: 2 }, tactic, abilities: [] });
const g = Gm.newGame({ seed: 9, mapId: 'chains', groups: [
  { name: 'A组', servant: sv('阳夏木蜜柑', { r: 8, g: 8, b: 8 }), usurper: { name: 'u' } },
  { name: 'B组', servant: sv('鹿目圆', { r: 12, g: 6, b: 6 }), usurper: { name: 'u' } },
  { name: 'C组', servant: sv('Ene', { r: 6, g: 6, b: 12 }), usurper: { name: 'u' } },
] });
Gm.act(g, { gm: true }, { type: 'start' });
const A = { group: 'g0', role: 's' };

// 猜错：看不到信息，但可以再猜；猜中后锁定
Gm.act(g, A, { type: 'trueName', target: 'g2', name: '晓美焰' });
let v = Gm.viewFor(g, 'g0', 's');
assert.ok(!v.groups.find(o => o.id === 'g2').reveal, '猜错也能看到信息');
assert.strictEqual(JSON.stringify(v.groups.find(o => o.id === 'g0').tn.g2.wrong), JSON.stringify(['晓美焰']));
Gm.act(g, A, { type: 'trueName', target: 'g2', name: 'ene' });
v = Gm.viewFor(g, 'g0', 's');
assert.ok(v.groups.find(o => o.id === 'g2').reveal, '猜错后再猜中没有信息');
assert.throws(() => Gm.act(g, A, { type: 'trueName', target: 'g2', name: 'Ene' }), /已经看破/);
console.log('✓ 猜错可以再猜，猜中后锁定');

// 猜中：忽略空格和间隔号
Gm.act(g, A, { type: 'trueName', target: 'g1', name: ' 鹿目 圆 ' });
v = Gm.viewFor(g, 'g0', 's');
const r = v.groups.find(o => o.id === 'g1').reveal;
assert.ok(r, '猜中后没有信息');
assert.strictEqual(r.trueName, '鹿目圆');
assert.strictEqual(JSON.stringify(r.tactic), JSON.stringify({ r: 12, g: 6, b: 6 }));
assert.strictEqual(r.attrs.find(x => x.k === 'str').lv, 'B');
assert.strictEqual(r.attrs.find(x => x.k === 'mag').lv, 'A');
console.log('✓ 猜中后可以看到真名、属性等级、色卡分布');

// 别的组看不到我的看破结果
const vb = Gm.viewFor(g, 'g2', 's');
assert.ok(!vb.groups.find(o => o.id === 'g1').reveal);
assert.throws(() => Gm.act(g, A, { type: 'trueName', target: 'g0', name: 'x' }), /其他组/);
console.log('✓ 看破结果只有自己组看得到，不能猜自己');

// 遭遇/战斗里对手单位不带 HP、AC、手牌数
g.groups[1].loc = g.groups[0].loc;
g.battles.push({ id: 'bt', loc: g.groups[0].loc, groups: ['g0', 'g1'], started: true, over: false, round: 1, order: ['g0', 'g1'], cur: 0, actionsLeft: 2, pending: null, rolls: {}, post: {}, log: [] });
g.groups[0].battle = 'bt';
v = Gm.viewFor(g, 'g0', 's');
const fu = v.groups.find(o => o.id === 'g1').units;
assert.ok(fu && fu.s, '战斗中看不到对手单位');
for (const k of ['s', 'u']) { assert.strictEqual(fu[k].hp, undefined); assert.strictEqual(fu[k].hpMax, undefined); assert.strictEqual(fu[k].handCount, undefined); assert.strictEqual(fu[k].ac, undefined); }
console.log('✓ 对手的 HP、AC、手牌数不会发给其他组');
console.log('全部通过');
