/** 看图题与长文本题。图片逐像素生成，任何环境下结果一致，转发端据此校验。接口与 GouziBank 相同，并包含其全部题目。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./bank-core.js'));
  else root.GouziBankPlus = factory(root.GouziBank);
})(globalThis, (B) => {
  'use strict';
  const { rng, ask, object, report, final, json } = B.kit, VARIANTS = B.VARIANTS;
  const CATS = { vision: '看图', long: '长文本' };

  /* ---------- 画布与 PNG 编码 ---------- */
  const INK = { white: 0, black: 1, gray: 2, red: 3, blue: 4, green: 5, orange: 6, pale: 7 };
  const PALETTE = [[255, 255, 255], [25, 28, 33], [150, 156, 165], [214, 48, 49], [33, 102, 214], [22, 145, 84], [240, 140, 20], [222, 226, 232]];
  const FONT = { 0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
    A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [28, 18, 17, 17, 17, 18, 28], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], K: [17, 18, 20, 24, 20, 18, 17], M: [17, 27, 21, 21, 17, 17, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4] };
  function canvas(w, h) {
    const px = new Uint8Array(w * h), set = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; };
    const rect = (x, y, a, b, c) => { if (![x, y, a, b].every(Number.isInteger)) throw new Error('rect needs integers'); for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) set(i, j, c); };
    // 逐点判断的通用填充，避免依赖平台的抗锯齿
    const area = (x0, y0, x1, y1, c, inside) => { for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) if (inside(x, y)) set(x, y, c); };
    return { w, h, px, rect, area,
      circle: (x, y, r, c) => area(x - r, y - r, x + r, y + r, c, (i, j) => (i - x) ** 2 + (j - y) ** 2 <= r * r),
      line: (x0, y0, x1, y1, t, c) => { const dx = x1 - x0, dy = y1 - y0, n = dx * dx + dy * dy; area(Math.min(x0, x1) - t, Math.min(y0, y1) - t, Math.max(x0, x1) + t, Math.max(y0, y1) + t, c, (i, j) => { const k = Math.max(0, Math.min(1, ((i - x0) * dx + (j - y0) * dy) / n)); return (i - x0 - k * dx) ** 2 + (j - y0 - k * dy) ** 2 <= t * t / 4; }); },
      text: (s, x, y, k, c) => { [...String(s)].forEach((ch, n) => FONT[ch].forEach((bits, j) => { for (let i = 0; i < 5; i++) if (bits >> (4 - i) & 1) rect(x + (n * 6 + i) * k, y + j * k, k, k, c); })); } };
  }
  // 固定哈夫曼压缩，只找「左邻像素」和「上一行」两种重复，足够压缩线条图
  function deflate(data, row) {
    const out = []; let acc = 0, n = 0;
    const put = (v, len) => { acc |= v << n; n += len; while (n >= 8) { out.push(acc & 255); acc >>>= 8; n -= 8; } };
    const code = (v, len) => { let x = 0; for (let i = 0; i < len; i++) x |= (v >> i & 1) << (len - 1 - i); put(x, len); };
    const sym = (s) => { if (s < 144) code(48 + s, 8); else if (s < 256) code(400 + s - 144, 9); else if (s < 280) code(s - 256, 7); else code(192 + s - 280, 8); };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025], at = (list, v) => { let i = list.length - 1; while (list[i] > v) i--; return i; };
    put(1, 1); put(1, 2);
    for (let i = 0; i < data.length;) {
      let best = 0, dist = 0;
      for (const d of [row, 1]) if (i >= d) { let l = 0; while (l < 258 && i + l < data.length && data[i + l] === data[i + l - d]) l++; if (l > best) { best = l; dist = d; } }
      if (best < 4) { sym(data[i++]); continue; }
      const l = at(LB, best), d = at(DB, dist); sym(257 + l); put(best - LB[l], LE[l]); code(d, 5); put(dist - DB[d], d < 4 ? 0 : (d >> 1) - 1); i += best;
    }
    sym(256); if (n) put(0, 8 - n); return out;
  }
  const CRC = Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  function png({ w, h, px }) {
    const raw = new Uint8Array((w + 1) * h); for (let y = 0; y < h; y++) raw.set(px.subarray(y * w, y * w + w), y * (w + 1) + 1);
    let a = 1, b = 0; for (const v of raw) { a = (a + v) % 65521; b = (b + a) % 65521; }
    const u32 = (v) => [v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255];
    const chunk = (type, body) => { const all = [...[...type].map((c) => c.charCodeAt(0)), ...body]; let c = 0xFFFFFFFF; for (const v of all) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return [...u32(body.length), ...all, ...u32((c ^ 0xFFFFFFFF) >>> 0)]; };
    const bytes = [137, 80, 78, 71, 13, 10, 26, 10, ...chunk('IHDR', [...u32(w), ...u32(h), 8, 3, 0, 0, 0]), ...chunk('PLTE', PALETTE.flat()), ...chunk('IDAT', [0x78, 1, ...deflate(raw, w + 1), ...u32(((b << 16) | a) >>> 0)]), ...chunk('IEND', [])];
    let s = ''; for (const v of bytes) s += String.fromCharCode(v); return btoa(s);
  }

  const T = [], add = (cat, level, id, title, tests, make) => T.push({ cat, level, id, title, tests, make });
  const pad = (n, k = 2) => String(n).padStart(k, '0');

  /* ---------- 看图 ---------- */
  add('vision', 3, 'see-maze', '看图走迷宫', '看清墙壁并给出能走通的路线', (r) => {
    const N = 9, C = 50, M = 20, D = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] }; let open, path, start, end;
    const key = (x, y, m) => { const [dx, dy] = D[m], a = y * N + x, b = (y + dy) * N + x + dx; return a < b ? a + '-' + b : b + '-' + a; }, inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
    do {
      open = new Set(); start = [0, r.int(0, N - 1)]; end = [N - 1, r.int(0, N - 1)];
      const seen = new Set([0]), stack = [[0, 0]];
      while (stack.length) { const [x, y] = stack.at(-1), next = [...'UDLR'].filter((m) => inside(x + D[m][0], y + D[m][1]) && !seen.has((y + D[m][1]) * N + x + D[m][0])); if (!next.length) { stack.pop(); continue; } const m = r.pick(next), p = [x + D[m][0], y + D[m][1]]; open.add(key(x, y, m)); seen.add(p[1] * N + p[0]); stack.push(p); }
      for (let i = 0; i < 5; i++) { const x = r.int(0, N - 2), y = r.int(0, N - 2); open.add(key(x, y, r.pick(['R', 'D']))); }
      const from = new Map([[start.join(), '']]), queue = [start];
      for (const [x, y] of queue) for (const m of 'UDLR') { const p = [x + D[m][0], y + D[m][1]]; if (inside(...p) && open.has(key(x, y, m)) && !from.has(p.join())) { from.set(p.join(), from.get([x, y].join()) + m); queue.push(p); } }
      path = from.get(end.join());
    } while (path.length < 16);
    const c = canvas(N * C + 2 * M, N * C + 2 * M);
    for (const [[x, y], name, ink] of [[start, 'S', INK.orange], [end, 'E', INK.green]]) { c.rect(M + x * C + 9, M + y * C + 9, C - 18, C - 18, ink); c.text(name, M + x * C + 18, M + y * C + 15, 3, INK.white); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (x < N - 1 && !open.has(key(x, y, 'R'))) c.rect(M + (x + 1) * C - 2, M + y * C - 2, 4, C + 4, INK.black); if (y < N - 1 && !open.has(key(x, y, 'D'))) c.rect(M + x * C - 2, M + (y + 1) * C - 2, C + 4, 4, INK.black); }
    for (const [x, y, w, h] of [[0, 0, N, 0], [0, N, N, 0], [0, 0, 0, N], [N, 0, 0, N]]) c.rect(M + x * C - 2, M + y * C - 2, w * C + 4, h * C + 4, INK.black);
    return { image: png(c), sample: path, answer: `任意走得通的路线，最短 ${path.length} 步：${path}`, prompt: `图中是一个 ${N}×${N} 格的迷宫，黑线是墙。从橙色的 S 格走到绿色的 E 格，每步走到相邻的一格，不能穿墙。U、D、L、R 分别表示向上、下、左、右走一格。\n给出一条走得通的路线，不要求最短。\n\n可以先写推理过程。最后单独一行写「答案：」加路线，字母之间不留空格。`, grade: (reply) => {
      const moves = (final(reply) || '').replace(/[\s,，、]/g, '').toUpperCase(); let [x, y] = start, good = /^[UDLR]{1,300}$/.test(moves), ok = good;
      if (good) for (const m of moves) { if (!inside(x + D[m][0], y + D[m][1]) || !open.has(key(x, y, m))) { ok = false; break; } x += D[m][0]; y += D[m][1]; }
      return report([['给出了路线', good], ['没有穿墙或出界', ok], ['到达 E', ok && x === end[0] && y === end[1]]]);
    } };
  });
  add('vision', 2, 'see-bars', '读柱状图', '从没有标数的图上读值并比较', (r) => {
    let a, b, gap; do { a = Array.from({ length: 6 }, () => r.int(2, 19) * 5); b = Array.from({ length: 6 }, () => r.int(2, 19) * 5); gap = a.map((v, i) => v - b[i]); } while (gap.filter((v) => v === Math.max(...gap)).length > 1 || Math.max(...gap) <= 0);
    const c = canvas(640, 420), y0 = 370, x0 = 70; for (let v = 0; v <= 100; v += 10) { const y = y0 - v * 3; c.rect(x0, y, 550, v ? 1 : 3, v ? INK.gray : INK.black); if (v % 20 === 0) c.text(v, x0 - 12 - String(v).length * 12, y - 7, 2, INK.black); }
    a.forEach((v, i) => { const x = x0 + 22 + i * 90; c.rect(x, y0 - v * 3, 28, v * 3, INK.blue); c.rect(x + 32, y0 - b[i] * 3, 28, b[i] * 3, INK.orange); c.text(i + 1, x + 23, y0 + 14, 3, INK.black); });
    const i = r.int(0, 5), j = r.int(0, 5);
    return { image: png(c), ...object(`图中有 6 组柱子，横轴是组号。蓝色是 A，橙色是 B。所有数值都是 5 的倍数，细横线每 10 一条。\n键：a（第 ${i + 1} 组 A 的数值），b（第 ${j + 1} 组 B 的数值），group（A 减 B 差值最大的组号），over（A 大于 B 的组数）。值都是数字。`, { a: a[i], b: b[j], group: gap.indexOf(Math.max(...gap)) + 1, over: gap.filter((v) => v > 0).length }) };
  });
  add('vision', 3, 'see-clocks', '读指针时钟', '没有数字的表盘，精确到分钟', (r) => {
    const c = canvas(690, 240), times = [0, 1, 2].map(() => { let h, m; do { h = r.int(0, 11); m = r.int(1, 59); } while (m % 5 === 0 || Math.abs(((h * 30 + m / 2 - m * 6) % 360 + 540) % 360 - 180) < 14); return [h, m]; });
    times.forEach(([h, m], n) => { const x = 120 + n * 225, y = 120, hand = (deg, len, t, ink) => c.line(x, y, x + Math.sin(deg * Math.PI / 180) * len, y - Math.cos(deg * Math.PI / 180) * len, t, ink);
      c.circle(x, y, 104, INK.black); c.circle(x, y, 100, INK.white);
      for (let k = 0; k < 60; k++) { const a = k * 6 * Math.PI / 180, big = k % 5 === 0; c.line(x + Math.sin(a) * (big ? 82 : 91), y - Math.cos(a) * (big ? 82 : 91), x + Math.sin(a) * 96, y - Math.cos(a) * 96, big ? 4 : 2, INK.black); }
      hand(h * 30 + m / 2, 48, 9, INK.black); hand(m * 6, 80, 4, INK.blue); c.circle(x, y, 7, INK.black); });
    const show = times.map(([h, m]) => `${pad(h || 12)}:${pad(m)}`);
    return { image: png(c), answer: JSON.stringify({ times: show }), prompt: '图中有三个时钟，12 点都在正上方，没有旋转。黑色短针是时针，蓝色长针是分针，最外圈每一小格是 1 分钟。\n从左到右读出三个时间，格式为 12 小时制的「时:分」，都写两位数。\n\n只输出一个 JSON 对象 {"times":["时:分","时:分","时:分"]}，不要解释，不要代码块。', grade: (reply) => {
      const got = json(reply)?.times, min = (s) => { const m = String(s).match(/^(\d{1,2}):(\d{2})$/); return m ? (Number(m[1]) % 12) * 60 + Number(m[2]) : NaN; };
      return report([['返回三个时间', Array.isArray(got) && got.length === 3], ...show.map((s, i) => { const d = Math.abs(min(got?.[i]) - min(s)); return [`第 ${i + 1} 个钟（允许差 1 分钟）`, Math.min(d, 720 - d) <= 1]; })]);
    } };
  });
  add('vision', 3, 'see-ladder', '沿线追踪', '在交错的线路里不跟丢', (r) => {
    const n = 6, rows = 16, rungs = []; let last = -1; for (let i = 0; i < rows; i++) { let k; do k = r.int(0, n - 2); while (k === last); rungs.push(k); last = k; }
    const foot = r.shuffle([1, 2, 3, 4, 5, 6]), c = canvas(560, 560), X = (i) => 55 + i * 90, Y = (i) => 75 + i * 25;
    for (let i = 0; i < n; i++) { c.text('ABCDEF'[i], X(i) - 9, 18, 4, INK.blue); c.rect(X(i) - 2, 54, 5, 450, INK.black); c.text(foot[i], X(i) - 9, 516, 4, INK.red); }
    rungs.forEach((k, i) => c.rect(X(k), Y(i), 90, 5, INK.black));
    const end = [0, 1, 2, 3, 4, 5].map((i) => { let at = i; for (const k of rungs) at = k === at ? at + 1 : k === at - 1 ? at - 1 : at; return foot[at]; });
    return { image: png(c), ...ask('图中有 6 条竖线，竖线之间有横线。从上方的字母出发沿竖线往下走，每遇到一条横线就必须沿它走到相邻的竖线，再继续往下，直到底部的数字。\nA、B、C、D、E、F 依次到达哪个数字？把六个数字连写，例如 123456。', end.join('')) };
  });
  add('vision', 2, 'see-count', '按条件数图形', '同时看颜色、形状和是否空心', (r) => {
    const c = canvas(640, 480), shapes = ['圆', '方块', '三角形'], inks = [['红', INK.red], ['蓝', INK.blue], ['绿', INK.green]], list = [];
    for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) { if (r.int(0, 9) === 0) continue; const s = r.int(0, 2), k = r.int(0, 2), hollow = r.int(0, 2) === 0, R = r.int(17, 26), cx = 40 + x * 80 + r.int(-10, 10), cy = 40 + y * 80 + r.int(-10, 10); list.push({ s, k, hollow });
      const draw = (q, ink) => { if (s === 0) c.circle(cx, cy, q, ink); else if (s === 1) c.rect(cx - q, cy - q, 2 * q + 1, 2 * q + 1, ink); else c.area(cx - q, cy - q, cx + q, cy + q, ink, (i, j) => Math.abs(i - cx) <= (j - cy + q) / 2); };
      draw(R, inks[k][1]); if (hollow) { if (s === 2) c.area(cx - R, cy - R, cx + R, cy + R - 6, INK.white, (i, j) => Math.abs(i - cx) <= (j - cy + R) / 2 - 7); else draw(R - 6, INK.white); } }
    const s = r.int(0, 2), k = r.int(0, 2), k2 = (k + r.int(1, 2)) % 3, s2 = (s + r.int(1, 2)) % 3;
    return { image: png(c), ...object(`图中有红、蓝、绿三种颜色的圆、方块和三角形，有的实心，有的空心。\n键：total（图形总数），x（${inks[k][0]}色实心${shapes[s]}的数量），y（${inks[k2][0]}色图形中不是${shapes[s2]}的数量，实心空心都算）。值都是数字。`, { total: list.length, x: list.filter((t) => t.s === s && t.k === k && !t.hollow).length, y: list.filter((t) => t.k === k2 && t.s !== s2).length }) };
  });
  add('vision', 2, 'see-table', '读表格截图', '识别数字、排除划掉的行再计算', (r) => {
    const rows = Array.from({ length: 11 }, () => ({ t: r.pick([...'KMT']), id: r.int(10, 99), q: r.int(2, 48), p: r.int(11, 199), dead: r.int(0, 3) === 0 })); rows[0].dead = true; rows[1].dead = false; const t = rows[1].t; rows[0].t = t;
    const c = canvas(520, 500); ['A', 'B', 'C'].forEach((s, i) => c.text(s, 50 + i * 165, 14, 3, INK.blue)); c.rect(20, 44, 480, 3, INK.black);
    rows.forEach((x, i) => { const y = 58 + i * 39; c.text(x.t + x.id, 50, y, 3, INK.black); c.text(x.q, 215, y, 3, INK.black); c.text(x.p, 380, y, 3, INK.black); c.rect(20, y + 29, 480, 1, INK.pale); if (x.dead) c.rect(36, y + 9, 420, 3, INK.red); });
    return { image: png(c), ...ask(`图中是一张订单表。A 列是编号，B 列是数量，C 列是单价。被红线划掉的行已经作废。\n编号以 ${t} 开头的有效订单，金额（数量乘单价）合计是多少？`, rows.filter((x) => x.t === t && !x.dead).reduce((n, x) => n + x.q * x.p, 0)) };
  });

  /* ---------- 长文本 ---------- */
  const code = (r, used) => { let s; do s = r.pick([...'ABCDEFGHJKLMNPQRSTUVWXYZ']) + r.pick([...'ABCDEFGHJKLMNPQRSTUVWXYZ']) + r.int(100, 999); while (used.has(s)); used.add(s); return s; };
  const day = (n) => new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10);
  add('long', 3, 'long-stock', '千条流水算库存', '全文汇总，排除后来作废的记录', (r) => {
    const used = new Set(), goods = Array.from({ length: 24 }, () => code(r, used)), stock = Object.fromEntries(goods.map((g) => [g, r.int(300, 900)])), list = [], first = { ...stock };
    for (let i = 0; i < 900; i++) { const g = r.pick(goods), old = i > 30 && r.int(0, 24) === 0 ? list[i - r.int(2, 30)] : null; list.push(old?.g && !old.dead ? { void: list.indexOf(old) + 1 } : { g, n: r.int(1, 40) * (r.int(0, 1) ? 1 : -1) }); if (list[i].void) old.dead = true; }
    for (const x of list) if (x.g && !x.dead) stock[x.g] += x.n;
    const want = r.some(goods, 3);
    return object(`仓库期初库存：\n${goods.map((g) => `${g}：${first[g]} 件`).join('\n')}\n\n流水记录：\n${list.map((x, i) => `${pad(i + 1, 4)} ${day(Math.floor(i / 10))} ${x.void ? `更正：第 ${pad(x.void, 4)} 条作废` : `${x.n > 0 ? '入库' : '出库'} ${x.g} ${Math.abs(x.n)} 件`}`).join('\n')}\n\n作废的记录视为从未发生。全部记录处理完后，${want.join('、')} 各剩多少件？以货号为键，值是数字。`, Object.fromEntries(want.map((g) => [g, stock[g]])));
  });
  add('long', 3, 'long-chain', '档案接力查找', '在几百份档案里连续跳转，不被旧编号带偏', (r) => {
    const used = new Set(), ids = Array.from({ length: 480 }, () => code(r, used)), who = ['林夏', '周渡', '沈砚', '许鸥', '唐禾', '顾舟', '陆遥', '秦岭'], hops = r.int(7, 9);
    const files = ids.map((id, i) => `【档案 ${id}】保管人${r.pick(who)}，${day(r.int(0, 300))} 归档，存放在 ${100 + i} 号柜。续查档案 ${ids[(i + 1) % 480]}。${r.int(0, 2) ? '' : `原续查档案 ${r.pick(ids)}，已停用。`}`), at = r.int(0, 460);
    return ask(`${r.shuffle(files).join('\n')}\n\n从档案 ${ids[at]} 开始，按「续查档案」跳转 ${hops} 次，忽略已停用的编号。最后到达的那份档案存放在几号柜？只写数字。`, 100 + at + hops);
  });
  add('long', 3, 'long-rules', '制度与多次修订', '修订可被撤销，要还原当前有效的数值', (r) => {
    const places = ['北区仓', '南区仓', '东门岗', '西门岗', '冷藏库', '维修间', '档案室', '配电房', '充电站', '收发室', '样品间', '化验室'], items = ['每日巡检次数', '最多同时作业人数', '钥匙备份数量', '记录保存天数', '访客登记提前小时数', '应急灯数量', '温度上报间隔分钟数', '单次领用上限', '夜间值守人数', '演练间隔天数', '备用电池数量', '停用前通知天数', '消毒间隔小时数', '监控保留天数', '外包人员上限', '工具清点次数', '安全培训课时', '物品暂存天数', '设备预热分钟数', '交接重叠分钟数'];
    const all = r.shuffle(places.flatMap((p) => items.map((t) => `${p}的${t}`))).map((name) => ({ name, v: r.int(2, 90), log: [] })), hot = r.some(all.map((_, i) => i), 40), edits = [];
    for (let i = 0; i < 160; i++) { const back = i > 10 && r.int(0, 4) === 0 ? r.pick(edits.filter((e) => e.at !== undefined && !e.dead)) : null; if (back) { back.dead = true; edits.push({ text: `撤销第 ${back.no} 号修订` }); } else { const at = r.pick(hot), e = { no: i + 1, at, v: r.int(2, 90) }; all[at].log.push(e); edits.push(Object.assign(e, { text: `第 ${at + 1} 条的数值改为 ${e.v}` })); } }
    const now = (x) => x.log.filter((e) => !e.dead).at(-1)?.v ?? x.v, tricky = hot.filter((i) => all[i].log.at(-1)?.dead), want = [...new Set([...tricky.slice(0, 3), ...r.some(hot, 5)])].slice(0, 5).sort((a, b) => a - b);
    return object(`《场地管理制度》\n${all.map((x, i) => `第 ${i + 1} 条　${x.name}为 ${x.v}。`).join('\n')}\n\n修订记录（按时间先后）：\n${edits.map((e, i) => `第 ${i + 1} 号修订：${e.text}。`).join('\n')}\n\n某次修订被撤销后视为从未发生，该条以其余未撤销的最近一次修订为准；没有有效修订时，以原文为准。\n第 ${want.map((i) => i + 1).join('、')} 条现在的数值各是多少？键为条号，例如 "12"，值是数字。`, Object.fromEntries(want.map((i) => [String(i + 1), now(all[i])])));
  });
  add('long', 3, 'long-missing', '两份名单找缺漏', '顺序打乱的长名单逐项核对', (r) => {
    const used = new Set(), all = Array.from({ length: 420 }, () => code(r, used)), lost = all.slice(0, 4), extra = code(r, used), line = (l) => l.map((x, i) => x + (i % 12 === 11 ? '\n' : ' ')).join('').trim();
    return { prompt: `应到名单：\n${line(r.shuffle(all))}\n\n实到名单（顺序不同）：\n${line(r.shuffle([...all.slice(4), extra]))}\n\n找出应到但没有到的编号，以及实到名单里多出来的编号。\n\n只输出一个 JSON 对象 {"missing":["编号"],"extra":["编号"]}，不要解释，不要代码块。`, answer: JSON.stringify({ missing: lost, extra: [extra] }), grade: (reply) => {
      const o = json(reply), m = Array.isArray(o?.missing) ? o.missing : [], e = Array.isArray(o?.extra) ? o.extra : [];
      return report([...lost.map((x) => [`找到 ${x}`, m.includes(x)]), ['缺席名单没有误报', m.length > 0 && m.every((x) => lost.includes(x))], ['找到多出来的编号', e.length === 1 && e[0] === extra]]);
    } };
  });

  /* ---------- 合并接口 ---------- */
  const index = new Map(T.map((t, i) => [t.id, i])), cache = new Map();
  function task(id, variant) {
    if (!index.has(id)) return B.task(id, variant);
    const i = index.get(id), v = ((variant % VARIANTS) + VARIANTS) % VARIANTS, key = id + v, { cat, level, title, tests, make } = T[i];
    if (!cache.has(key)) { if (cache.size > 24) cache.clear(); cache.set(key, { id, cat, level, title, tests, variant: v, ...make(rng(7000000 + i * 1000 + v + 17)) }); }
    return cache.get(key);
  }
  const SUITES = { ...B.SUITES, ...Object.fromEntries(Object.entries(CATS).map(([k, name]) => [k, [name, T.filter((t) => t.cat === k).length]])) };
  const paper = (kind, random = Math.random) => CATS[kind] ? T.filter((t) => t.cat === kind).map((t) => ({ id: t.id, variant: Math.floor(random() * VARIANTS) })) : B.paper(kind, random);
  /** 转发白名单：题面和图片各自登记。 */
  const catalog = () => T.flatMap((t) => Array.from({ length: VARIANTS }, (_, v) => { const x = task(t.id, v); return x.image ? [x.prompt, x.image] : [x.prompt]; }).flat());
  return { ...B, CATS: { ...B.CATS, ...CATS }, SUITES, tasks: [...B.tasks, ...T.map(({ cat, id, level, title, tests }) => ({ cat, id, level, title, tests }))], extra: T.map((t) => t.id), task, paper, catalog };
});
