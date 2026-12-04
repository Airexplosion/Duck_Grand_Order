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
// ---------- 篡者范型 ----------
{
  const base = (g, i) => g.groups[i].units.u;
  const g0 = mk(['N', 'X']); const ref = base(g0, 0);
  const g = mk(['武', '法', '现', '异', '魔', '地', '非', '圣', '人', '伽'], {
    武: { arch: '武术家' }, 法: { arch: '法师', style: 'rainbow' }, 现: { arch: '现代人' }, 异: { arch: '异化者' }, 魔: { arch: '魔眼使', style: 'none' },
    地: { arch: '地脉守护者' }, 非: { arch: '非法参战者' }, 圣: { arch: '圣堂代行者' }, 人: { arch: '人理救世者' }, 伽: { arch: '伽蓝人偶师' },
  });
  const [W, F, X, Y, M, D, I, S, R, Gl] = g.groups;
  assert.ok(g.log.some(l => l.vis === 'all' && /本局篡者范型：.*武术家×1/.test(l.text)), '开局公开范型数量');
  assert.strictEqual(W.units.u.dmg, ref.dmg + 1, '武术家伤害+1'); assert.strictEqual(W.units.u.styleMax, 2);
  assert.strictEqual(F.units.u.mpMax, ref.mpMax + 1, '法师MP+1');
  assert.strictEqual(X.units.u.handLimit, ref.handLimit + 1, '现代人手牌+1'); assert.strictEqual(X.adjMax, 2); assert.strictEqual(X.freeMove, 1);
  assert.strictEqual(Y.apMax, 5, '异化者行动点+1'); assert.strictEqual(Y.ap, 5);
  assert.strictEqual(M.scoutRange, 2); assert.strictEqual(M.units.u.ownActions, 2);
  assert.ok(Gm.scoutTargets(g, M.loc, 2).main.length > Gm.scoutTargets(g, M.loc).main.length, '魔眼使侦查范围更大');
  assert.strictEqual(D.replacements, 3, '地脉守护者替换+1'); assert.ok(D.units.u.extraMp >= 1, '准备阶段+1额外MP');
  assert.strictEqual(I.units.u.keys, 0, '非法参战者没有秘钥');
  assert.strictEqual(R.adjMax, 0); assert.ok(R.adjMoved, '人理救世者不能相邻移动');
  const burden = [...R.units.u.deck, ...R.units.u.hand].filter(id => g.cards[id].kind === 'burden');
  assert.strictEqual(burden.length, 1, '一张人理的重压');
  assert.strictEqual(Gl.shMax, 4); assert.strictEqual(Gl.units.u.handLimit, ref.handLimit + 2);
  const threads = [...Gl.units.u.deck, ...Gl.units.u.hand, ...Gl.units.u.discard].filter(id => g.cards[id].thread);
  assert.strictEqual(threads.length, 2, '起始地点两张牌变为伽蓝的丝线');
  // 现代人：两次相邻移动 + 无视路径
  const who = i => ({ group: g.groups[i].id, role: 'u' });
  const others = g.groups.filter((_, i) => i !== 2);
  const passAll = () => others.forEach(o => { if (o.ap > 0 && !o.engaged && !o.submitted && g.phase === 'action') Gm.act(g, { group: o.id, role: 'u' }, { type: 'submit', action: { kind: 'pass' } }); });
  // 把大家分散开免得遭遇
  g.groups.forEach((o, i) => Gm.act(g, GM, { type: 'group', group: o.id, field: 'loc', value: Gm.mapOf(g).nodes[i % Gm.mapOf(g).nodes.length].id }));
  const a1 = Gm.adjMoves(g, X.loc)[0];
  if (a1) {
    Gm.act(g, who(2), { type: 'submit', action: { kind: 'move', mode: 'adj', to: a1.to } }); passAll();
    assert.ok(!X.adjMoved, '现代人第一次相邻移动后还能再走');
  }
  // 人理的重压：不能用来响应/消耗，离开手牌流失5HP
  const us = R.units.u; const bid = burden[0];
  if (!us.hand.includes(bid)) { us.deck = us.deck.filter(x => x !== bid); us.hand.push(bid); }
  const hp0 = us.hp;
  Gm.act(g, { group: R.id, role: 'u' }, { type: 'discard', unit: 'u', card: bid });
  assert.strictEqual(us.hp, hp0 - 5, '重压离开手牌流失5HP');
  // 圣堂代行者：反制一次攻击
  Gm.act(g, GM, { type: 'group', group: W.id, field: 'loc', value: S.loc });
  Gm.act(g, { group: W.id, role: 'u' }, { type: 'attack', unit: 'u', source: 'style', targets: [S.units.s.ref] });
  Gm.act(g, { group: S.id, role: 'u' }, { type: 'respond', counter: true });
  assert.strictEqual(S.units.u.keys, 1); assert.strictEqual(S.counterKey, 0, '反制只有一次');
  // 武术家：风格每回合两次
  assert.ok(!W.units.u.styleUsed, '武术家用了一次风格后还能再用');
  console.log('✓ 篡者范型：数值、移动次数、侦查范围、独立动作、据点上限、秘钥、人理的重压、伽蓝的丝线、圣堂反制');
}
// ---------- 第三档：范围攻击同组只响应一次、逃离后追击、拆除已知据点、据点移动先结算 ----------
{
  // 范围攻击：幻身响应成功，篡者跟着成功
  const g = mk(['P', 'Q', 'R']);
  const [p, q] = g.groups;
  Gm.act(g, GM, { type: 'group', group: q.id, field: 'loc', value: p.loc });
  const atkCard = p.units.s.hand.find(id => g.cards[id].kind === 'base');
  Gm.act(g, { group: p.id, role: 's' }, { type: 'attack', unit: 's', card: atkCard, loc: p.loc, mpCost: 0 });
  const st = g.strikes[0];
  assert.ok(st.pending.aoe && st.pending.queue.length === 2, '指定地点的攻击是范围攻击，打到幻身和篡者');
  const rc = q.units.s.hand.find(id => g.cards[id].kind === 'base');
  const hpU = q.units.u.hp;
  Gm.act(g, { group: q.id, role: 's' }, { type: 'respond', unit: 's', cards: [rc], override: true });
  assert.ok(!g.strikes.length, '一次响应结算完整个范围攻击');
  assert.strictEqual(q.units.u.hp, hpU, '篡者随幻身一起响应成功');
  // 单独分开指定不算：逐个响应
  const atk2 = p.units.s.hand.find(id => g.cards[id].kind === 'base');
  Gm.act(g, { group: p.id, role: 's' }, { type: 'attack', unit: 's', card: atk2, targets: [q.units.s.ref, q.units.u.ref], mpCost: 0 });
  Gm.act(g, { group: q.id, role: 's' }, { type: 'respond', take: true });
  assert.ok(g.strikes.length && g.strikes[0].pending.queue[g.strikes[0].pending.idx] === q.units.u.ref, '分开指定：篡者还要自己响应');
  Gm.act(g, { group: q.id, role: 'u' }, { type: 'respond', take: true });
  console.log('✓ 范围攻击：同组幻身和篡者只响应一次（分开指定的不算）');
}
{
  // 逃离后追击：宣战方移动一次，对新地点的组宣战，对方不能逃
  const g = mk(['P', 'Q', 'R']);
  const [p, q, r] = g.groups;
  const nodes = Gm.mapOf(g).nodes.map(n => n.id);
  const L = nodes.find(l => Gm.adjMoves(g, l).length); const dest = Gm.adjMoves(g, L)[0].to;
  const far = nodes.find(l => l !== L && l !== dest);
  [p, q].forEach(x => Gm.act(g, GM, { type: 'group', group: x.id, field: 'loc', value: L }));
  Gm.act(g, GM, { type: 'group', group: r.id, field: 'loc', value: dest });
  // Q 手里只留一张 far 的地点牌，用来逃
  const fc = q.units.u.deck.concat(q.units.u.hand).find(id => g.cards[id].kind === 'loc' && g.cards[id].loc === far);
  q.units.u.deck = q.units.u.deck.filter(x => x !== fc); q.units.u.hand = q.units.u.hand.filter(id => g.cards[id].kind !== 'loc').concat(fc);
  // 结算一个行动点 → 遭遇
  [p, q, r].forEach((x, i) => Gm.act(g, P(g, i), { type: 'submit', action: { kind: 'pass' } }));
  assert.strictEqual(g.phase, 'encounter');
  Gm.act(g, P(g, 0), { type: 'declare', targets: [q.id] }); Gm.act(g, P(g, 1), { type: 'declare', targets: [] });
  assert.strictEqual(g.phase, 'answer');
  Gm.act(g, P(g, 1), { type: 'answer', choice: 'flee', to: far });
  assert.strictEqual(g.phase, 'answer', '等宣战方决定是否追击');
  const vp = Gm.viewFor(g, p.id, 'u');
  assert.ok(vp.pursuit && vp.pursueWays.some(w => w.to === dest), '可以追击');
  Gm.act(g, P(g, 0), { type: 'pursue', to: dest });
  assert.strictEqual(p.loc, dest); assert.ok(p.adjMoved, '追击用掉了相邻移动');
  Gm.act(g, P(g, 0), { type: 'pursue', targets: [r.id] });
  assert.ok(p.engaged && r.engaged, '追击宣战直接进入战斗（对方不能逃）');
  assert.notStrictEqual(g.phase, 'answer');
  console.log('✓ 逃离后追击：宣战方移动一次、对新地点宣战、对方不能逃离');
}
{
  // 拆除已知据点 + 据点移动先于能力
  const g = mk(['P', 'Q']);
  const [p, q] = g.groups;
  const nodes = Gm.mapOf(g).nodes.map(n => n.id);
  q.strongholds = [nodes[3]]; p.strongholds = [nodes[5]];
  Gm.act(g, GM, { type: 'group', group: p.id, field: 'loc', value: nodes[3] });
  Gm.act(g, GM, { type: 'group', group: q.id, field: 'loc', value: nodes[7] });
  assert.throws(() => Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'destroy', targets: [q.id] } }), /侦查到过/);
  Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'scout', target: nodes[3] } }); Gm.act(g, P(g, 1), { type: 'submit', action: { kind: 'pass' } });
  assert.ok(p.known[q.id + '@' + nodes[3]], '侦查到了据点');
  Gm.act(g, P(g, 0), { type: 'submit', action: { kind: 'destroy', targets: [q.id] } }); Gm.act(g, P(g, 1), { type: 'submit', action: { kind: 'pass' } });
  assert.deepStrictEqual(q.strongholds, [], '拆掉了已知据点');
  console.log('✓ 拆除已知据点：要先侦查到；拆除后从已知信息里移除');
}
{
  // 见面信息：人造物范型组合见过面后一直展示；人理的重压在手里时对见到的组明牌
  const g = mk(['A', 'B', 'C'], { A: { arch: '人造物', artPick: [6, 8] }, B: { arch: '人理救世者' } });
  const [a, b, c] = g.groups;
  const nodes = Gm.mapOf(g).nodes.map(n => n.id);
  const pub = (me, o) => Gm.viewFor(g, me.id, 'u').groups.find(x => x.id === o.id);
  [a, b].forEach(x => Gm.act(g, GM, { type: 'group', group: x.id, field: 'loc', value: nodes[0] }));
  Gm.act(g, GM, { type: 'group', group: c.id, field: 'loc', value: nodes[1] });
  assert.ok(!pub(c, a).art, '没见过面看不到人造物范型');
  const bu = b.units.u; const bid = [...bu.deck, ...bu.hand].find(id => g.cards[id].kind === 'burden');
  bu.deck = bu.deck.filter(x => x !== bid); if (!bu.hand.includes(bid)) bu.hand.push(bid);
  assert.ok(!pub(c, b).revealed, '不在同一地点看不到揭示牌');
  assert.ok(pub(a, b).revealed.some(x => x.name === '人理的重压'), '同一地点看得到揭示的人理的重压');
  [0, 1, 2].forEach(i => Gm.act(g, P(g, i), { type: 'submit', action: { kind: 'pass' } }));
  assert.strictEqual(g.phase, 'encounter');
  assert.ok(pub(b, a).art && pub(b, a).art.length === 2, '遭遇时看到人造物范型');
  Gm.act(g, GM, { type: 'group', group: b.id, field: 'loc', value: nodes[2] });
  assert.ok(pub(b, a).art, '见过面之后一直看得到');
  assert.ok(!pub(c, a).art, '没见过的组还是看不到');
  console.log('✓ 见面信息：人造物范型组合持续展示、人理的重压明牌');
}
console.log('全部通过');
