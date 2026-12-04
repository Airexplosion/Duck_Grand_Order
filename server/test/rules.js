'use strict';
/* 规则书1.6 / 篡者车卡1.4：击杀奖励、阿克夏之钥（降落、秘钥补给、输入魔力、携带）、秘钥①②、战术风格（万色、代付） */
const path = require('node:path');
const assert = require('node:assert');
const { loadEngines } = require('../engines.js');
const { Gm } = loadEngines(path.join(__dirname, '..', '..', 'index.html'));

const GM = { gm: true };
const sv = abilities => ({ trueName: 'x', cls: 'Saber', attrs: { str: 2, end: 2, agi: 2, mag: 2, luk: 2 }, tactic: { r: 8, g: 8, b: 8 }, abilities: abilities || [] });
const mk = (names, us) => {
  const g = Gm.newGame({ seed: 11, mapId: 'chains', groups: names.map((n, i) => ({ name: n, start: '', servant: sv(), usurper: Object.assign({ name: 'u' + n }, (us || {})[n] || {}) })) });
  Gm.act(g, GM, { type: 'start' });
  while (g.phase === 'prep') Gm.act(g, GM, { type: 'advance' });
  return g;
};
const P = (g, i) => ({ group: g.groups[i].id, role: 'u' });
// 把对局推进到下一回合的行动阶段（所有人放弃行动）
function nextRound(g) {
  const r = g.round;
  for (let i = 0; i < 40 && !(g.round > r && g.phase === 'action'); i++) Gm.act(g, GM, { type: 'advance' });
  assert.ok(g.round > r && g.phase === 'action', '进入下一回合行动阶段');
}

// ---------- 击杀奖励 ----------
{
  const g = mk(['P', 'Q', 'R']);
  const [p, q] = g.groups;
  q.units.s.lastHitBy = p.id;
  Gm.act(g, GM, { type: 'kill', unit: q.units.s.ref });
  assert.strictEqual(p.reward.length, 1, '击杀者获得一份待领取的奖励');
  assert.strictEqual(p.kills, 1);
  const s = p.units.s;
  s.mp = 0; s.hp = 5; s.discard.push(...s.hand.splice(0, 3));
  assert.throws(() => Gm.act(g, P(g, 0), { type: 'killReward', unit: 's', bonus: 'cd', cds: [] }), /CD/);
  assert.throws(() => Gm.act(g, P(g, 0), { type: 'killReward', unit: 's', bonus: 'attrs', attrs: { str: 2 } }), /非法参战者/);
  Gm.act(g, P(g, 0), { type: 'killReward', unit: 's', bonus: 'heal' });
  assert.strictEqual(s.mp, s.mpMax, '回满MP');
  assert.strictEqual(s.hand.length, s.handLimit, '抽到手牌上限');
  assert.strictEqual(s.hp, s.hpMax, '③回满HP');
  assert.strictEqual(p.reward.length, 0, '领完了');
  assert.ok(!Gm.viewFor(g, g.groups[2].id, 's').log.some(l => /击杀奖励（/.test(l.text)), '奖励内容不外泄');
  // ④ 非法参战者：幻身2点属性提升
  const g2 = mk(['P', 'Q', 'R'], { P: { arch: '非法参战者' } });
  const [p2, q2] = g2.groups; q2.units.s.lastHitBy = p2.id; Gm.act(g2, GM, { type: 'kill', unit: q2.units.s.ref });
  const s2 = p2.units.s; const hp0 = s2.hpMax, dmg0 = s2.dmg;
  Gm.act(g2, P(g2, 0), { type: 'killReward', unit: 's', bonus: 'attrs', attrs: { str: 1, end: 1 } });
  assert.ok(s2.dmg > dmg0 && s2.hpMax > hp0, '④筋力、耐久各+1');
  assert.strictEqual(s2.attrs.str, 3);
  console.log('✓ 击杀奖励：回满MP、补满手牌、①~④选一项，非法参战者才能选④');
}

