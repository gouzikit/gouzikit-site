import test from 'node:test';
import assert from 'node:assert/strict';
import B from '../assets/bank-max.js';
import talk from '../assets/bank-talk.js';
import blend from '../assets/blend.js';
import { allowed } from '../lib/probe-pins.js';
import { createHash } from 'node:crypto';

// 全部答案都从题面文字重新解析、用另一种算法复算，不调用题库里的求解代码
const V = Array.from({ length: B.VARIANTS }, (_, v) => v), each = (id, fn) => V.forEach((v) => { const t = B.task(id, v); fn(t, t.answer, v); });
const perms = (l) => l.length < 2 ? [l] : l.flatMap((x, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map((p) => [x, ...p]));

test('max tasks: distinct, pinned for the relay and reject empty or wrong answers', () => {
  assert.equal(B.limits.length, 10); assert.equal(B.tasks.length, 69); assert.equal(B.paper('max').length, 10); assert.equal(B.SUITES.max[1], 10);
  assert.equal(B.task('needle', 2).prompt, talk.task('needle', 2).prompt); assert.equal(B.LEVELS[4], '极限'); assert.ok(blend.LEVEL[4] > blend.LEVEL[3]);
  for (const id of B.limits) {
    const seen = new Set();
    each(id, (t) => {
      seen.add(t.prompt); assert.equal(t.level, 4); assert.ok(t.prompt.length < 6000); assert.doesNotMatch(t.prompt + t.answer, /undefined|NaN|\[object/);
      assert.ok(allowed.includes(createHash('sha256').update(t.prompt).digest('hex')), id + ' 需要重新运行 scripts/pin-detector.mjs');
      if (!t.cases) { const good = t.sample || (t.answer.startsWith('{') ? t.answer : '答案：' + t.answer); assert.ok(t.grade(good).ok, id); }
      for (const bad of ['', '不知道', '{}', '答案：1']) assert.equal(t.cases ? t.grade(bad, null).ok : t.grade(bad).ok, false, id + bad);
    });
    assert.equal(seen.size, B.VARIANTS, id);
  }
});

test('five-seats: the printed clues allow exactly one seating', () => {
  each('five-seats', (t, answer) => {
    const list = (k) => t.prompt.match(new RegExp(`^${k}：(.*)$`, 'm'))[1].split('、'), all = { people: list('人'), drinks: list('饮料'), items: list('东西') };
    const clues = [...t.prompt.matchAll(/^\d+\. (.*)。$/gm)].map((m) => m[1]), ent = (s) => s.replace(/^喝(.*)的人$/, '$1').replace(/^带(.*)的人$/, '$1');
    const rules = clues.map((c) => {
      let m;
      if ((m = c.match(/^(.*)紧挨着坐在(.*)的左边$/))) return [ent(m[1]), ent(m[2]), (a, b) => a + 1 === b];
      if ((m = c.match(/^(.*)坐在(.*)左边的某个位置$/))) return [ent(m[1]), ent(m[2]), (a, b) => a < b];
      if ((m = c.match(/^(.*)和(.*)之间恰好隔着(一|两)个人$/))) { const d = m[3] === '一' ? 2 : 3; return [ent(m[1]), ent(m[2]), (a, b) => Math.abs(a - b) === d]; }
      if ((m = c.match(/^(.*)和(.*)相邻$/))) return [ent(m[1]), ent(m[2]), (a, b) => Math.abs(a - b) === 1];
      if ((m = c.match(/^(.*)就是(.*)$/))) return [ent(m[1]), ent(m[2]), (a, b) => a === b];
      throw Error(c);
    });
    // 逐个放人、饮料、东西，能判断的线索立刻判断
    const groups = [all.items, all.drinks, all.people].map(perms), hits = [];
    const fits = (at) => rules.every(([a, b, f]) => !(a in at) || !(b in at) || f(at[a], at[b])), put = (at, p) => Object.assign({ ...at }, Object.fromEntries(p.map((x, i) => [x, i])));
    for (const i of groups[0]) { const x = put({}, i); if (!fits(x)) continue; for (const d of groups[1]) { const y = put(x, d); if (!fits(y)) continue; for (const p of groups[2]) if (fits(put(y, p))) hits.push({ people: p, drinks: d, items: i }); } }
    assert.equal(hits.length, 1); assert.deepEqual(JSON.parse(answer), hits[0]);
  });
});

test('sum-square: unique by row permutations', () => {
  const rows = perms([1, 2, 3, 4, 5]);
  each('sum-square', (t, answer) => {
    const cages = [...t.prompt.matchAll(/^(\(.*\)) = (\d+)$/gm)].map((m) => ({ cells: [...m[1].matchAll(/\((\d),(\d)\)/g)].map((c) => [c[1] - 1, c[2] - 1]), sum: Number(m[2]) })), found = [];
    assert.equal(cages.reduce((n, c) => n + c.cells.length, 0), 25);
    const go = (g) => { if (g.length === 5) { found.push(g.map((r) => r.join(''))); return; } for (const r of rows) { if (g.some((q) => q.some((v, x) => v === r[x]))) continue; const n = [...g, r]; if (cages.every((c) => c.cells.some(([y]) => y >= n.length) || c.cells.reduce((s, [y, x]) => s + n[y][x], 0) === c.sum)) go(n); } };
    go([]); assert.equal(found.length, 1); assert.deepEqual(JSON.parse(answer).rows, found[0]);
  });
});

test('turn-paths and reroll-value: recomputed by enumeration and by simulation of the recursion', () => {
  each('turn-paths', (t, answer) => {
    const [, W, H] = t.prompt.match(/走到点 \((\d+),(\d+)\)/).map(Number), walls = new Set([...t.prompt.match(/这些点：(.*)。/)[1].matchAll(/\((\d+),(\d+)\)/g)].map((m) => m[1] + ',' + m[2])), run = t.prompt.match(/最多连续走 (\d)/)[1], bad = new RegExp(`R{${Number(run) + 1}}|U{${Number(run) + 1}}`);
    let n = 0; const walk = (x, y, s) => { if (x > W || y > H || walls.has(x + ',' + y) || bad.test(s)) return; if (x === W && y === H) { n++; return; } walk(x + 1, y, s + 'R'); walk(x, y + 1, s + 'U'); };
    walk(0, 0, ''); assert.equal(walls.size, 4); assert.equal(String(n), answer);
  });
  each('reroll-value', (t, answer) => {
    const faces = t.prompt.match(/写着 ([\d、]+)/)[1].split('、').map(Number), cost = Number(t.prompt.match(/付 (\d+) 元/)[1]), times = Number(t.prompt.match(/最多可以掷 (\d+) 次/)[1]);
    const value = (left) => faces.reduce((a, f) => a + (left === 1 ? f : Math.max(f, value(left - 1) - cost)), 0) / 6, [p, q] = answer.split('/').map(Number);
    assert.ok(Math.abs(value(times) - p / q) < 1e-9); for (let k = 2; k <= q && k < 50; k++) assert.ok(p % k || q % k, '最简分数');
  });
});

test('tiny-machine: a second interpreter agrees', () => {
  each('tiny-machine', (t, answer) => {
    const lines = [...t.prompt.matchAll(/^\d+: (.*)$/gm)].map((m) => m[1]), s = { A: 0, B: 0, C: 0, D: 0 }, st = []; let pc = 1, n = 0;
    while (true) {
      const [op, x, y] = lines[pc - 1].split(' '), val = y in s ? s[y] : Number(y); n++; assert.ok(n < 500); pc++;
      switch (op) { case 'SET': s[x] = val; break; case 'ADD': case 'INC': s[x] += val; break; case 'DEC': s[x] -= val; break; case 'MUL': s[x] *= val; break; case 'MOD': s[x] %= val; break; case 'SWAP': { const k = s[x]; s[x] = s[y]; s[y] = k; break; }
        case 'PUSH': st.push(s[x]); break; case 'POP': assert.ok(st.length, '栈不能空'); s[x] = st.pop(); break; case 'SKIPODD': if (s[x] & 1) pc++; break; case 'SKIPEVEN': if (!(s[x] & 1)) pc++; break; case 'JNZ': if (s[x] !== 0) pc = val; break; case 'HALT': break; default: throw Error(op); }
      if (op === 'HALT') break;
    }
    assert.ok(n >= 80, '步数 ' + n); assert.deepEqual(JSON.parse(answer), { A: s.A, B: s.B, D: s.D, steps: n });
  });
});

test('next-run: an independent solution passes, common mistakes fail', () => {
  // 先展开三段，再按天、小时、分钟逐级跳
  const solve = (sunday, open, slip) => (expr, now) => {
    const grow = (text, lo, hi) => text.split(',').flatMap((p) => { const [b, n] = p.split('/'), step = n ? +n : 1; let seq; if (b === '*') seq = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i); else if (b.includes('-')) { const [x, y] = b.split('-').map(Number); seq = []; for (let v = x; ; v = v === hi ? lo : v + 1) { seq.push(v); if (v === y) break; } } else { seq = [+b]; if (n && open) for (let v = +b + 1; v <= hi; v++) seq.push(v); } return seq.filter((_, i) => i % step === 0); });
    const [m, h, d] = expr.split(' '), M = grow(m, 0, 59).sort((a, b) => a - b), H = grow(h, 0, 23).sort((a, b) => a - b), D = grow(d, 1, 7).map((x) => sunday ? (x + 5) % 7 : x - 1);
    for (let day = Math.floor(now / 1440); ; day++) if (D.includes(day % 7)) for (const x of H) for (const y of M) { const t = day * 1440 + x * 60 + y; if (slip ? t >= now : t > now) return t; }
  };
  each('next-run', (t) => {
    const sunday = t.prompt.includes('1 表示周日'), open = t.prompt.includes('表示从 a 到该段最大值'), run = (f) => t.cases.map((c) => f(...c.args));
    assert.ok(t.grade('', run(solve(sunday, open))).ok);
    assert.equal(t.grade('', run(solve(!sunday, open))).ok, false); assert.equal(t.grade('', run(solve(sunday, !open))).ok, false); assert.equal(t.grade('', run(solve(sunday, open, true))).ok, false);
    const ex = t.prompt.match(/例如 nextRun\("(.*)", (\d+)\) 返回 (\d+)/); assert.equal(solve(sunday, open)(ex[1], +ex[2]), +ex[3]);
  });
});

test('two-workers: hour-by-hour search confirms the minimum', () => {
  each('two-workers', (t, answer) => {
    const jobs = [...t.prompt.matchAll(/^工作 (.)：(\d+) 小时(?:，要等 (.*) 完成后才能开始)?$/gm)].map((m) => ({ len: +m[2], need: (m[3] || '').split('、').filter(Boolean).map((c) => 'ABCDEFGH'.indexOf(c)) })); assert.equal(jobs.length, 8);
    // 状态：已完成集合 + 正在做的工作及剩余小时；广度优先按小时推进，允许故意空等
    let now = new Map([['0|', [0, []]]]), hours = 0;
    for (;; hours++) {
      const next = new Map(); let end = false;
      for (const [done, busy] of now.values()) {
        if (done === 255) { end = true; break; }
        const on = busy.map((b) => b[0]), can = jobs.map((_, i) => i).filter((i) => !(done >> i & 1) && !on.includes(i) && jobs[i].need.every((k) => done >> k & 1)), picks = [[]];
        if (busy.length < 2) for (const a of can) { picks.push([a]); if (!busy.length) for (const b of can) if (b > a) picks.push([a, b]); }
        for (const p of picks) { let d = done; const keep = []; for (const [i, left] of [...busy, ...p.map((i) => [i, jobs[i].len])]) if (left === 1) d |= 1 << i; else keep.push([i, left - 1]); keep.sort((a, b) => a[0] - b[0]); next.set(d + '|' + keep.join(';'), [d, keep]); }
      }
      if (end) break; now = next;
    }
    assert.equal(String(hours), answer);
  });
});

test('nested-commit: recursive replay from the text matches', () => {
  each('nested-commit', (t, answer) => {
    const start = Object.fromEntries([...t.prompt.match(/初始余额：(.*)。/)[1].matchAll(/(\S+) (\d+)/g)].map((m) => [m[1].replace('，', ''), +m[2]])), cmds = [...t.prompt.split('规则：')[0].matchAll(/^\d+\. (.*)$/gm)].map((m) => m[1]); let i = 0;
    // 每层返回结束后的余额；失败或撤销就返回进入时的余额
    const layer = (entry) => { let bal = entry, dead = false; while (i < cmds.length) { const c = cmds[i++]; if (c === '提交') return dead ? entry : bal; if (c === '撤销') return entry; if (c === '开始') { const r = layer(bal); if (!dead) bal = r; continue; } if (dead) continue; const [, a, b, n] = c.match(/^(\S+) 转给 (\S+) (\d+)$/); if (bal[a] < +n) dead = true; else bal = { ...bal, [a]: bal[a] - n, [b]: bal[b] + +n }; } return bal; };
    assert.deepEqual(JSON.parse(answer), layer(start));
  });
});

test('pinned-words: each rule is enforced separately', () => {
  each('pinned-words', (t) => {
    const good = t.sample.split('\n'), fail = (lines) => assert.equal(t.grade(lines.join('\n')).ok, false);
    fail(good.slice(1)); fail([...good.slice(0, 5), good[5] + '山']); fail(good.map((l, i) => i ? l : '的' + l.slice(1))); fail([good[1], good[0], ...good.slice(2)]); fail(good.map((l, i) => i ? l : good[1][0] + l.slice(1))); fail(good.map((l, i) => i ? l : l.slice(0, -1) + '，'));
    for (const [, line, at, ch] of t.prompt.matchAll(/第 (\d) 行第 (\d+) 个字是「(.)」/g)) assert.equal(good[line - 1][at - 1], ch);
  });
});

test('three-verdicts: exhaustive search over dates confirms every verdict', () => {
  const ev = ['交稿', '校对', '排版', '封面定稿', '送印', '装订', '上架'], at = (s) => ev.indexOf(s);
  each('three-verdicts', (t, answer) => {
    const [known, rest] = t.prompt.split('只根据以上信息'), edges = [];
    // 每条边 [i, j, c] 表示 tj - ti <= c
    for (const [, f] of known.matchAll(/^\d+\. (.*)。$/gm)) { let m;
      if ((m = f.match(/^(\S+?)比(\S+?)晚 (\d+) 天$/)) && !m[1].endsWith('至少')) edges.push([at(m[2]), at(m[1]), +m[3]], [at(m[1]), at(m[2]), -m[3]]);
      else if ((m = f.match(/^(\S+?)至少比(\S+?)晚 (\d+) 天$/))) edges.push([at(m[1]), at(m[2]), -m[3]]);
      else if ((m = f.match(/^(\S+?)在(\S+?)之后，相差不超过 (\d+) 天$/))) edges.push([at(m[2]), at(m[1]), +m[3]], [at(m[1]), at(m[2]), -1]);
      else if ((m = f.match(/^(\S+?)早于(\S+?)$/))) edges.push([at(m[2]), at(m[1]), -1]); else throw Error(f); }
    assert.ok(edges.every((e) => e[0] >= 0 && e[1] >= 0));
    // 加入假设后是否还有解：有负环就无解
    const possible = (more) => { const d = Array(7).fill(0), all = [...edges, ...more]; for (let k = 0; k < 8; k++) { let moved = false; for (const [i, j, c] of all) if (d[i] + c < d[j]) { d[j] = d[i] + c; moved = true; } if (!moved) return true; } return false; };
    assert.ok(possible([])); const got = JSON.parse(answer), claims = [...rest.matchAll(/^(\d)\) (.*)$/gm)]; assert.equal(claims.length, 8);
    for (const [, n, c] of claims) { let m, yes, no; if ((m = c.match(/^(\S+?)比(\S+?)晚$/))) { const a = at(m[1]), b = at(m[2]); yes = possible([[a, b, -1]]); no = possible([[b, a, 0]]); } else { m = c.match(/^(\S+?)和(\S+?)相差不超过 (\d+) 天$/); const a = at(m[1]), b = at(m[2]), x = +m[3]; yes = possible([[a, b, x], [b, a, x]]); no = possible([[a, b, -x - 1]]) || possible([[b, a, -x - 1]]); }
      assert.equal(got[n], yes && no ? '无法确定' : yes ? '成立' : '不成立', c); }
    assert.equal(new Set(Object.values(got)).size, 3);
  });
});
