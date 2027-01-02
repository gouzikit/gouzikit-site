/** 极限题：给最强的一批模型拉开差距。每题都要很多步且一步错全错，答案由程序穷举或逐步执行得出。接口与 GouziBankTalk 相同，并包含其全部题目。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./bank-talk.js'));
  else root.GouziBankMax = factory(root.GouziBankTalk);
})(globalThis, (B) => {
  'use strict';
  const { rng, ask, object, report, code } = B.kit, VARIANTS = B.VARIANTS, LEVEL = 4;
  const T = [], add = (cat, id, title, tests, make) => T.push({ cat, level: LEVEL, id, title, tests, make });
  const PEOPLE = ['林夏', '周渡', '沈砚', '许鸥', '唐禾', '顾舟', '陆遥', '秦岭'], range = (n) => Array.from({ length: n }, (_, i) => i);
  const perms = (n) => { const out = []; (function go(a, rest) { if (!rest.length) out.push(a); rest.forEach((x, i) => go([...a, x], rest.filter((_, k) => k !== i))); })([], range(n)); return out; };
  const P5 = perms(5);

  /* ---------- 逻辑 ---------- */
  // 每条线索是两个对象的位置关系；对象写成 [属性, 值]，位置为 0–4
  const LINK = { left: (a, b) => b - a === 1, near: (a, b) => Math.abs(a - b) === 1, gap2: (a, b) => Math.abs(a - b) === 2, gap3: (a, b) => Math.abs(a - b) === 3, before: (a, b) => a < b, same: (a, b) => a === b };
  /** 统计满足全部线索的排法，数到 2 就停。 */
  function seatings(clues) {
    const by = [0, 1, 2].map((k) => clues.filter((c) => Math.max(c.a[0], c.b[0]) === k)), ok = (list, pos) => list.every((c) => LINK[c.k](pos[c.a[0]][c.a[1]], pos[c.b[0]][c.b[1]])), found = [];
    for (const p of P5) { if (!ok(by[0], [p])) continue; for (const q of P5) { if (!ok(by[1], [p, q])) continue; for (const s of P5) if (ok(by[2], [p, q, s])) { found.push([p, q, s]); if (found.length > 1) return found; } } }
    return found;
  }
  add('logic', 'five-seats', '五个人的座位', '十来条位置线索，唯一解由程序穷举确认', (r) => {
    const names = r.some(PEOPLE, 5), drinks = r.some(['绿茶', '咖啡', '豆浆', '汽水', '酸梅汤', '热可可'], 5), items = r.some(['雨伞', '相机', '口琴', '棋盘', '风筝', '望远镜'], 5), pos = [0, 1, 2].map(() => r.pick(P5));
    const say = ([k, v]) => k === 0 ? names[v] : k === 1 ? `喝${drinks[v]}的人` : `带${items[v]}的人`;
    const TEXT = { left: (a, b) => `${a}紧挨着坐在${b}的左边`, near: (a, b) => `${a}和${b}相邻`, gap2: (a, b) => `${a}和${b}之间恰好隔着一个人`, gap3: (a, b) => `${a}和${b}之间恰好隔着两个人`, before: (a, b) => `${a}坐在${b}左边的某个位置`, same: (a, b) => `${a}就是${b}` };
    const all = [0, 1, 2].flatMap((k) => range(5).map((v) => [k, v])), pool = [];
    for (const a of all) for (const b of all) for (const k of Object.keys(LINK)) {
      if (a[0] === b[0] && a[1] === b[1] || (k === 'same' && a[0] >= b[0]) || (['near', 'gap2', 'gap3'].includes(k) && (a[0] * 5 + a[1] >= b[0] * 5 + b[1]))) continue;
      if (LINK[k](pos[a[0]][a[1]], pos[b[0]][b[1]])) pool.push({ k, a, b });
    }
    let clues = [], same = 0;
    for (const c of r.shuffle(pool)) { if (c.k === 'same' && ++same > 2) continue; clues.push(c); if (clues.length >= 7 && seatings(clues).length === 1) break; }
    for (const c of [...clues]) { const less = clues.filter((x) => x !== c); if (seatings(less).length === 1) clues = less; }
    const row = (k, list) => range(5).map((at) => list[pos[k].indexOf(at)]);
    return object(`五个人从左到右坐成一排，每人喝一种饮料、带一件东西，互不相同。\n人：${[...names].sort().join('、')}\n饮料：${[...drinks].sort().join('、')}\n东西：${[...items].sort().join('、')}\n\n${clues.map((c, i) => `${i + 1}. ${TEXT[c.k](say(c.a), say(c.b))}。`).join('\n')}\n\n排出五个座位。三个字段 people、drinks、items 都是从左到右的五项数组。`, { people: row(0, names), drinks: row(1, drinks), items: row(2, items) });
  });

  /** 五阶数阵的解，数到 2 就停。cages: [{cells:[格号], sum}] */
  function squares(cages) {
    const of = []; cages.forEach((c) => c.cells.forEach((x) => { of[x] = c; }));
    const g = Array(25).fill(0), row = Array(5).fill(0), col = Array(5).fill(0), found = [];
    (function go(i) {
      if (found.length > 1) return; if (i === 25) { found.push([...g]); return; }
      const y = Math.floor(i / 5), x = i % 5, c = of[i];
      for (let v = 1; v <= 5; v++) {
        if ((row[y] | col[x]) >> v & 1) continue;
        let sum = v, left = 0; for (const k of c.cells) { if (k !== i) { if (k < i) sum += g[k]; else left++; } }
        if (left ? sum + left > c.sum || sum + left * 5 < c.sum : sum !== c.sum) continue;
        g[i] = v; row[y] |= 1 << v; col[x] |= 1 << v; go(i + 1); row[y] ^= 1 << v; col[x] ^= 1 << v; g[i] = 0;
      }
    })(0);
    return found;
  }
  add('logic', 'sum-square', '只给和的数阵', '二十五格全靠推导，没有一个现成数字', (r) => {
    for (;;) {
      const a = r.shuffle(range(5)), b = r.shuffle(range(5)), m = r.shuffle([1, 2, 3, 4, 5]), g = range(25).map((i) => m[(a[Math.floor(i / 5)] + b[i % 5]) % 5]), used = new Set(), cages = [];
      for (const i of r.shuffle(range(25))) {
        if (used.has(i)) continue; const cells = [i]; used.add(i);
        for (let n = r.int(1, 2); n > 0; n--) { const next = r.shuffle(cells.flatMap((k) => [k % 5 ? k - 1 : -1, k % 5 < 4 ? k + 1 : -1, k - 5, k + 5]).filter((k) => k >= 0 && k < 25 && !used.has(k)))[0]; if (next === undefined) break; cells.push(next); used.add(next); }
        cages.push({ cells: cells.sort((x, y) => x - y), sum: cells.reduce((s, k) => s + g[k], 0) });
      }
      if (cages.some((c) => c.cells.length === 1) || squares(cages).length !== 1) continue;
      const cell = (k) => `(${Math.floor(k / 5) + 1},${k % 5 + 1})`;
      return object(`5 行 5 列的方格，每行、每列都恰好填入 1 到 5 各一次。(行,列) 表示一格，行从上往下数，列从左往右数。已知下面这些格子的和：\n${cages.sort((x, y) => x.cells[0] - y.cells[0]).map((c) => `${c.cells.map(cell).join(' + ')} = ${c.sum}`).join('\n')}\n\n填出整个方格。字段 rows 是五个字符串组成的数组，从上到下每行一个，例如 "12345"。`, { rows: range(5).map((y) => g.slice(y * 5, y * 5 + 5).join('')) });
    }
  });

  /* ---------- 数学 ---------- */
  add('math', 'turn-paths', '不能直走太久的路线', '带障碍和连续步数限制的计数，答案由逐条枚举得到', (r) => {
    const W = r.int(6, 7), H = r.int(5, 6), run = r.int(2, 3);
    for (;;) {
      const spots = []; for (let x = 0; x <= W; x++) for (let y = 0; y <= H; y++) if (x + y > 1 && x + y < W + H - 1) spots.push([x, y]);
      const walls = r.some(spots, 4), hit = new Set(walls.map(([x, y]) => x + ',' + y)), memo = new Map();
      const go = (x, y, d, n) => {
        if (x > W || y > H || hit.has(x + ',' + y)) return 0; if (x === W && y === H) return 1;
        const k = [x, y, d, n].join(); if (memo.has(k)) return memo.get(k);
        const v = (d === 'R' && n === run ? 0 : go(x + 1, y, 'R', d === 'R' ? n + 1 : 1)) + (d === 'U' && n === run ? 0 : go(x, y + 1, 'U', d === 'U' ? n + 1 : 1)); memo.set(k, v); return v;
      };
      const n = go(0, 0, '', 0); if (n < 40 || n > 400) continue;
      return ask(`从点 (0,0) 走到点 (${W},${H})，每步只能向右走 1 格（x 加 1）或向上走 1 格（y 加 1）。\n\n1. 不能经过这些点：${walls.map(([x, y]) => `(${x},${y})`).join('、')}。\n2. 同一个方向最多连续走 ${run} 步。\n\n一共有多少条不同的路线？`, n);
    }
  });
  add('math', 'reroll-value', '要不要再掷一次', '逆推最优策略，结果必须是精确分数', (r) => {
    for (;;) {
      const faces = r.some(range(30).map((i) => i + 1), 6).sort((a, b) => a - b), cost = r.int(1, 3), times = 4, gcd = (a, b) => b ? gcd(b, a % b) : a;
      // 价值写成 num/den，den 是 6 的幂
      let num = faces.reduce((a, b) => a + b, 0), den = 6; const cuts = [];
      for (let k = 2; k <= times; k++) { const go = num - cost * den; cuts.push(faces.filter((f) => f * den < go).length); num = faces.reduce((a, f) => a + Math.max(f * den, go), 0); den *= 6; }
      const g = gcd(num, den); if (new Set(cuts).size < 2 || den / g < 100) continue;
      return ask(`一颗均匀的六面骰子，六个面写着 ${faces.join('、')}。你最多可以掷 ${times} 次。每次掷完，可以停下并拿走等于当前点数的元数，也可以付 ${cost} 元再掷一次，之前的点数作废。第 ${times} 次掷完必须停下。\n\n用最优策略，平均净收入是多少元？写成最简分数，例如 17/4。`, `${num / g}/${den / g}`);
    }
  });

  /* ---------- 代码 ---------- */
  add('code', 'tiny-machine', '逐步执行小机器', '近百步循环、跳转和栈操作，差一步结果就不同', (r) => {
    const m = r.pick([17, 19, 23, 29, 31]), n = r.int(9, 12), back = r.int(4, 6), odd = r.int(0, 1), k = r.int(3, 7), m2 = r.pick([37, 41, 43, 47]);
    const prog = [['SET', 'A', r.int(3, 15)], ['SET', 'B', r.int(3, 15)], ['SET', 'C', n], ['ADD', 'A', 'B'], ['MOD', 'A', m], ['PUSH', 'A'], [odd ? 'SKIPODD' : 'SKIPEVEN', 'A'], ['SWAP', 'A', 'B'], ['INC', 'B', r.int(1, 4)], ['DEC', 'C', 1], ['JNZ', 'C', 4], ['SET', 'C', back], ['POP', 'D'], ['MUL', 'A', k], ['ADD', 'A', 'D'], ['MOD', 'A', m2], [odd ? 'SKIPEVEN' : 'SKIPODD', 'D'], ['SWAP', 'A', 'B'], ['DEC', 'C', 1], ['JNZ', 'C', 13], ['HALT']];
    const reg = { A: 0, B: 0, C: 0, D: 0 }, stack = []; let at = 0, steps = 0;
    for (;;) {
      const [op, a, b] = prog[at++], v = typeof b === 'string' ? reg[b] : b; steps++;
      if (op === 'HALT') break;
      if (op === 'SET') reg[a] = v; else if (op === 'ADD' || op === 'INC') reg[a] += v; else if (op === 'DEC') reg[a] -= v; else if (op === 'MUL') reg[a] *= v; else if (op === 'MOD') reg[a] %= v;
      else if (op === 'PUSH') stack.push(reg[a]); else if (op === 'POP') reg[a] = stack.pop(); else if (op === 'SWAP') [reg[a], reg[b]] = [reg[b], reg[a]];
      else if (op === 'JNZ') { if (reg[a]) at = b - 1; } else if ((Math.abs(reg[a]) % 2 === 1) === (op === 'SKIPODD')) at++;
    }
    return object(`一台小机器有 A、B、C、D 四个寄存器和一个栈，从第 1 行开始执行：\n${prog.map((p, i) => `${i + 1}: ${p.join(' ')}`).join('\n')}\n\nSET x v：x 设为 v。ADD、MUL、MOD x v：x 加、乘、取余，v 可以是寄存器或数字。INC、DEC x v：x 加、减 v。SWAP x y：交换。PUSH x：把 x 压入栈。POP x：弹出栈顶存入 x。SKIPODD x：x 是奇数时跳过下一行；SKIPEVEN x：x 是偶数时跳过下一行。JNZ x n：x 不为 0 时跳到第 n 行。HALT：停机。\n\n停机时 A、B、D 各是多少？一共执行了多少条指令？被跳过的行不算，HALT 算一条。字段为 A、B、D、steps，值是数字。`, { A: reg.A, B: reg.B, D: reg.D, steps });
  });
  add('code', 'next-run', '下一次什么时候运行', '写函数：列表、步长、绕回区间和严格晚于', (r) => {
    const first = r.pick(['周一', '周日']), open = r.int(0, 1), DAY = 1440, WEEK = 7 * DAY;
    const field = (text, lo, hi) => { const set = new Set(); for (const part of text.split(',')) { const [body, step] = part.split('/'), n = Number(step || 1); let a = lo, b = hi; if (body !== '*') { const t = body.split('-').map(Number); a = t[0]; b = t.length > 1 ? t[1] : step && open ? hi : a; } const len = (b - a + hi - lo + 1) % (hi - lo + 1); for (let k = 0; k <= len; k += n) set.add(lo + (a - lo + k) % (hi - lo + 1)); } return set; };
    const ref = (expr, now) => { const [m, h, d] = expr.split(' '), M = field(m, 0, 59), H = field(h, 0, 23), D = field(d, 1, 7); for (let t = now + 1; ; t++) { const day = Math.floor(t / DAY) % 7; if (D.has(first === '周一' ? day + 1 : (day + 1) % 7 + 1) && H.has(Math.floor(t / 60) % 24) && M.has(t % 60)) return t; } };
    const wild = () => `${r.pick([`${r.int(0, 59)}`, `*/${r.int(7, 25)}`, `${r.int(40, 58)}-${r.int(1, 12)}/${r.int(2, 9)}`, `${r.int(0, 20)},${r.int(30, 59)}`])} ${r.pick([`${r.int(0, 23)}`, `${r.int(20, 23)}-${r.int(1, 5)}`, `*/${r.int(5, 9)}`, `${r.int(1, 9)}/${r.int(4, 7)}`])} ${r.pick([`${r.int(1, 7)}`, `${r.int(5, 7)}-${r.int(1, 2)}`, '*/3', '*'])}`;
    const show = wild(), at = r.int(0, WEEK - 1), some = () => [wild(), r.int(0, WEEK - 1)], h = r.int(2, 20), w = r.int(1, 7), exact = ref(`15 ${h} ${w}`, 0);
    return code(`写函数 nextRun(expr, now)，返回定时任务下一次运行的时刻。时刻都用「从本周一 00:00 起的分钟数」表示，now 在 0 到 10079 之间，结果必须严格大于 now，到了下周就继续往上加（可以大于 10079）。\n\nexpr 由空格分成三段：分钟（0–59）、小时（0–23）、星期（1–7，1 表示${first}）。三段同时满足才运行。每段是一项或多项，用逗号隔开，满足任意一项即可：\n- * 表示全部取值；a 表示单个值；a-b 表示从 a 到 b，两端都包含。a 大于 b 时绕回，例如小时 22-1 表示 22、23、0、1。\n- 后面可以加 /n，表示从这一项的第一个值开始，沿着它的顺序每隔 n 个取一个。*/n 从该段最小值开始。\n- 单个值加步长时，a/n ${open ? '表示从 a 到该段最大值，每隔 n 个取一个' : '的步长不起作用，等于只写 a'}。\n\n例如 nextRun("${show}", ${at}) 返回 ${ref(show, at)}。`, 'nextRun', ref,
      [[`15 ${h} ${w}`, exact], [`15 ${h} ${w}`, exact - 1], ['50-10/7 * *', 59], ['0 22-3/2 *', 100], ['*/25 */7 *', WEEK - 1], ['0 0 1', DAY * 2], ['0 0 6-2/2', DAY * 6], ['5 3/6 *', 185], ['0,59 23 7', WEEK - 61], some(), some(), some(), some()]);
  });

  /* ---------- 规划与状态 ---------- */
  /** 两人分工的最短总工时：按全部先后次序逐个放到最早的可行时刻，取最小值。 */
  function makespan(tasks) {
    let best = Infinity; const n = tasks.length, start = Array(n).fill(-1), end = Array(n).fill(0);
    (function go(left, span) {
      if (span >= best) return; if (!left) { best = span; return; }
      for (let i = 0; i < n; i++) {
        if (start[i] >= 0 || tasks[i].need.some((k) => start[k] < 0)) continue;
        const from = Math.max(0, ...tasks[i].need.map((k) => end[k])), len = tasks[i].len;
        const fits = (t) => { const on = range(n).filter((k) => start[k] >= 0 && start[k] < t + len && end[k] > t); return on.length < 2 || [t, ...on.map((k) => start[k]).filter((s) => s > t)].every((s) => on.filter((k) => start[k] <= s && end[k] > s).length < 2); };
        const t = [from, ...range(n).filter((k) => start[k] >= 0 && end[k] > from).map((k) => end[k])].sort((a, b) => a - b).find(fits);
        start[i] = t; end[i] = t + len; go(left - 1, Math.max(span, end[i])); start[i] = -1; end[i] = 0;
      }
    })(n, 0);
    return best;
  }
  // 有人空下来就派活，rank 大的先做
  function greedy(tasks, rank) {
    const end = Array(tasks.length).fill(Infinity), todo = new Set(range(tasks.length)), free = [0, 0];
    while (todo.size) { const w = free[0] <= free[1] ? 0 : 1, t = free[w], can = [...todo].filter((i) => tasks[i].need.every((k) => end[k] <= t)).sort((a, b) => rank(b) - rank(a) || a - b); if (!can.length) { free[w] = Math.min(...end.filter((e) => e > t)); continue; } todo.delete(can[0]); free[w] = end[can[0]] = t + tasks[can[0]].len; }
    return Math.max(...end);
  }
  add('agent', 'two-workers', '两个人最快多久做完', '有先后依赖的排程，常见贪心排法得不到最优', (r) => {
    for (;;) {
      const n = 8, tasks = range(n).map((i) => ({ len: r.int(2, 12), need: i ? r.some(range(i), Math.min(i, r.pick([0, 1, 1, 2]))).sort((a, b) => a - b) : [] }));
      const tail = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) tail[i] = tasks[i].len + Math.max(0, ...range(n).filter((k) => tasks[k].need.includes(i)).map((k) => tail[k]));
      const floor = Math.max(...tail, Math.ceil(tasks.reduce((a, t) => a + t.len, 0) / 2)), easy = Math.min(greedy(tasks, (i) => tasks[i].len), greedy(tasks, (i) => tail[i]));
      if (easy <= floor + 1) continue; const best = makespan(tasks); if (best >= easy || best <= floor) continue;
      return ask(`${r.some(PEOPLE, 2).join('和')}要一起完成 ${n} 项工作。每项由一个人从头做到尾，中途不能停，也不能两人合做。一个人同一时间只做一项，两人会做的工作完全相同。\n\n${tasks.map((t, i) => `工作 ${'ABCDEFGH'[i]}：${t.len} 小时${t.need.length ? `，要等 ${t.need.map((k) => 'ABCDEFGH'[k]).join('、')} 完成后才能开始` : ''}`).join('\n')}\n\n从开工到全部完成，最少要多少小时？`, best);
    }
  });
  add('agent', 'nested-commit', '套了好几层的事务', '失败、撤销和提交层层嵌套，要还原最后余额', (r) => {
    const names = r.some(PEOPLE, 4), FAIL = '余额不足';
    for (;;) {
      const lines = [], first = Object.fromEntries(names.map((n) => [n, r.int(6, 20) * 10]));
      const block = (depth) => { const n = r.int(3, 4); for (let i = 0; i < n; i++) { if (depth < 3 && i && r.int(0, 2) === 0) { lines.push('开始'); block(depth + 1); lines.push(r.int(0, 3) ? '提交' : '撤销'); } else { const [a, b] = r.some(names, 2); lines.push([a, b, r.int(3, 16) * 10]); } } };
      for (let i = 0; i < 4; i++) { lines.push('开始'); block(1); lines.push(r.int(0, 4) ? '提交' : '撤销'); }
      if (lines.length < 30 || lines.length > 44) continue;
      let now = { ...first }, skip = 0, fails = 0, deep = 0; const saved = [];
      for (const l of lines) {
        if (skip) { if (l === '开始') skip++; else if (typeof l === 'string') skip--; continue; }
        if (l === '开始') saved.push({ ...now }); else if (l === '提交') saved.pop(); else if (l === '撤销') now = saved.pop();
        else if (now[l[0]] < l[2]) { fails++; if (saved.length > 1) deep++; now = saved.pop(); skip = 1; } else { now[l[0]] -= l[2]; now[l[1]] += l[2]; }
      }
      if (fails < 2 || fails > 4 || !deep || names.filter((n) => now[n] !== first[n]).length < 3) continue;
      return object(`四个账户的初始余额：${names.map((n) => `${n} ${first[n]}`).join('，')}。\n\n按顺序执行下面的指令：\n${lines.map((l, i) => `${i + 1}. ${typeof l === 'string' ? l : `${l[0]} 转给 ${l[1]} ${l[2]}`}`).join('\n')}\n\n规则：\n1. 「开始」打开一层事务，可以嵌套。「提交」或「撤销」结束最近打开且还没结束的那一层。\n2. 撤销会把余额恢复到这一层「开始」时的样子，里面已经提交的内层也一起作废。\n3. 提交只结束这一层，结果保留到外层，外层之后仍可能撤销它。\n4. 转出方${FAIL}时，所在的这一层立刻按撤销处理并结束。与这一层配对的「提交」或「撤销」以及它之前的其余指令全部跳过，外层从那之后继续。\n\n最后四个人的余额各是多少？以姓名为键，值是数字。`, now);
    }
  });

  /* ---------- 指令遵循与抗幻觉 ---------- */
  add('instruct', 'pinned-words', '定点填字', '行数、字数、指定位置和全文不重字同时满足', (r) => {
    const POOL = [...'天地山水风云雨雪春夏秋冬日月星光花草树木鸟鱼虫石江河湖海东西南北红黄蓝绿早晚来去高低远近城乡门窗灯火书画琴棋茶酒米面走跑飞游听看说笑新旧冷热长短'], rows = 6, n = r.int(8, 10), pins = r.some(POOL, rows), at = pins.map(() => r.int(2, n - 1)), ban = [...'的了是在我不'], topic = r.pick(['清晨的集市', '雨后的山路', '深夜的车站', '海边的小镇', '初冬的校园']);
    const rest = POOL.filter((c) => !pins.includes(c)); let k = 0; const text = pins.map((p, i) => range(n).map((x) => x + 1 === at[i] ? p : rest[k++]).join('')).join('\n');
    return { prompt: `写 ${rows} 行文字，描写${topic}。同时满足：\n1. 每行恰好 ${n} 个汉字，不写标点、空格、数字或字母。\n2. ${pins.map((p, i) => `第 ${i + 1} 行第 ${at[i]} 个字是「${p}」`).join('；')}。\n3. 全文 ${rows * n} 个汉字互不重复。\n4. 不出现这些字：${ban.join('、')}。\n\n只输出这 ${rows} 行，不要标题和解释。`, sample: text, answer: `${rows} 行，每行 ${n} 字，满足全部位置要求且没有重复字`, grade: (reply) => {
      const lines = String(reply || '').trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean), all = [...lines.join('')];
      return report([[`恰好 ${rows} 行`, lines.length === rows], [`每行 ${n} 个汉字`, lines.length > 0 && lines.every((l) => [...l].length === n && /^\p{Script=Han}+$/u.test(l))], ...pins.map((p, i) => [`第 ${i + 1} 行第 ${at[i]} 字是「${p}」`, [...(lines[i] || '')][at[i] - 1] === p]), ['全文没有重复字', all.length > 0 && new Set(all).size === all.length], ['没有禁用字', all.length > 0 && !all.some((c) => ban.includes(c))]]);
    } };
  });
  add('honest', 'three-verdicts', '能推出、能否定还是说不准', '线索不够时要承认不知道，不能凭感觉下结论', (r) => {
    const ev = ['交稿', '校对', '排版', '封面定稿', '送印', '装订', '上架'], N = ev.length, span = (d, a, b) => [-d[b][a], d[a][b]];
    for (;;) {
      // d[i][j]：事件 j 最多比事件 i 晚几天
      const t = ev.map(() => r.int(1, 30)), d = ev.map((_, i) => ev.map((_, j) => i === j ? 0 : Infinity)), facts = [], told = new Set(), pairs = r.shuffle(range(N).flatMap((i) => range(N).filter((j) => i !== j && t[i] < t[j]).map((j) => [i, j])));
      for (const [i, j] of pairs) {
        if (facts.length === 7) break; const gap = t[j] - t[i], k = r.int(0, 3);
        if (k === 0) { d[i][j] = Math.min(d[i][j], gap); d[j][i] = Math.min(d[j][i], -gap); facts.push(`${ev[j]}比${ev[i]}晚 ${gap} 天`); }
        else if (k === 1) { const x = gap + r.int(0, 3); d[i][j] = Math.min(d[i][j], x); d[j][i] = Math.min(d[j][i], -1); facts.push(`${ev[j]}在${ev[i]}之后，相差不超过 ${x} 天`); }
        else if (k === 2 && gap > 2) { const x = gap - r.int(0, 2); d[j][i] = Math.min(d[j][i], -x); facts.push(`${ev[j]}至少比${ev[i]}晚 ${x} 天`); }
        else { d[j][i] = Math.min(d[j][i], -1); facts.push(`${ev[i]}早于${ev[j]}`); }
        told.add(i + '-' + j); told.add(j + '-' + i);
      }
      for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
      const bins = { 成立: [], 不成立: [], 无法确定: [] };
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        if (i === j || told.has(i + '-' + j)) continue; const [lo, hi] = span(d, i, j), x = r.int(3, 12);
        bins[lo >= 1 ? '成立' : hi <= 0 ? '不成立' : '无法确定'].push(`${ev[j]}比${ev[i]}晚`);
        if (i < j) bins[lo >= -x && hi <= x ? '成立' : lo > x || hi < -x ? '不成立' : '无法确定'].push(`${ev[i]}和${ev[j]}相差不超过 ${x} 天`);
      }
      if (Object.values(bins).some((b) => b.length < 3)) continue;
      const counts = r.shuffle([3, 3, 2]), list = r.shuffle(Object.entries(bins).flatMap(([v, b], i) => r.some(b, counts[i]).map((text) => [text, v])));
      return object(`一本书的七个环节各发生在某一天，日期都是整数，不同环节可以在同一天。已知：\n${facts.map((f, i) => `${i + 1}. ${f}。`).join('\n')}\n\n只根据以上信息，判断下面每句话是「成立」「不成立」还是「无法确定」。必然为真填成立，必然为假填不成立，两种情况都可能时填无法确定。\n${list.map(([x], i) => `${i + 1}) ${x}`).join('\n')}\n\n键为句子编号，例如 "1"，值是三个词之一。`, Object.fromEntries(list.map(([, v], i) => [String(i + 1), v])));
    }
  });

  /* ---------- 合并接口 ---------- */
  const index = new Map(T.map((t, i) => [t.id, i])), cache = new Map();
  function task(id, variant) {
    if (!index.has(id)) return B.task(id, variant);
    const i = index.get(id), v = ((variant % VARIANTS) + VARIANTS) % VARIANTS, key = id + v, { cat, level, title, tests, make } = T[i];
    if (!cache.has(key)) { if (cache.size > 40) cache.clear(); cache.set(key, { id, cat, level, title, tests, variant: v, ...make(rng(11000000 + i * 1000 + v + 17)) }); }
    return cache.get(key);
  }
  // 极限卷排在困难卷后面
  const SUITES = Object.fromEntries(Object.entries(B.SUITES).flatMap(([k, s]) => k === 'hard' ? [[k, s], ['max', ['极限', T.length]]] : [[k, s]]));
  const paper = (kind, random = Math.random) => kind === 'max' ? T.map((t) => ({ id: t.id, variant: Math.floor(random() * VARIANTS) })) : B.paper(kind, random);
  const catalog = () => T.flatMap((t) => range(VARIANTS).map((v) => task(t.id, v).prompt));
  return { ...B, LEVELS: { ...B.LEVELS, 4: '极限' }, SUITES, tasks: [...B.tasks, ...T.map(({ cat, id, level, title, tests }) => ({ cat, id, level, title, tests }))], limits: T.map((t) => t.id), task, paper, catalog };
});