// ---------- 阿克夏之钥 ----------
{
  const g = mk(['P', 'Q', 'R', 'S', 'T']);
  const [p, q, r, s, t] = g.groups;
  [r, s, t].forEach(x => Gm.act(g, GM, { type: 'kill', unit: x.units.s.ref }));
  assert.strictEqual(g.akasha.loc, null, '本回合不降落');
  p.dealt = 12; q.units.u.keys = 1;
  nextRound(g);
  assert.ok(g.akasha.loc && g.akasha.landed, '三位幻身退场后的下个回合开始时降落');
  assert.strictEqual(p.units.u.keys, 3, '对其他组造成12点伤害：+1秘钥');
  assert.strictEqual(q.units.u.keys, 1, '不满足条件：不加');
  const v = Gm.viewFor(g, q.id, 's');
  assert.strictEqual(v.akasha.loc, g.akasha.loc, '地点公开');
  assert.strictEqual(v.akasha.need, 8, '剩2位幻身：需要8个行动点');
  // 两组分开，P 到阿克夏之钥那里
  Gm.act(g, GM, { type: 'group', group: p.id, field: 'loc', value: g.akasha.loc });
  const other = Gm.mapOf(g).nodes.map(n => n.id).find(l => l !== g.akasha.loc && Gm.adjMoves(g, l).every(m => m.to !== g.akasha.loc));
  Gm.act(g, GM, { type: 'group', group: q.id, field: 'loc', value: other });
  assert.throws(() => Gm.act(g, P(g, 1), { type: 'submit', action: { kind: 'akasha', op: 'channel' } }), /才能输入魔力/);
  // 输入1点后中断 → 清零
  Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'akasha', op: 'channel' } });
  Gm.act(g, P(g, 1), { type: 'submit', action: { kind: 'pass' } });
  assert.strictEqual(g.akasha.progress[p.id], 1);
  Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'pass' } });
  Gm.act(g, P(g, 1), { type: 'submit', action: { kind: 'pass' } });
  assert.ok(!g.akasha.progress[p.id], '不连续：进度清零');
  // 携带 → 不能输魔；放置后可以
  Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'akasha', op: 'carry' } });
  Gm.act(g, P(g, 1), { type: 'submit', action: { kind: 'pass' } });
  assert.strictEqual(g.akasha.carrier, p.id, '携带');
  assert.throws(() => Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'akasha', op: 'channel' } }), /携带中/);
  Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'akasha', op: 'place' } });
  Gm.act(g, P(g, 1), { type: 'submit', action: { kind: 'pass' } });
  assert.strictEqual(g.akasha.carrier, null, '放置');
  // 连续8个行动点 → 获胜
  for (let i = 0; i < 30 && g.phase !== 'over'; i++) {
    if (g.phase !== 'action') { Gm.act(g, GM, { type: 'advance' }); continue; }
    Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'akasha', op: 'channel' } });
    if (g.phase === 'action' && !q.submitted && q.ap > 0) Gm.act(g, P(g, 1), { type: 'submit', action: { kind: 'pass' } });
  }
  assert.strictEqual(g.phase, 'over', '输魔完成，游戏结束');
  assert.strictEqual(g.winner, p.id, 'P 获胜');
  console.log('✓ 阿克夏之钥：自动降落、秘钥补给、输入魔力（连续/中断/携带/放置）、完成即获胜');
}

// ---------- 秘钥①②与战术风格 ----------
{
  const g = mk(['P', 'Q', 'R'], { P: { style: 'rainbow' } });
  const [p, q] = g.groups;
  const us = p.units.u; us.mp = 0;
  Gm.act(g, P(g, 0), { type: 'useKey', use: 'mp', unit: 'u' });
  assert.strictEqual(us.mp, us.mpMax, '①回复所有MP'); assert.strictEqual(us.keys, 1);
  const before = p.units.s.hand.slice(0, 2);
  Gm.act(g, P(g, 0), { type: 'useKey', use: 'redraw', unit: 's', cards: before });
  assert.ok(before.every(id => !p.units.s.hand.includes(id)) && p.units.s.hand.length === p.units.s.handLimit, '①弃抽：弃掉选的牌、补满手牌');
  assert.strictEqual(us.keys, 0);
  assert.throws(() => Gm.act(g, P(g, 0), { type: 'useKey', use: 'mp' }), /没有秘钥/);
  us.keys = 1;
  const dest = Gm.viewFor(g, p.id, 'u').keyDests[0];
  Gm.act(g, P(g, 0), { type: 'useKey', use: 'move', to: dest });
  assert.strictEqual(p.loc, dest, '②整组立即移动一次');
  // 万色风格：宣言颜色攻击
  Gm.act(g, GM, { type: 'group', group: q.id, field: 'loc', value: p.loc });
  assert.throws(() => Gm.act(g, P(g, 0), { type: 'attack', unit: 'u', source: 'style', targets: [q.units.s.ref] }), /宣言/);
  Gm.act(g, P(g, 0), { type: 'attack', unit: 'u', source: 'style', declared: 'g', targets: [q.units.s.ref] });
  assert.strictEqual(g.strikes[0].pending.color, 'g', '视为宣言颜色的击');
  assert.ok(us.styleUsed);
  Gm.act(g, P(g, 1), { type: 'respond', take: true });
  // 代付：下回合替幻身付色卡
  us.styleUsed = false;
  const g2 = mk(['P', 'Q'], { P: { style: 'r' } });
  const p2 = g2.groups[0];
  p2.units.s.abilities.push({ id: 'tst', name: '测试', body: '', cd: 0, cdLeft: 0 });
  Gm.act(g2, P(g2, 0), { type: 'useAbility', unit: 's', abilityId: 'tst', free: true, stylePay: { n: 2 } });
  assert.ok(p2.units.u.styleUsed, '代付后本回合风格已用');
  assert.ok(g2.log.some(l => /战术风格代付红红色卡2张/.test(l.text)));
  assert.throws(() => Gm.act(g2, P(g2, 0), { type: 'useAbility', unit: 's', abilityId: 'tst', free: true, stylePay: { n: 1 } }), /用过战术风格/);
  console.log('✓ 秘钥①回满MP/弃抽、②立即移动；战术风格万色宣言攻击、替幻身代付色卡');
}
console.log('全部通过');
