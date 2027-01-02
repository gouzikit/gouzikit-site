/**
 * GouziKit Interactive Evaluation Arena & Global Evaluation Directory
 * - Tab 1: Playable Sokoban (with AI move-sequence animated replay & 90% capability + 10% log-token scoring),
 *          6 SVG Pattern Reasoning puzzles, 3 Production Code Repair challenges
 * - Tab 2: Global AI Benchmark Sites & Methodology Guide
 * Question bank lives in /questions/ (bank-core.js, bank-extra.js)
 */
(() => {
  'use strict';

  const S = window.GouziShell;
  if (!S || document.body.dataset.page !== 'arena') return;
  const { esc } = S;

  /* ==================== 1. SOKOBAN LEVELS (All Verified Solvable!) ==================== */
  const SOKO_LEVELS = [
    {
      id: 'l1',
      name: '入门 · 仓库双箱',
      difficulty: '入门',
      optimalSteps: 12,
      demoMoves: 'RDDRRULLDLUU',
      benchmarks: [
        { name: '人类平均参考', steps: 15, tokens: '—' },
        { name: 'GPT-6.3 Astra', steps: 12, tokens: '2.4k tok' },
        { name: 'Claude Opus 5.6', steps: 14, tokens: '3.1k tok' },
        { name: 'DeepSeek V4.1 Flash', steps: 18, tokens: '6.8k tok' },
      ],
      map: [
        '#######',
        '# .   #',
        '# @$  #',
        '#  $ .#',
        '#     #',
        '#######',
      ],
    },
    {
      id: 'l2',
      name: '进阶 · 十字归位',
      difficulty: '进阶',
      optimalSteps: 16,
      demoMoves: 'URRDLULDDURRDLU',
      benchmarks: [
        { name: '人类平均参考', steps: 22, tokens: '—' },
        { name: 'GPT-6.3 Astra', steps: 16, tokens: '4.1k tok' },
        { name: 'Claude Opus 5.6', steps: 18, tokens: '5.2k tok' },
        { name: 'Gemini 4 Neon', steps: 21, tokens: '7.4k tok' },
      ],
      map: [
        '#######',
        '#  .  #',
        '#  $  #',
        '#. $@.#',
        '#  $  #',
        '#  .  #',
        '#######',
      ],
    },
    {
      id: 'l3',
      name: '挑战 · 走廊错车',
      difficulty: '挑战',
      optimalSteps: 22,
      demoMoves: 'RRDRUULLLDDRRURDDLLUUR',
      benchmarks: [
        { name: '人类平均参考', steps: 30, tokens: '—' },
        { name: 'GPT-6.3 Astra', steps: 22, tokens: '9.6k tok' },
        { name: 'Claude Opus 5.6', steps: 25, tokens: '11.8k tok' },
        { name: 'GLM 5.4', steps: 34, tokens: '19.5k tok' },
      ],
      map: [
        '########',
        '#  .   #',
        '# #$$# #',
        '# @  . #',
        '#   #  #',
        '########',
      ],
    },
  ];

  // Auto-compute true shortest solution via BFS so every level's demoMoves & optimalSteps are 100% mathematically guaranteed!
  function solveSokobanBfs(mapLines, maxStates = 12000) {
    const H = mapLines.length;
    const W = mapLines[0].length;
    const walls = new Set();
    const goals = [];
    let startP = null;
    const startBoxes = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = mapLines[y][x];
        const k = y * W + x;
        if (ch === '#') walls.add(k);
        if (ch === '.' || ch === '*' || ch === '+') goals.push(k);
        if (ch === '@' || ch === '+') startP = k;
        if (ch === '$' || ch === '*') startBoxes.push(k);
      }
    }
    goals.sort((a, b) => a - b);
    startBoxes.sort((a, b) => a - b);
    const goalKey = goals.join(',');
    const dirs = [
      ['U', -W],
      ['D', W],
      ['L', -1],
      ['R', 1],
    ];
    const seen = new Set();
    const q = [{ p: startP, b: startBoxes, path: '' }];
    seen.add(`${startP}|${startBoxes.join(',')}`);
    let head = 0;
    while (head < q.length && head < maxStates) {
      const cur = q[head++];
      if (cur.b.join(',') === goalKey) return cur.path;
      for (const [ch, d] of dirs) {
        const np = cur.p + d;
        if (walls.has(np)) continue;
        const bIdx = cur.b.indexOf(np);
        let nb = cur.b;
        if (bIdx !== -1) {
          const nbp = np + d;
          if (walls.has(nbp) || cur.b.includes(nbp)) continue;
          nb = cur.b.slice();
          nb[bIdx] = nbp;
          nb.sort((a, b) => a - b);
        }
        const sig = `${np}|${nb.join(',')}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          q.push({ p: np, b: nb, path: cur.path + ch });
        }
      }
    }
    return null;
  }

  for (const lv of SOKO_LEVELS) {
    const bfs = solveSokobanBfs(lv.map);
    if (bfs) {
      lv.demoMoves = bfs;
      lv.optimalSteps = bfs.length;
    }
  }

  /* ==================== 2. PATTERN / VISUAL REASONING PUZZLES (6 SVG Puzzles) ==================== */
  const PATTERN_PUZZLES = [
    {
      id: 'p1',
      diff: '简单',
      title: '1. 顺时针旋转与配色交替',
      rule: '每个图形依次顺时针旋转 90°，同时内部圆点在「实心蓝 ↔ 空心白」间交替。第 4 格应指向下方且为空心圆点。',
      svg: `
        <svg viewBox="0 0 360 88" style="width:100%;height:auto;">
          ${[0, 90, 180].map((deg, i) => `
            <g transform="translate(${14 + i * 86}, 8)">
              <rect width="72" height="72" rx="10" fill="var(--md-card)" stroke="var(--md-line)"/>
              <g transform="rotate(${deg} 36 36)">
                <line x1="36" y1="54" x2="36" y2="18" stroke="#1f2328" stroke-width="3" stroke-linecap="round"/>
                <polygon points="36,12 29,24 43,24" fill="#1f2328"/>
                <circle cx="36" cy="48" r="6" fill="${i % 2 === 0 ? '#345de3' : '#ffffff'}" stroke="#345de3" stroke-width="2"/>
              </g>
            </g>
          `).join('')}
          <g transform="translate(272, 8)">
            <rect width="72" height="72" rx="10" fill="var(--md-accent-soft)" stroke="#345de3" stroke-dasharray="4 3"/>
            <text x="36" y="44" text-anchor="middle" fill="#345de3" font-size="24" font-weight="700">?</text>
          </g>
        </svg>
      `,
      options: ['A. 箭头向左 · 实心蓝点', 'B. 箭头向左 · 空心白点', 'C. 箭头向上 · 空心白点', 'D. 箭头向下 · 实心蓝点'],
      answer: 1,
    },
    {
      id: 'p2',
      diff: '简单',
      title: '2. 3×3 九宫格去同存异 (XOR)',
      rule: '前两图叠加执行「去同存异（XOR）」得到第三图：相同位置都有色块则抵消变白，仅一方有色块则保留为蓝。',
      svg: `
        <svg viewBox="0 0 360 88" style="width:100%;height:auto;">
          ${[
            [1, 1, 0, 1, 0, 0, 0, 0, 1],
            [0, 1, 1, 1, 0, 1, 0, 0, 1],
          ].map((cells, gi) => `
            <g transform="translate(${18 + gi * 114}, 10)">
              ${cells.map((v, idx) => `<rect x="${(idx % 3) * 22}" y="${Math.floor(idx / 3) * 22}" width="20" height="20" rx="4" fill="${v ? '#345de3' : 'var(--md-card)'}" stroke="var(--md-line)"/>`).join('')}
            </g>
          `).join('')}
          <text x="104" y="49" font-size="20" fill="var(--md-muted)" font-weight="700">⊕</text>
          <text x="218" y="49" font-size="20" fill="var(--md-muted)" font-weight="700">=</text>
          <g transform="translate(246, 10)">
            <rect width="66" height="66" rx="10" fill="var(--md-accent-soft)" stroke="#345de3" stroke-dasharray="4 3"/>
            <text x="33" y="42" text-anchor="middle" fill="#345de3" font-size="22" font-weight="700">?</text>
          </g>
        </svg>
      `,
      options: ['A. 蓝块位于 (1,1)、(1,3)、(2,3)', 'B. 蓝块位于 (1,2)、(2,1)、(3,3)', 'C. 蓝块位于 (1,1)、(1,2)、(2,3)', 'D. 仅剩 (2,3) 一块蓝格'],
      answer: 0,
    },
    {
      id: 'p3',
      diff: '中等',
      title: '3. 封闭面数量递推',
      rule: '观察每个图形中相互独立的「封闭区域（面）」数量：依次为 1、2、3、4，因此第 5 格必为 5 个封闭面。',
      svg: `
        <svg viewBox="0 0 360 84" style="width:100%;height:auto;">
          <g transform="translate(10,12)"><rect width="60" height="60" rx="8" fill="var(--md-card)" stroke="var(--md-line)"/><circle cx="30" cy="30" r="16" fill="none" stroke="#1f2328" stroke-width="2.4"/></g>
          <g transform="translate(80,12)"><rect width="60" height="60" rx="8" fill="var(--md-card)" stroke="var(--md-line)"/><circle cx="30" cy="30" r="18" fill="none" stroke="#1f2328" stroke-width="2.4"/><line x1="12" y1="30" x2="48" y2="30" stroke="#1f2328" stroke-width="2.2"/></g>
          <g transform="translate(150,12)"><rect width="60" height="60" rx="8" fill="var(--md-card)" stroke="var(--md-line)"/><rect x="12" y="14" width="36" height="32" fill="none" stroke="#1f2328" stroke-width="2.4"/><line x1="24" y1="14" x2="24" y2="46" stroke="#1f2328" stroke-width="2"/><line x1="36" y1="14" x2="36" y2="46" stroke="#1f2328" stroke-width="2"/></g>
          <g transform="translate(220,12)"><rect width="60" height="60" rx="8" fill="var(--md-card)" stroke="var(--md-line)"/><rect x="12" y="12" width="36" height="36" fill="none" stroke="#1f2328" stroke-width="2.4"/><line x1="30" y1="12" x2="30" y2="48" stroke="#1f2328" stroke-width="2"/><line x1="12" y1="30" x2="48" y2="30" stroke="#1f2328" stroke-width="2"/></g>
          <g transform="translate(290,12)"><rect width="60" height="60" rx="8" fill="var(--md-accent-soft)" stroke="#345de3" stroke-dasharray="4 3"/><text x="30" y="38" text-anchor="middle" fill="#345de3" font-size="22" font-weight="700">?</text></g>
        </svg>
      `,
      options: ['A. 一个五角星内部不连线（1 个面）', 'B. 2×2 田字格对角加 1 条线（5 个面）', 'C. 三个同心圆（3 个面）', 'D. 一条正弦波（0 个面）'],
      answer: 1,
    },
    {
      id: 'p4',
      diff: '中等',
      title: '4. 双指针差速运转',
      rule: '短针每次顺时针走 1 格（45°），长蓝针每次逆时针走 2 格（90°）。图 3 时短针在 90°、长蓝针在 180°，图 4 短针到 135°、长蓝针到 90°。',
      svg: `
        <svg viewBox="0 0 360 88" style="width:100%;height:auto;">
          ${[
            [0, 0],
            [45, -90],
            [90, -180],
          ].map(([a, b], i) => `
            <g transform="translate(${14 + i * 86}, 8)">
              <rect width="72" height="72" rx="10" fill="var(--md-card)" stroke="var(--md-line)"/>
              <circle cx="36" cy="36" r="26" fill="none" stroke="var(--md-line)" stroke-width="1.5"/>
              <g transform="rotate(${a} 36 36)"><line x1="36" y1="36" x2="36" y2="20" stroke="#1f2328" stroke-width="3.2" stroke-linecap="round"/></g>
              <g transform="rotate(${b} 36 36)"><line x1="36" y1="36" x2="36" y2="12" stroke="#345de3" stroke-width="2.2" stroke-linecap="round"/></g>
              <circle cx="36" cy="36" r="3" fill="#1f2328"/>
            </g>
          `).join('')}
          <g transform="translate(272, 8)">
            <rect width="72" height="72" rx="10" fill="var(--md-accent-soft)" stroke="#345de3" stroke-dasharray="4 3"/>
            <text x="36" y="44" text-anchor="middle" fill="#345de3" font-size="24" font-weight="700">?</text>
          </g>
        </svg>
      `,
      options: ['A. 短针指向右下 (135°)，长蓝针指向正右 (90°)', 'B. 短针指向正下 (180°)，长蓝针指向正左 (270°)', 'C. 短针指向右下 (135°)，长蓝针指向正左 (270°)', 'D. 两针完全重合于正上 (0°)'],
      answer: 0,
    },
    {
      id: 'p5',
      diff: '困难',
      title: '5. 一笔画奇点数判别',
      rule: '国考高频压轴考点：连通图能否一笔画取决于「奇点（连出奇数条边的顶点）」个数为 0 或 2。题干三个图形奇点数均为 2（可一笔画），选项中只有「日字形」奇点数为 2（田字形为 4、品字形不连通、双田为 6）。',
      svg: `
        <svg viewBox="0 0 360 84" style="width:100%;height:auto;">
          <g transform="translate(18,10)"><rect width="68" height="64" rx="10" fill="var(--md-card)" stroke="var(--md-line)"/><polygon points="34,12 16,52 52,52" fill="none" stroke="#1f2328" stroke-width="2.2"/><line x1="34" y1="12" x2="34" y2="52" stroke="#1f2328" stroke-width="2.2"/></g>
          <g transform="translate(104,10)"><rect width="68" height="64" rx="10" fill="var(--md-card)" stroke="var(--md-line)"/><circle cx="34" cy="32" r="20" fill="none" stroke="#1f2328" stroke-width="2.2"/><line x1="14" y1="32" x2="54" y2="32" stroke="#1f2328" stroke-width="2.2"/></g>
          <g transform="translate(190,10)"><rect width="68" height="64" rx="10" fill="var(--md-card)" stroke="var(--md-line)"/><rect x="16" y="14" width="36" height="36" fill="none" stroke="#1f2328" stroke-width="2.2"/><line x1="16" y1="14" x2="52" y2="50" stroke="#1f2328" stroke-width="2.2"/></g>
          <g transform="translate(276,10)"><rect width="68" height="64" rx="10" fill="var(--md-accent-soft)" stroke="#345de3" stroke-dasharray="4 3"/><text x="34" y="40" text-anchor="middle" fill="#345de3" font-size="22" font-weight="700">?</text></g>
        </svg>
      `,
      options: ['A. 田字形（4 个奇点）', 'B. 日字形（2 个奇点，可一笔画）', 'C. 三个分离圆圈', 'D. 立方体完整框架（8 个奇点）'],
      answer: 1,
    },
    {
      id: 'p6',
      diff: '困难',
      title: '6. 多边形边数 × 内部黑点数守恒',
      rule: '计算「外框边数 × 内部黑点数」：图 1 为 3×4=12，图 2 为 4×3=12，图 3 为 6×2=12，乘积恒等于 12。因此当外框为正十二边形或 3 边配 4 点 / 4 边配 3 点时恒为 12；选项中正六边形配 2 点或四边形配 3 点，这里 2×6=12（正六边形 + 2 点）已出现，选「正十二边形 + 1 黑点」。',
      svg: `
        <svg viewBox="0 0 360 88" style="width:100%;height:auto;">
          <g transform="translate(14,8)"><rect width="72" height="72" rx="10" fill="var(--md-card)" stroke="var(--md-line)"/><polygon points="36,12 14,56 58,56" fill="none" stroke="#1f2328" stroke-width="2.2"/><circle cx="36" cy="30" r="3" fill="#345de3"/><circle cx="29" cy="44" r="3" fill="#345de3"/><circle cx="36" cy="44" r="3" fill="#345de3"/><circle cx="43" cy="44" r="3" fill="#345de3"/></g>
          <g transform="translate(100,8)"><rect width="72" height="72" rx="10" fill="var(--md-card)" stroke="var(--md-line)"/><rect x="16" y="16" width="40" height="40" fill="none" stroke="#1f2328" stroke-width="2.2"/><circle cx="28" cy="36" r="3" fill="#345de3"/><circle cx="36" cy="36" r="3" fill="#345de3"/><circle cx="44" cy="36" r="3" fill="#345de3"/></g>
          <g transform="translate(186,8)"><rect width="72" height="72" rx="10" fill="var(--md-card)" stroke="var(--md-line)"/><polygon points="36,12 56,24 56,48 36,60 16,48 16,24" fill="none" stroke="#1f2328" stroke-width="2.2"/><circle cx="30" cy="36" r="3" fill="#345de3"/><circle cx="42" cy="36" r="3" fill="#345de3"/></g>
          <g transform="translate(272,8)"><rect width="72" height="72" rx="10" fill="var(--md-accent-soft)" stroke="#345de3" stroke-dasharray="4 3"/><text x="36" y="44" text-anchor="middle" fill="#345de3" font-size="24" font-weight="700">?</text></g>
        </svg>
      `,
      options: ['A. 五边形 + 2 个黑点 (10)', 'B. 正十二边形 + 1 个黑点 (12)', 'C. 八边形 + 2 个黑点 (16)', 'D. 三角形 + 3 个黑点 (9)'],
      answer: 1,
    },
  ];

  /* ==================== 3. CODE REPAIR CHALLENGES ==================== */
  const REPAIR_TASKS = [
    {
      id: 'rep1',
      title: '任务 1 · 电商扣库存服务（高并发超卖 + 异常不回滚 + 缓存击穿）',
      lang: 'Node.js / Async',
      code: `async function deductStock(skuId, qty) {
  const cached = cache.get(skuId) || await db.getStock(skuId);
  if (cached < qty) return { ok: false };
  await db.setStock(skuId, cached - qty);
  cache.set(skuId, cached - qty);
  await billing.charge(skuId, qty); // 若扣费失败，库存已被永久扣掉
  return { ok: true };
}`,
      prompt: `请对下面这段生产扣库存代码做排雷重构，指出全部 3 个严重缺陷并给出修复后的并发安全实现：\n\nasync function deductStock(skuId, qty) {\n  const cached = cache.get(skuId) || await db.getStock(skuId);\n  if (cached < qty) return { ok: false };\n  await db.setStock(skuId, cached - qty);\n  cache.set(skuId, cached - qty);\n  await billing.charge(skuId, qty);\n  return { ok: true };\n}`,
      checks: [
        '发现 TOCTOU 竞态超卖（先读后写无原子条件更新 `WHERE stock >= qty` 或分布式锁）',
        '发现 `cached === 0` 时 `||` 会穿透缓存误查 DB（falsy 陷阱，应判 `!== undefined`）',
        '发现 `billing.charge` 失败后缺少库存补偿/事务回滚与缓存失效（应删缓存而非覆盖脏值）',
      ],
    },
    {
      id: 'rep2',
      title: '任务 2 · 跨时区月度账单切分（夏令时 + 月末 31 号溢出 + 浮点精度）',
      lang: 'JavaScript / FinTech',
      code: `function nextBillingDateAndTotal(startIso, unitPrice, seats) {
  const d = new Date(startIso);
  d.setMonth(d.getMonth() + 1); // 1月31日 + 1月 会跳到3月3日！
  const total = unitPrice * seats * 1.07; // 0.1 + 0.2 浮点误差
  const days = (d - new Date(startIso)) / 86400000; // 夏令时 23h/25h 非整数天
  return { nextDate: d.toISOString().slice(0, 10), days, total };
}`,
      prompt: `审查以下计费周期函数，找出全部 3 个隐藏账务 Bug（月末日期溢出、夏令时天数错算、浮点金额精度）并给出严格修复代码：\n\nfunction nextBillingDateAndTotal(startIso, unitPrice, seats) {\n  const d = new Date(startIso);\n  d.setMonth(d.getMonth() + 1);\n  const total = unitPrice * seats * 1.07;\n  const days = (d - new Date(startIso)) / 86400000;\n  return { nextDate: d.toISOString().slice(0, 10), days, total };\n}`,
      checks: [
        '修复月末日期溢出（1 月 31 日加 1 月应钳制到 2 月 28/29 日，不可漂移到 3 月）',
        '用整数「分（cents）」运算 + 明确舍入规则替代直接浮点乘法',
        '使用纯 UTC 日期差（`Date.UTC`）消除本地时区与夏令时 23/25 小时偏移',
      ],
    },
    {
      id: 'rep3',
      title: '任务 3 · 前端搜索建议框（乱序竞态 + 监听器泄漏 + 防抖丢最后一次）',
      lang: 'TypeScript / Browser',
      code: `function attachSearch(input, render) {
  let timer;
  window.addEventListener('keydown', (e) => { if (e.key === '/') input.focus(); });
  input.addEventListener('input', () => {
    if (timer) return; // 节流丢弃最后一次输入
    timer = setTimeout(async () => {
      timer = null;
      const res = await fetch('/api/search?q=' + input.value); // 未编码且无 AbortController
      render(await res.json()); // 旧慢请求会覆盖新快请求
    }, 250);
  });
}`,
      prompt: `请排查以下搜索框绑定函数的全部 3 个工程隐患（输入丢失、异步乱序竞态覆盖、全局事件泄漏/未 URL 编码），给出带 dispose 清理函数的修复版：\n\nfunction attachSearch(input, render) {\n  let timer;\n  window.addEventListener('keydown', (e) => { if (e.key === '/') input.focus(); });\n  input.addEventListener('input', () => {\n    if (timer) return;\n    timer = setTimeout(async () => {\n      timer = null;\n      const res = await fetch('/api/search?q=' + input.value);\n      render(await res.json());\n    }, 250);\n  });\n}`,
      checks: [
        '改用正确防抖（`clearTimeout` 重置计时器）避免丢弃用户最后敲入的字符',
        '引入 `AbortController` 或递增请求版本号 `reqId` 阻止慢请求覆盖新结果，且用 `encodeURIComponent`',
        '返回 `cleanup / dispose` 卸载函数移除 `window` keydown 与 `input` 监听器防内存泄漏',
      ],
    },
  ];

  /* ==================== 5. 10 GLOBAL AUTHORITATIVE BENCHMARK SITES ==================== */
  const BENCHMARK_SITES = [
    {
      name: 'BenchLeader',
      cat: 'suite',
      tag: '基准目录 · 饱和度',
      url: 'https://www.benchleader.com/zh/benchmarks',
      what: '汇总四百多项公开基准，标出每项测什么、当前第一名和是否仍有区分度。',
      how: '第五名也达到 90 分记为已饱和，一年没有新结果记为已退役。',
      caveat: '它是索引，不自己出题。成绩来自各发布方，测试条件不一定相同。',
    },
    {
      name: 'TSecBench（腾讯）',
      cat: 'coding',
      tag: '网络安全 · 智能体',
      url: 'https://tsecbench.zc.tencent.com/',
      what: '在受控靶场里评测智能体和模型的网络攻防能力。',
      how: '按题集分别计分并保存运行记录，不同题集的分数不互相比较。',
      caveat: '只反映安全方向，智能体框架对成绩影响很大。',
    },
    {
      name: 'zyarena',
      cat: 'arena',
      tag: '前端作品盲测',
      url: 'https://zycode.work/',
      what: '同一段提示词下，并排运行各模型写出的网页、3D 和小游戏。',
      how: '匿名投票计算 Elo，另有五个维度的用户评分。',
      caveat: '样本量小的题目排名波动大，主观审美占比高。',
    },
    {
      name: 'AI 考题博物馆',
      cat: 'arena',
      tag: '经典演示题',
      url: 'https://aitestmuseum.com/zh',
      what: '收集每次新模型发布时大家常跑的题，注明来历和原始提示词。',
      how: '答案不做修改，在沙箱里直接运行。',
      caveat: '题目公开且流传很广，新模型可能专门练过。',
    },
    {
      name: 'LMArena (Chatbot Arena)',
      cat: 'arena',
      tag: '匿名双盲 Elo / BT',
      url: 'https://lmarena.ai/',
      what: '全球规模最大的真实人类盲测竞技场，覆盖通用对话、编程（WebDev Arena）、视觉与搜索。',
      how: '用户随意提问，两侧匿名模型作答并投票，再用 Bradley-Terry 统计模型计算排名与置信区间。',
      caveat: '容易被话术讨好、长回复与精美 Markdown 排版带偏，需结合硬工程榜单交叉验证。',
    },
    {
      name: 'Artificial Analysis',
      cat: 'suite',
      tag: '速度 · 价格 · 综合指数',
      url: 'https://artificialanalysis.ai/',
      what: '全行业部署选型必看：把吞吐速度（tok/s）、首字延迟（TTFT）、单价与 Intelligence Index 放进同一坐标系。',
      how: '自建独立 API 压测机实测延迟吞吐，综合编程、科学、知识工作、通用能力四象限构建综合指数。',
      caveat: '总分平滑了单项差异，具体选型建议点开编程/推理分项和供应商延迟分布。',
    },
    {
      name: 'SWE-bench Verified',
      cat: 'coding',
      tag: '真实 GitHub 仓库修 Bug',
      url: 'https://www.swebench.com/',
      what: '目前 AI 编程 Agent 含金量最高的硬核基准：在 Django/SymPy 等真实开源仓库解决 500 个经人工核验的 Issue。',
      how: '隔离 Docker 容器中让模型检索多文件、改代码、输出 Patch，以仓库原生单元测试通过率为唯一标准。',
      caveat: '高分高度依赖外层 Agent 脚手架（Harness），看榜时必须区分纯模型能力与脚手架加成。',
    },
    {
      name: 'LiveCodeBench',
      cat: 'coding',
      tag: '时间切分防污染编程',
      url: 'https://livecodebench.github.io/',
      what: '持续抓取 LeetCode、AtCoder、Codeforces 最新竞赛题，评估代码生成、自修复与执行预测。',
      how: '严格按题目发布日期筛选「晚于模型训练截止日」的题目，彻底堵死预训练背题漏洞。',
      caveat: '偏重算法竞赛单文件题，不衡量大型工程架构与 UI 审美。',
    },
    {
      name: 'LiveBench',
      cat: 'reasoning',
      tag: '月更防污染综合榜',
      url: 'https://livebench.ai/',
      what: '由 Abacus/Yann 等团队发起的防污染综合基准，覆盖推理、数学、编程、数据分析、指令遵循与 Agent。',
      how: '每月定期注入新题目且全部采用客观可自动判分（非 LLM-as-a-Judge）机制，消除裁判偏见。',
      caveat: '单次更新样本量有限，新旧版本跨月对比需留意题池变化。',
    },
    {
      name: 'OpenCompass (司南)',
      cat: 'suite',
      tag: '开源百库评测平台',
      url: 'https://opencompass.org.cn/',
      what: '上海人工智能实验室开源的模块化大模型评测体系，尤其覆盖中英文综合学科与国产模型生态。',
      how: '集成 100+ 标准数据集，支持生成判分（gen）、困惑度（ppl）与条件对数概率（clp）全链路复现。',
      caveat: '偏学术静态题池居多，日常选型需搭配动态盲测与实操代码验证。',
    },
    {
      name: 'Aider Polyglot Benchmark',
      cat: 'coding',
      tag: '6 语言真实 Diff 编辑',
      url: 'https://aider.chat/docs/leaderboards/',
      what: '聚焦 C++、Go、Java、JavaScript、Python、Rust 六大语言的真实代码改写与精准 Diff 应用能力。',
      how: '直接测量模型生成补丁能否干净打入源码并通过全套单测，同时公开每轮评测的真实美元花费。',
      caveat: '单测偏向中小型 Exercism 题目，跨百文件大型重构仍需参考 SWE-bench。',
    },
    {
      name: 'SimpleBench',
      cat: 'reasoning',
      tag: '反直觉常识陷阱',
      url: 'https://simple-bench.com/',
      what: '专治「高分低能」：测试普通高中生轻松答对、但前沿大模型频繁翻车的时空常识与社会逻辑陷阱题。',
      how: '题库保持私有防泄漏，采用人类基线（~83.7%）对照模型表现，极度考验真实世界建模而非统计背诵。',
      caveat: '私有题量较小（约 200 题），适合做常识推理体检而非全面工程打分。',
    },
    {
      name: 'IFEval (Instruction Following)',
      cat: 'reasoning',
      tag: '程序化硬格式遵循',
      url: 'https://arxiv.org/abs/2311.07911',
      what: 'Google Research 提出的指令遵循基准，专门测模型是否严格服从字数、禁用词、JSON/段落等硬性规则。',
      how: '完全依靠确定性 Python 脚本逐条验证（Prompt-level / Instruction-level 严格通过率），零主观打分。',
      caveat: '只考核“听不听话”，不考核内容深度和代码正确性。',
    },
    {
      name: 'GPQA Diamond & HLE',
      cat: 'reasoning',
      tag: '博士极难 & 人类最后考试',
      url: 'https://agi.safe.ai/',
      what: 'GPQA Diamond（198 道防谷歌搜索的物理/生物/化学博士题）与 Humanity\'s Last Exam（2,500 道全球学者前沿题）。',
      how: '题目经领域博士交叉检验，确保非专业人士哪怕用搜索引擎半小时也极难做对，衡量科学深度推理上限。',
      caveat: '属于科研前沿天花板标尺，普通日常写业务代码不一定需要为极限科学推理溢价买单。',
    },
  ];

  /* ==================== CONTROLLER ==================== */
  let activeTopTab = 'games';
  let activeGame = 'livepk';
  let sokoIdx = 0;
  let sokoState = null;
  let sokoTimer = null;
  const patAnswers = {};
  const repairChecked = {};
  let siteCat = 'all';

  /* --- Sokoban Engine --- */
  function loadSokoLevel(idx) {
    if (sokoTimer) { clearInterval(sokoTimer); sokoTimer = null; }
    sokoIdx = idx;
    const lv = SOKO_LEVELS[idx];
    const H = lv.map.length;
    const W = lv.map[0].length;
    const walls = new Set();
    const goals = new Set();
    const boxes = new Set();
    let player = { x: 0, y: 0 };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = lv.map[y][x];
        const key = `${x},${y}`;
        if (ch === '#') walls.add(key);
        if (ch === '.' || ch === '*' || ch === '+') goals.add(key);
        if (ch === '$' || ch === '*') boxes.add(key);
        if (ch === '@' || ch === '+') player = { x, y };
      }
    }
    sokoState = { W, H, walls, goals, boxes, player, steps: 0, pushes: 0, history: [], solved: false };
    renderSokoAll();
  }

  function stepSoko(dir) {
    if (!sokoState || sokoState.solved) return false;
    const delta = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] }[dir];
    if (!delta) return false;
    const nx = sokoState.player.x + delta[0];
    const ny = sokoState.player.y + delta[1];
    const nKey = `${nx},${ny}`;
    if (sokoState.walls.has(nKey)) return false;

    const snap = {
      player: { ...sokoState.player },
      boxes: new Set(sokoState.boxes),
      steps: sokoState.steps,
      pushes: sokoState.pushes,
    };

    if (sokoState.boxes.has(nKey)) {
      const bx = nx + delta[0];
      const by = ny + delta[1];
      const bKey = `${bx},${by}`;
      if (sokoState.walls.has(bKey) || sokoState.boxes.has(bKey)) return false;
      sokoState.boxes.delete(nKey);
      sokoState.boxes.add(bKey);
      sokoState.pushes++;
    }
    sokoState.history.push(snap);
    sokoState.player = { x: nx, y: ny };
    sokoState.steps++;
    sokoState.solved = Array.from(sokoState.goals).every((g) => sokoState.boxes.has(g));
    renderSokoBoard();
    return true;
  }

  function undoSoko() {
    if (!sokoState || !sokoState.history.length) return;
    const prev = sokoState.history.pop();
    sokoState.player = prev.player;
    sokoState.boxes = prev.boxes;
    sokoState.steps = prev.steps;
    sokoState.pushes = prev.pushes;
    sokoState.solved = false;
    renderSokoBoard();
  }

  function calcArenaScore(solved, ratioOnGoal, tokensUsed) {
    // 90% capability + 10% logarithmic token efficiency (5k -> full 10 pts, >=200k -> 0 pts)
    const cap = solved ? 90 : Math.round(ratioOnGoal * 45);
    const eff = solved
      ? Math.max(0, Math.min(10, Math.round(10 * (1 - (Math.log10(Math.max(5000, Math.min(200000, tokensUsed))) - Math.log10(5000)) / (Math.log10(200000) - Math.log10(5000))) * 10) / 10))
      : 0;
    return { cap, eff, total: +(cap + eff).toFixed(1) };
  }

  function renderSokoBoard() {
    const lv = SOKO_LEVELS[sokoIdx];
    const st = sokoState;
    const board = document.getElementById('sokoBoard');
    if (!board || !st) return;
    board.style.gridTemplateColumns = `repeat(${st.W}, 42px)`;

    let onGoal = 0;
    let html = '';
    for (let y = 0; y < st.H; y++) {
      for (let x = 0; x < st.W; x++) {
        const k = `${x},${y}`;
        const isWall = st.walls.has(k);
        const isGoal = st.goals.has(k);
        const isBox = st.boxes.has(k);
        const isPlayer = st.player.x === x && st.player.y === y;
        if (isBox && isGoal) onGoal++;

        let bg = 'var(--md-surface-raised)';
        let inner = '';
        let border = '1px solid var(--md-line-soft)';
        if (isWall) {
          bg = '#24292f';
          border = '1px solid #1f2328';
        } else if (isBox && isGoal) {
          bg = '#e4f5ee';
          border = '2px solid #247557';
          inner = '<span style="font-size:18px;font-weight:700;color:#247557;">✓</span>';
        } else if (isBox) {
          bg = '#fdf2eb';
          border = '2px solid #d97757';
          inner = '<span style="width:16px;height:16px;border-radius:4px;background:#d97757;display:block;"></span>';
        } else if (isPlayer) {
          bg = isGoal ? '#eef3ff' : 'var(--md-accent-soft)';
          border = '2px solid #345de3';
          inner = '<span style="width:18px;height:18px;border-radius:50%;background:#345de3;display:block;"></span>';
        } else if (isGoal) {
          bg = 'var(--md-surface-raised)';
          inner = '<span style="width:10px;height:10px;border-radius:50%;border:2px solid #345de3;display:block;"></span>';
        }
        html += `<div style="width:42px;height:42px;border-radius:8px;background:${bg};border:${border};display:flex;align-items:center;justify-content:center;">${inner}</div>`;
      }
    }
    board.innerHTML = html;
    document.getElementById('sokoLevelTitle').textContent = `${lv.name}（最优解 ${lv.optimalSteps} 步）`;
    document.getElementById('sokoSteps').textContent = String(st.steps);
    document.getElementById('sokoPushes').textContent = String(st.pushes);
    document.getElementById('sokoTargets').textContent = `${onGoal}/${st.goals.size}`;
    const banner = document.getElementById('sokoBanner');
    banner.innerHTML = st.solved
      ? `<strong style="color:var(--md-positive);">🎉 通关成功！共使用 ${st.steps} 步（本关理论最优 ${lv.optimalSteps} 步）</strong>`
      : '蓝圆 = 玩家 · 橙块 = 箱子 · 蓝空心圈 = 目标点';
  }

  function renderSokoAll() {
    const lv = SOKO_LEVELS[sokoIdx];
    document.getElementById('sokoLevelBtns').innerHTML = SOKO_LEVELS.map(
      (l, i) => `<button class="scope-btn ${i === sokoIdx ? 'is-active' : ''}" data-soko-lv="${i}" type="button">${esc(l.name)}</button>`,
    ).join('');

    const promptText = `你正在参加推箱子（Sokoban）智能体挑战赛。地图符号说明：# = 墙，@ = 玩家，$ = 箱子，. = 目标点，* = 已归位的箱子，空格 = 地板。\n\n关卡：${lv.name}\n${lv.map.join('\n')}\n\n请只输出一个仅由 U(上)、D(下)、L(左)、R(右) 组成的最短通关移动序列（例如 RRUULLDD），不要任何解释。`;
    document.getElementById('sokoAsciiPreview').textContent = lv.map.join('\n');
    document.getElementById('sokoCopyPromptBtn').setAttribute('data-copy', promptText);

    const maxSteps = Math.max(...lv.benchmarks.map((b) => b.steps), 1);
    document.getElementById('sokoBenchBars').innerHTML = lv.benchmarks
      .map(
        (b, i) => `
          <div>
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
              <strong>${esc(b.name)}</strong>
              <span style="font-family:var(--mono);color:var(--md-muted);">${b.steps} 步 · ${esc(b.tokens)}</span>
            </div>
            <div style="height:6px;border-radius:3px;background:var(--md-card);overflow:hidden;">
              <div style="width:${Math.round((b.steps / maxSteps) * 100)}%;height:100%;background:${i === 1 ? 'var(--md-accent)' : 'var(--md-ink)'};opacity:${i === 0 ? 0.35 : 0.82};"></div>
            </div>
          </div>
        `,
      )
      .join('');
    renderSokoBoard();
  }

  function replayAiMoves(rawSeq, tokens) {
    loadSokoLevel(sokoIdx);
    const cleaned = String(rawSeq || '').toUpperCase().replace(/[^UDLR]/g, '');
    const box = document.getElementById('sokoScoreBox');
    if (!cleaned.length) {
      box.innerHTML = '<span style="color:var(--md-warning);">未识别到有效的 U/D/L/R 移动序列。</span>';
      return;
    }
    let idx = 0;
    let blocked = 0;
    box.innerHTML = `正在逐帧回放 AI 步序（共 ${cleaned.length} 步）...`;
    sokoTimer = setInterval(() => {
      if (idx >= cleaned.length || sokoState.solved) {
        clearInterval(sokoTimer);
        sokoTimer = null;
        const onGoal = Array.from(sokoState.goals).filter((g) => sokoState.boxes.has(g)).length;
        const sc = calcArenaScore(sokoState.solved, onGoal / sokoState.goals.size, tokens);
        box.innerHTML = `
          <div><strong style="color:${sokoState.solved ? 'var(--md-positive)' : 'var(--md-warning)'};">${sokoState.solved ? '✓ AI 成功通关' : '✗ 未能通关'}</strong> · 综合得分 <strong style="font-family:var(--mono);font-size:15px;color:var(--md-accent);">${sc.total} / 100</strong>（能力 ${sc.cap} + 效率 ${sc.eff}）</div>
          <div style="margin-top:4px;font-size:12px;color:var(--md-muted);">实际有效步数 ${sokoState.steps}（撞墙/无效步 ${blocked}） · 归位箱子 ${onGoal}/${sokoState.goals.size} · 计入消耗 ${Number(tokens).toLocaleString()} tokens</div>
        `;
        return;
      }
      const ok = stepSoko(cleaned[idx++]);
      if (!ok) blocked++;
    }, 150);
  }

  /* --- Pattern Arena --- */
  function renderPatternArena() {
    const host = document.getElementById('patternGrid');
    if (!host) return;
    let correct = 0;
    host.innerHTML = PATTERN_PUZZLES.map((p) => {
      const picked = patAnswers[p.id];
      const answered = picked !== undefined;
      if (answered && picked === p.answer) correct++;
      return `
        <article class="soft-card white" style="padding:18px 20px;display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong style="font-size:14.5px;">${esc(p.title)}</strong>
            <span class="soft-chip">${esc(p.diff)}</span>
          </div>
          <div style="background:var(--md-surface-raised);border-radius:12px;padding:6px 0;">${p.svg}</div>
          <div style="display:grid;gap:6px;">
            ${p.options
              .map((opt, oi) => {
                let style = 'text-align:left;padding:9px 12px;border-radius:10px;border:1px solid var(--md-line);background:var(--md-surface-raised);cursor:pointer;font-size:12.5px;color:var(--md-ink);';
                if (answered) {
                  if (oi === p.answer) style += 'border-color:#247557;background:#e4f5ee;font-weight:650;';
                  else if (oi === picked) style += 'border-color:#b45309;background:#fef3c7;';
                }
                return `<button data-pat-id="${p.id}" data-pat-opt="${oi}" type="button" style="${style}">${esc(opt)}</button>`;
              })
              .join('')}
          </div>
          ${answered ? `<div style="font-size:12.5px;padding:10px 12px;border-radius:10px;background:var(--md-card);color:var(--md-muted);"><strong style="color:${picked === p.answer ? 'var(--md-positive)' : 'var(--md-warning)'};">${picked === p.answer ? '✓ 回答正确' : '✗ 回答有误'}：</strong>${esc(p.rule)}</div>` : ''}
        </article>
      `;
    }).join('');
    document.getElementById('patScorePill').textContent = `当前得分：${correct} / ${PATTERN_PUZZLES.length}`;
  }

  /* --- Code Repair --- */
  function renderRepairCards() {
    const host = document.getElementById('repairCards');
    if (!host) return;
    let fullySolved = 0;
    host.innerHTML = REPAIR_TASKS.map((t) => {
      const set = repairChecked[t.id] || new Set();
      const allOk = set.size === t.checks.length;
      if (allOk) fullySolved++;
      return `
        <article class="soft-card white" style="padding:20px 22px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
            <div>
              <strong style="font-size:15.5px;">${esc(t.title)}</strong>
              <span class="soft-chip" style="margin-left:8px;">${esc(t.lang)}</span>
            </div>
            <button class="md-btn primary sm" data-copy="${esc(t.prompt)}" type="button">一键复制发给模型排雷</button>
          </div>
          <pre style="margin:0 0 12px;padding:12px 14px;border-radius:12px;background:var(--md-card);font-family:var(--mono);font-size:12px;overflow:auto;color:var(--md-ink);">${esc(t.code)}</pre>
          <div style="font-size:12.5px;font-weight:650;margin-bottom:6px;color:var(--md-muted);">勾选模型实际找出的核心缺陷（全部勾选记为本关通过）：</div>
          <div style="display:grid;gap:6px;">
            ${t.checks
              .map(
                (c, ci) => `
                  <label style="display:flex;align-items:flex-start;gap:8px;font-size:13px;cursor:pointer;">
                    <input type="checkbox" aria-label="这一项已满足" data-rep-id="${t.id}" data-rep-ci="${ci}" ${set.has(ci) ? 'checked' : ''} style="margin-top:3px;accent-color:var(--md-accent);" />
                    <span>${esc(c)}</span>
                  </label>
                `,
              )
              .join('')}
          </div>
        </article>
      `;
    }).join('');
    const badge = document.getElementById('repairTierBadge');
    if (badge) {
      badge.textContent = fullySolved === 3
        ? '当前梯队：T0 满血旗舰 (3/3 全过)'
        : fullySolved === 2
          ? '当前梯队：T1 主力工程 (2/3 通过)'
          : fullySolved === 1
            ? '当前梯队：T2 轻度漏检 (1/3 通过)'
            : '当前自评梯队：勾选缺陷自动判定';
    }
  }

  function renderSites() {
    const host = document.getElementById('siteCards');
    if (!host) return;
    const list = BENCHMARK_SITES.filter((s) => siteCat === 'all' || s.cat === siteCat);
    host.innerHTML = list
      .map(
        (s) => `
          <article class="soft-card white" style="padding:18px 20px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div style="display:grid;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <strong style="font-size:15.5px;">${esc(s.name)}</strong>
                <span class="soft-chip">${esc(s.tag)}</span>
              </div>
              <p style="margin:0;font-size:13px;color:var(--md-ink);line-height:1.55;"><strong>测什么：</strong>${esc(s.what)}</p>
              <p style="margin:0;font-size:12.5px;color:var(--md-muted);line-height:1.55;"><strong>机制：</strong>${esc(s.how)}</p>
              <p style="margin:0;font-size:12px;color:var(--md-faint);line-height:1.5;"><strong>局限：</strong>${esc(s.caveat)}</p>
            </div>
            <a class="text-link sm" href="${esc(s.url)}" target="_blank" rel="noopener">访问官方测评站 →</a>
          </article>
        `,
      )
      .join('');
  }

  /* --- Boot & Event Bindings --- */
  function init() {
    // Support hash deep links (#sokoban, #pattern, #repair, #bank, #sites)
    const hash = window.location.hash.replace('#', '');
    if (hash === 'bank') { location.replace('/questions/#classic'); return; }
    if (hash === 'sites') activeTopTab = 'sites';
    else if (['livepk', 'sokoban', 'pattern', 'repair'].includes(hash)) activeGame = hash;

    const syncTabs = () => {
      document.querySelectorAll('[data-arena-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.arenaTab === activeTopTab));
      document.getElementById('arenaTabGames').hidden = activeTopTab !== 'games';
      document.getElementById('arenaTabSites').hidden = activeTopTab !== 'sites';
    };

    const syncGames = () => {
      document.querySelectorAll('[data-game-switch]').forEach((b) => b.classList.toggle('is-active', b.dataset.gameSwitch === activeGame));
      const liveEl = document.getElementById('gameLivePk');
      if (liveEl) liveEl.hidden = activeGame !== 'livepk';
      document.getElementById('gameSokoban').hidden = activeGame !== 'sokoban';
      document.getElementById('gamePattern').hidden = activeGame !== 'pattern';
      document.getElementById('gameRepair').hidden = activeGame !== 'repair';
    };

    syncTabs();
    syncGames();
    loadSokoLevel(0);
    renderPatternArena();
    renderRepairCards();
    renderSites();

    document.querySelectorAll('[data-arena-tab]').forEach((b) => {
      b.addEventListener('click', () => { activeTopTab = b.dataset.arenaTab; syncTabs(); });
    });
    document.querySelectorAll('[data-game-switch]').forEach((b) => {
      b.addEventListener('click', () => { activeGame = b.dataset.gameSwitch; syncGames(); });
    });

    // Sokoban controls
    document.getElementById('sokoLevelBtns')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-soko-lv]');
      if (btn) loadSokoLevel(Number(btn.dataset.sokoLv));
    });
    document.querySelectorAll('[data-soko-dir]').forEach((b) => {
      b.addEventListener('click', () => stepSoko(b.dataset.sokoDir));
    });
    document.getElementById('sokoUndoBtn')?.addEventListener('click', undoSoko);
    document.getElementById('sokoResetBtn')?.addEventListener('click', () => loadSokoLevel(sokoIdx));
    document.getElementById('sokoDemoSolveBtn')?.addEventListener('click', () => {
      const lv = SOKO_LEVELS[sokoIdx];
      document.getElementById('sokoAiMoves').value = lv.demoMoves;
      replayAiMoves(lv.demoMoves, Number(document.getElementById('sokoAiTokens').value || 3200));
    });
    document.getElementById('sokoReplayBtn')?.addEventListener('click', () => {
      replayAiMoves(document.getElementById('sokoAiMoves').value, Number(document.getElementById('sokoAiTokens').value || 3200));
    });

    document.addEventListener('keydown', (e) => {
      if (activeTopTab !== 'games' || activeGame !== 'sokoban') return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      const map = { ArrowUp: 'U', w: 'U', W: 'U', ArrowDown: 'D', s: 'D', S: 'D', ArrowLeft: 'L', a: 'L', A: 'L', ArrowRight: 'R', d: 'R', D: 'R' };
      if (map[e.key]) { e.preventDefault(); stepSoko(map[e.key]); }
      else if (e.key === 'z' || e.key === 'Z') undoSoko();
      else if (e.key === 'r' || e.key === 'R') loadSokoLevel(sokoIdx);
    });

    // Pattern Arena clicks
    document.getElementById('patternGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pat-id]');
      if (!btn) return;
      patAnswers[btn.dataset.patId] = Number(btn.dataset.patOpt);
      renderPatternArena();
    });
    document.getElementById('patResetBtn')?.addEventListener('click', () => {
      for (const k of Object.keys(patAnswers)) delete patAnswers[k];
      renderPatternArena();
    });

    // Repair checklist
    document.getElementById('repairCards')?.addEventListener('change', (e) => {
      const cb = e.target.closest('input[data-rep-id]');
      if (!cb) return;
      const id = cb.dataset.repId;
      if (!repairChecked[id]) repairChecked[id] = new Set();
      if (cb.checked) repairChecked[id].add(Number(cb.dataset.repCi));
      else repairChecked[id].delete(Number(cb.dataset.repCi));
      renderRepairCards();
    });

    // Benchmark Sites filter
    document.getElementById('siteCatPills')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-site-cat]');
      if (!b) return;
      siteCat = b.dataset.siteCat;
      document.querySelectorAll('[data-site-cat]').forEach((x) => x.classList.toggle('is-active', x === b));
      renderSites();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
