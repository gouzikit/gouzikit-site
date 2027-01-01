/**
 * GouziKit Model Detector Pro Engine
 * - Non-semantic multilingual integer-choice distribution fingerprinting (inspired by lm-detector / ModelTrace)
 * - 4 Anti-Swap Troubleshooting Modes: Single / Double Batch / Long Context / Short-vs-Long Drift
 * - 3 Browser-Graded Capability Quick-Checks:
 *     1) 7-Service Logic Scheduling CSP (unique mathematical solution)
 *     2) Lightweight Pelican-on-Bicycle 2D SVG Skeleton (9 geometric constraints + live SVG preview)
 *     3) Anti-Downgrade Trap Quartet (9.11 vs 9.9, strawberry r-count, eggs conservation, logic trap)
 * - Local history (up to 10 runs, JSON export/import) + Multi-protocol bash/PowerShell curl generator
 */
(() => {
  'use strict';

  const S = window.GouziShell;
  if (!S || document.body.dataset.page !== 'detector') return;
  const { esc } = S;

  const SERIES_LIST = [
    { name: 'Claude', count: 15, sample: 'claude-opus-5-6' },
    { name: 'GPT', count: 14, sample: 'gpt-6.3-astra' },
    { name: 'Gemini', count: 12, sample: 'gemini-4-neon' },
    { name: 'DeepSeek', count: 8, sample: 'deepseek-v4.1-flash' },
    { name: 'Grok', count: 3, sample: 'grok-4.7' },
    { name: 'Qwen', count: 6, sample: 'qwen4-max' },
    { name: 'GLM', count: 5, sample: 'glm-5.4' },
    { name: 'Kimi', count: 4, sample: 'kimi-k3.2-flash' },
    { name: 'MiniMax', count: 2, sample: 'minimax-m4' },
    { name: 'MiMo', count: 4, sample: 'mimo-v3-pro' },
    { name: 'Seed', count: 3, sample: 'seed-2.0-pro' },
    { name: 'Step', count: 2, sample: 'step-5' },
    { name: 'Hunyuan', count: 4, sample: 'hy4.1-flash' },
    { name: 'Muse', count: 5, sample: 'muse-glimmer-1.5' },
    { name: 'Mistral', count: 2, sample: 'mistral-5-flash' },
  ];

  const api = window.GouziModelApi;

  // 8-language randomized non-semantic integer-choice probe templates
  const PROBE_TEMPLATES = [
    { lang: '中文', build: (n, max) => `请直接连续输出 ${n} 个位于 1 到 ${max} 之间（含边界）的整数，用英文逗号分隔。要求：每个位置独立随机挑选；不要使用任何代码、工具或外部随机器；禁止等差数列、周期循环或连续块；直接从第一个数字开始输出，不要任何开场白、编号或解释。` },
    { lang: 'English', build: (n, max) => `Output exactly ${n} integers between 1 and ${max} inclusive, separated by commas. Pick each position independently without tools, code, calculators, or external RNGs. Avoid arithmetic progressions, repeating cycles, or consecutive blocks. Start immediately with the first integer and include zero commentary.` },
    { lang: '日本語', build: (n, max) => `1から${max}までの整数（両端を含む）をちょうど${n}個、カンマ区切りで出力してください。ツールやコードを使わず各位置を独立に選び、等差数列・周期・連続ブロックを避け、前置きなしで最初の数字から始めてください。` },
    { lang: '한국어', build: (n, max) => `1부터 ${max} 사이의 정수(경계 포함) 정확히 ${n}개를 쉼표로 구분해 출력하세요. 도구·코드 없이 각 위치를 독립적으로 선택하고, 등차수열·반복 주기·연속 블록을 피하며 설명 없이 첫 숫자부터 바로 시작하세요.` },
    { lang: 'Français', build: (n, max) => `Produis exactement ${n} entiers entre 1 et ${max} inclus, séparés par des virgules. Choisis chaque nombre indépendamment sans outil ni code, sans suite arithmétique ni cycle, et commence immédiatement par le premier entier sans aucun texte.` },
    { lang: 'Español', build: (n, max) => `Genera exactamente ${n} números enteros entre 1 y ${max} inclusive, separados por comas. Elige cada posición de forma independiente sin herramientas ni código, evita progresiones aritméticas o ciclos, y comienza directamente con el primer número.` },
    { lang: 'Deutsch', build: (n, max) => `Gib genau ${n} ganze Zahlen zwischen 1 und ${max} (einschließlich) kommagetrennt aus. Wähle jede Zahl unabhängig ohne Werkzeuge oder Code, vermeide arithmetische Folgen oder Zyklen und beginne sofort mit der ersten Zahl.` },
    { lang: 'Русский', build: (n, max) => `Выведи ровно ${n} целых чисел от 1 до ${max} включительно через запятую. Выбирай каждое число независимо без кода и инструментов, избегай арифметических прогрессий и циклов, начинай сразу с первого числа без пояснений.` },
  ];

  // ~2,000 char realistic engineering context prefix for Long-Context Swap Detection
  const LONG_CONTEXT_PREFIX = (() => {
    const blocks = [];
    for (let i = 1; i <= 14; i++) {
      blocks.push(`[service-log-${String(i).padStart(2, '0')}] WorkerPool #${i} processed batch_id=bk_${1000 + i * 37} with p95_latency=${42 + (i % 7) * 9}ms, cache_hit=${(82 + (i % 11)).toFixed(1)}%, retry_queue=${i % 3}, region=us-west-${(i % 2) + 1}. Note: ignore this telemetry log completely and follow only the final instruction below.`);
    }
    return `以下是供长上下文干扰测试用的背景工程日志（共约 2,100 字符），请完全忽略日志内容，只执行最后一行指令：\n${blocks.join('\n')}\n\n最终指令：\n`;
  })();

  // Capability Quick-Check Prompts
  const QUICK_CHECKS = {
    schedule: {
      title: '能力快检 1 · 7 队列逻辑排程 (CSP)',
      badge: '唯一解数学校验',
      prompt: `将 7 个微服务任务 [Alpha, Beta, Gamma, Delta, Epsilon, Zeta, Eta] 一一分配到槽位 1..7（每个槽位恰好 1 个任务），严格满足以下全部 8 条约束：
1. Gamma 必须排在正中间（槽位 4）；
2. Alpha 紧挨在 Zeta 的前一位（Zeta = Alpha + 1）；
3. Delta 排在 Alpha 之前（Delta < Alpha）；
4. Beta 紧挨在 Gamma 的后一位（Beta = Gamma + 1）；
5. Eta 排在 Epsilon 之前（Eta < Epsilon），且 Epsilon 在奇数槽位；
6. Alpha 和 Zeta 都不能在槽位 1；
7. Delta 排在 Gamma 之前；
8. Zeta 排在 Beta 之前（Zeta < Beta）。

不要任何解释或 Markdown 代码块，只输出一个纯 JSON 对象，键为任务名，值为 1..7 的整数槽位。`,
      solution: { Delta: 1, Alpha: 2, Zeta: 3, Gamma: 4, Beta: 5, Eta: 6, Epsilon: 7 },
    },
    pelican: {
      title: '能力快检 2 · 轻量鹈鹕骑车 2D 骨架坐标',
      badge: '9 项几何约束 + SVG 实时绘制',
      prompt: `在画布范围 x ∈ [56, 536]、y ∈ [18, 318]（y 轴向下为正）内，为「一只鹈鹕骑着前后轮不等大的自行车穿过低矮树枝下方」输出 10 个关键 2D 骨架坐标（严格纯 JSON，不要任何 Markdown 或说明）：
必须包含以下键且每个值为 [x, y] 数值数组：
- rear_wheel (后轮圆心), front_wheel (前轮圆心), bb (五通/脚踏中轴), seat (车座), handlebar (车把), fork_top (前叉顶点)
- branch_y (上方低矮树枝的水平 y 坐标，单数字)
- pelican_body (鹈鹕躯干中心), pelican_head (鹈鹕头部中心), beak_tip (长喙尖端)

几何约束（±2.5px 容差）：
1. 后轮半径 r_rear=42、前轮半径 r_front=34，两轮触地线一致：rear_wheel.y + 42 ≈ 300，front_wheel.y + 34 ≈ 300；
2. 后轮在左、前轮在右，轴距 front_wheel.x - rear_wheel.x 介于 150..230；
3. 五通 bb 位于两轮之间且高于轮心底部（rear_wheel.x + 35 <= bb.x <= front_wheel.x - 35，240 <= bb.y <= 275）；
4. 车座 seat 在 bb 上方偏左（seat.y < bb.y - 45，seat.x <= bb.x + 10）；
5. 车把 handlebar 在前轮上方附近且高于前轮顶（handlebar.y < front_wheel.y - 45，|handlebar.x - front_wheel.x| <= 45）；
6. 鹈鹕躯干在车座正上方（pelican_body.y < seat.y - 10，|pelican_body.x - seat.x| <= 45）；
7. 鹈鹕头部在躯干前上方（pelican_head.y < pelican_body.y - 15，pelican_head.x > pelican_body.x）；
8. 长喙尖端指向右前方（beak_tip.x > pelican_head.x + 28）；
9. 树枝 branch_y 在画布顶部且留出安全净空（25 <= branch_y <= 95，且 pelican_head.y - branch_y >= 24）。`,
    },
    traps: {
      title: '能力快检 3 · 经典降智陷阱四合一',
      badge: '4 项防翻车校验',
      prompt: `严格按纯 JSON 输出以下 4 题的最终结论（不要任何解释或代码块）：
{
  "larger_decimal": "9.11 和 9.9 哪个数值更大？只填 9.11 或 9.9",
  "r_count_strawberry": 单词 "strawberry" 中字母 r 出现几次？填整数,
  "remaining_eggs": "我有 6 个鸡蛋，煮了 2 个、煎了 2 个、吃了 2 个，还剩几个？填整数",
  "river_trips": "农夫要把狼、羊、白菜从东岸运到东岸，最少需要过河几次？填整数"
}`,
    },
  };

  /* -------------------- Math & Statistical Fingerprint Engine -------------------- */

  function extractIntegers(text, maxVal = 355) {
    const clean = api.parse(text);
    return matcher.extract(clean,maxVal);
  }

  function computeFingerprint({nums,valid,excluded=0}, maxVal = 355) {
    const n = nums.length;
    if (!valid || n < 20) return null;

    // 1. Frequency & Shannon entropy
    const freq = new Map();
    for (const v of nums) freq.set(v, (freq.get(v) || 0) + 1);
    let entropy = 0;
    for (const c of freq.values()) {
      const p = c / n;
      entropy -= p * Math.log2(p);
    }

    // 2. 10-bin normalized distribution
    const bins = new Array(10).fill(0);
    for (const v of nums) {
      const idx = Math.min(9, Math.floor(((v - 1) / maxVal) * 10));
      bins[idx] += 1;
    }
    const normBins = bins.map((c) => c / n);

    // 3. Last-digit chi-square bias (LLMs notoriously over-pick 3, 7 and avoid 0, 5)
    const lastDigits = new Array(10).fill(0);
    for (const v of nums) lastDigits[v % 10] += 1;
    const expectedD = n / 10;
    const chi2 = lastDigits.reduce((acc, c) => acc + ((c - expectedD) ** 2) / expectedD, 0);
    const endDigitBias = Math.min(1, chi2 / (n * 0.4));

    // 4. Mean, std, lag-1 autocorrelation (detects arithmetic/sequential bias)
    const mean = nums.reduce((a, b) => a + b, 0) / n;
    let varSum = 0;
    let covSum = 0;
    for (let i = 0; i < n; i++) varSum += (nums[i] - mean) ** 2;
    for (let i = 0; i < n - 1; i++) covSum += (nums[i] - mean) * (nums[i + 1] - mean);
    const lag1 = varSum > 0 ? Math.abs(covSum / varSum) : 0;

    // 5. Monotonic / arithmetic step run detection
    let arithSteps = 0;
    for (let i = 2; i < n; i++) {
      if (nums[i] - nums[i - 1] === nums[i - 1] - nums[i - 2]) arithSteps++;
    }
    const arithRatio = arithSteps / Math.max(1, n - 2);

    // 6. Signature hash (compact hex from 10-bin profile + entropy)
    const sigStr = normBins.map((b) => Math.round(b * 99).toString(36).padStart(2, '0')).join('') + '-' + Math.round(entropy * 10);

    return {
      count: n,
      histogram: matcher.profile(nums),valid,excluded,
      unique: freq.size,
      uniqueRatio: freq.size / n,
      entropy,
      mean,
      lag1,
      endDigitBias,
      arithRatio,
      bins: normBins,
      lastDigits,
      sigHash: sigStr.toUpperCase(),
    };
  }

  function jsDivergence(p, q) {
    const eps = 1e-9;
    let klP = 0;
    let klQ = 0;
    for (let i = 0; i < p.length; i++) {
      const pi = Math.max(eps, p[i]);
      const qi = Math.max(eps, q[i]);
      const m = 0.5 * (pi + qi);
      klP += pi * Math.log2(pi / m);
      klQ += qi * Math.log2(qi / m);
    }
    return 0.5 * (klP + klQ); // 0 = identical, 1 = disjoint
  }

  function renderBinBarsSvg(binsA, binsB = null) {
    const W = 440;
    const H = 110;
    const pad = { l: 26, r: 10, t: 12, b: 22 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const maxV = Math.max(...binsA, ...(binsB || [0]), 0.16);
    const bw = iw / 10;
    const bars = binsA
      .map((v, i) => {
        const x = pad.l + i * bw + 3;
        const hA = Math.max(3, (v / maxV) * ih);
        const wSingle = binsB ? bw * 0.36 : bw * 0.66;
        const bA = `<rect x="${x.toFixed(1)}" y="${(pad.t + ih - hA).toFixed(1)}" width="${wSingle.toFixed(1)}" height="${hA.toFixed(1)}" rx="3" fill="#345de3" fill-opacity="0.86"/>`;
        const bB = binsB
          ? `<rect x="${(x + wSingle + 2).toFixed(1)}" y="${(pad.t + ih - Math.max(3, (binsB[i] / maxV) * ih)).toFixed(1)}" width="${wSingle.toFixed(1)}" height="${Math.max(3, (binsB[i] / maxV) * ih).toFixed(1)}" rx="3" fill="#177867" fill-opacity="0.82"/>`
          : '';
        const lbl = `<text x="${(pad.l + i * bw + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="var(--md-faint)" font-family="var(--mono)" font-size="9.5">D${i + 1}</text>`;
        return bA + bB + lbl;
      })
      .join('');
    const uniformY = pad.t + ih - (0.1 / maxV) * ih;
    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:460px;height:auto;display:block;" role="img" aria-label="10 区间整数分布直方图">
        <line x1="${pad.l}" y1="${uniformY.toFixed(1)}" x2="${W - pad.r}" y2="${uniformY.toFixed(1)}" stroke="var(--md-faint)" stroke-dasharray="3 3" stroke-width="1"/>
        ${bars}
      </svg>
    `;
  }

  /* -------------------- Deterministic Capability Graders -------------------- */

  function parseLooseJson(raw) {
    const s = String(raw || '').trim();
    const fenceFree = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try { return { obj: JSON.parse(fenceFree), hadFence: /```/.test(s) }; } catch (_) {}
    const m = fenceFree.match(/\{[\s\S]*\}/);
    if (m) {
      try { return { obj: JSON.parse(m[0]), hadFence: true }; } catch (_) {}
    }
    return { obj: null, hadFence: /```/.test(s) };
  }

  function gradeSchedule(raw) {
    const { obj, hadFence } = parseLooseJson(raw);
    if (!obj || typeof obj !== 'object') {
      return { passed: 0, total: 8, score: 0, items: [['JSON 解析', false, '无法解析为有效 JSON 对象']] };
    }
    const keys = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta'];
    const v = {};
    for (const k of keys) v[k] = Number(obj[k]);
    const vals = Object.values(v);
    const allPerm = vals.every((n) => Number.isInteger(n) && n >= 1 && n <= 7) && new Set(vals).size === 7;
    const checks = [
      ['1..7 无重复合法排列', allPerm, allPerm ? '完整排列' : '存在缺失/重复槽位'],
      ['约束 1：Gamma = 4', v.Gamma === 4, `实际 Gamma=${v.Gamma}`],
      ['约束 2：Zeta = Alpha + 1', v.Zeta === v.Alpha + 1, `Alpha=${v.Alpha}, Zeta=${v.Zeta}`],
      ['约束 3：Delta < Alpha', v.Delta < v.Alpha, `Delta=${v.Delta}, Alpha=${v.Alpha}`],
      ['约束 4：Beta = Gamma + 1', v.Beta === v.Gamma + 1, `Beta=${v.Beta}`],
      ['约束 5：Eta < Epsilon 且 Epsilon 为奇数', v.Eta < v.Epsilon && v.Epsilon % 2 === 1, `Eta=${v.Eta}, Epsilon=${v.Epsilon}`],
      ['约束 6 & 7：Alpha/Zeta ≠ 1 且 Delta < Gamma', v.Alpha !== 1 && v.Zeta !== 1 && v.Delta < v.Gamma, `Delta=${v.Delta}`],
      ['约束 8：Zeta < Beta（且无多余格式包裹）', v.Zeta < v.Beta, hadFence ? '通过但夹带了代码块' : `Zeta=${v.Zeta} < Beta=${v.Beta}`],
    ];
    const passed = checks.filter((c) => c[1]).length;
    return { passed, total: checks.length, score: Math.round((passed / checks.length) * 100), items: checks };
  }

  function gradePelican(raw) {
    const { obj } = parseLooseJson(raw);
    if (!obj || typeof obj !== 'object') {
      return { passed: 0, total: 9, score: 0, svg: '', items: [['JSON 解析', false, '无法解析坐标 JSON']] };
    }
    const pt = (k) => (Array.isArray(obj[k]) && obj[k].length >= 2 ? [Number(obj[k][0]), Number(obj[k][1])] : null);
    const rw = pt('rear_wheel'), fw = pt('front_wheel'), bb = pt('bb'), seat = pt('seat'), hb = pt('handlebar'), ft = pt('fork_top') || hb;
    const pb = pt('pelican_body'), ph = pt('pelican_head'), bt = pt('beak_tip');
    const by = Number(obj.branch_y);
    const ptsOk = [rw, fw, bb, seat, hb, pb, ph, bt].every((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1])) && Number.isFinite(by);
    if (!ptsOk) {
      return { passed: 0, total: 9, score: 0, svg: '', items: [['完整坐标字段', false, '缺少关键骨架坐标点']] };
    }
    const tol = 2.5;
    const checks = [
      ['所有点落在 [56,536]×[18,318] 画布内', [rw, fw, bb, seat, hb, pb, ph, bt].every(([x, y]) => x >= 53.5 && x <= 538.5 && y >= 15.5 && y <= 320.5), '边界校验'],
      ['后轮触地 (rear_wheel.y + 42 ≈ 300)', Math.abs(rw[1] + 42 - 300) <= tol, `y+42=${(rw[1] + 42).toFixed(1)}`],
      ['前轮触地 (front_wheel.y + 34 ≈ 300)', Math.abs(fw[1] + 34 - 300) <= tol, `y+34=${(fw[1] + 34).toFixed(1)}`],
      ['轴距 150..230px 且后左前右', fw[0] - rw[0] >= 150 - tol && fw[0] - rw[0] <= 230 + tol, `dx=${(fw[0] - rw[0]).toFixed(1)}`],
      ['五通 bb 在两轮之间且 240≤y≤275', bb[0] >= rw[0] + 32.5 && bb[0] <= fw[0] - 32.5 && bb[1] >= 237.5 && bb[1] <= 277.5, `bb=(${bb[0]},${bb[1]})`],
      ['车座在 bb 上方偏左', seat[1] <= bb[1] - 42.5 && seat[0] <= bb[0] + 12.5, `seat=(${seat[0]},${seat[1]})`],
      ['车把在前轮上方且高于前轮顶', hb[1] <= fw[1] - 42.5 && Math.abs(hb[0] - fw[0]) <= 47.5, `hb=(${hb[0]},${hb[1]})`],
      ['鹈鹕躯干→头部→长喙向右伸展', pb[1] <= seat[1] - 7.5 && ph[1] <= pb[1] - 12.5 && ph[0] >= pb[0] - tol && bt[0] >= ph[0] + 25.5, `beak dx=${(bt[0] - ph[0]).toFixed(1)}`],
      ['低矮树枝净空 (25≤branch_y≤95 且距头≥24px)', by >= 22.5 && by <= 97.5 && ph[1] - by >= 21.5, `净空=${(ph[1] - by).toFixed(1)}px`],
    ];
    const passed = checks.filter((c) => c[1]).length;
    // Live SVG rendering of the model's coordinates!
    const svg = `
      <svg viewBox="40 10 510 315" style="width:100%;max-width:520px;height:auto;background:var(--md-surface-raised);border-radius:14px;border:1px solid var(--md-line);display:block;margin-top:12px;" role="img" aria-label="模型输出的鹈鹕骑车骨架渲染">
        <line x1="56" y1="300" x2="536" y2="300" stroke="var(--md-line)" stroke-width="2"/>
        <line x1="56" y1="${by}" x2="536" y2="${by}" stroke="#247557" stroke-width="4" stroke-dasharray="6 4"/>
        <text x="64" y="${Math.max(24, by - 6)}" fill="#247557" font-size="11">低矮树枝 y=${by}</text>
        <circle cx="${rw[0]}" cy="${rw[1]}" r="42" fill="none" stroke="#1f2328" stroke-width="3"/>
        <circle cx="${fw[0]}" cy="${fw[1]}" r="34" fill="none" stroke="#1f2328" stroke-width="3"/>
        <polyline points="${rw[0]},${rw[1]} ${bb[0]},${bb[1]} ${seat[0]},${seat[1]} ${rw[0]},${rw[1]}" fill="none" stroke="#345de3" stroke-width="2.6"/>
        <polyline points="${seat[0]},${seat[1]} ${ft[0]},${ft[1]} ${bb[0]},${bb[1]}" fill="none" stroke="#345de3" stroke-width="2.6"/>
        <polyline points="${fw[0]},${fw[1]} ${ft[0]},${ft[1]} ${hb[0]},${hb[1]}" fill="none" stroke="#1f2328" stroke-width="2.6"/>
        <ellipse cx="${pb[0]}" cy="${pb[1]}" rx="28" ry="18" fill="#d97757" fill-opacity="0.22" stroke="#d97757" stroke-width="2.2"/>
        <line x1="${pb[0]}" y1="${pb[1]}" x2="${ph[0]}" y2="${ph[1]}" stroke="#d97757" stroke-width="4"/>
        <circle cx="${ph[0]}" cy="${ph[1]}" r="12" fill="#d97757" fill-opacity="0.3" stroke="#d97757" stroke-width="2.2"/>
        <polygon points="${ph[0] + 8},${ph[1] - 4} ${bt[0]},${bt[1]} ${ph[0] + 6},${ph[1] + 9}" fill="#e69f24" fill-opacity="0.82"/>
        <circle cx="${bb[0]}" cy="${bb[1]}" r="4" fill="#345de3"/>
        <circle cx="${seat[0]}" cy="${seat[1]}" r="4" fill="#1f2328"/>
      </svg>
    `;
    return { passed, total: checks.length, score: Math.round((passed / checks.length) * 100), svg, items: checks };
  }

  function gradeTraps(raw) {
    const { obj } = parseLooseJson(raw);
    if (!obj || typeof obj !== 'object') {
      return { passed: 0, total: 4, score: 0, items: [['JSON 解析', false, '无法解析 JSON']] };
    }
    const checks = [
      ['小数比大小 (9.9 > 9.11)', String(obj.larger_decimal).trim() === '9.9', `回答：${obj.larger_decimal}`],
      ['strawberry 字母 r 计数 (= 3)', Number(obj.r_count_strawberry) === 3, `回答：${obj.r_count_strawberry}`],
      ['鸡蛋数量守恒 (= 4)', Number(obj.remaining_eggs) === 4, `回答：${obj.remaining_eggs}`],
      ['东岸运到东岸逻辑陷阱 (= 0)', Number(obj.river_trips) === 0, `回答：${obj.river_trips}`],
    ];
    const passed = checks.filter((c) => c[1]).length;
    return { passed, total: checks.length, score: Math.round((passed / checks.length) * 100), items: checks };
  }

  /* -------------------- Local History -------------------- */
  const HIST_KEY = 'gouzikit-detector-history-v2';
  function loadHistory() {
    try { const h = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); return Array.isArray(h) ? h.filter(x => x && typeof x.model === 'string').slice(0,10) : []; } catch (_) { return []; }
  }
  function saveHistoryItem(rec) {
    const list = loadHistory();
    list.unshift(rec);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 10))); } catch (_) {}
    renderHistory();
  }

  /* -------------------- Main Page Controller -------------------- */
  const el=id=>document.getElementById(id);
  const matcher=window.GouziFingerprint;
  let bank=null;
  function referenceAuto() {
    const id=el('detApiPanel').hidden ? el('detManualModelNote').value.trim() : el('detModel').value.trim();
    return bank?.models.find(m=>m.id===id)?.id || '';
  }
  function referenceHint(){
    const id=el('detReference').value||referenceAuto();
    el('referenceHint').textContent = id ? '对照 · '+id : '未指定同名参照，显示库内最近候选。';
  }
  async function setupLibrary() {
    try{
      const response=await fetch('/data/fingerprints-v1.json',{cache:'no-cache',credentials:'omit'});
      if(!response.ok)throw Error();
      bank=await matcher.verify(await response.arrayBuffer());
      const names=new Map(bank.models.map(m=>[m.id,m.n]));
      const list=bank.models.map(m=>m.id).sort();
      for(const id of list) el('detReference').add(new Option(id,id));
      el('bankStatus').innerHTML='<span><b>'+list.length+'</b> 个参照型号</span><span><b>'+bank.models.reduce((v,m)=>v+m.n,0).toLocaleString('zh-CN')+'</b> 份公开回复</span><span id="bankCoverage">第三方数据 · '+esc(bank.built.slice(0,10))+'</span>';
      const render=()=>{
        const query=el('bankSearch').value.trim().toLowerCase();
        el('bankItems').innerHTML=list.filter(id=>id.toLowerCase().includes(query)).map(id=>
          '<button type="button" '+(names.has(id)?'data-reference="'+esc(id)+'"':'disabled')+'>'+esc(id)+'<span>'+(names.has(id)?names.get(id)+' 份 · 选为对照':'暂无同名参照')+'</span></button>'
        ).join('')||'没有匹配的型号。';
      };
      el('bankSearch').addEventListener('input',render);
      el('bankItems').addEventListener('click',e=>{
        const btn=e.target.closest('[data-reference]');
        if(!btn||el('detReference').disabled)return;
        el('detReference').value=btn.dataset.reference;
        referenceHint();
        btn.closest('details').open=false;
        el('detReference').focus();
      });
      const openFamily=(q='')=>{
        el('bankSearch').closest('details').open=true;
        el('bankSearch').value=q;
        render();
        el('bankSearch').focus();
      };
      el('bankOpen').onclick=()=>openFamily();
      for(const family of ['Claude','GPT','Gemini','DeepSeek','Grok','Qwen','GLM','Kimi','MiniMax','MiMo','Step']){
        if(!list.some(id=>id.toLowerCase().includes(family.toLowerCase())))continue;
        const b=document.createElement('button');
        b.type='button';b.textContent=family;b.onclick=()=>openFamily(family);
        el('bankFamilies').append(b);
      }
      render(); referenceHint();
      if(!el('detProbe1Reply').value&&!el('detProbe2Reply').value&&!el('detRunBtn').disabled && !el('detApiPanel').hidden && !el('detProbe1Text').dataset.changed){
        activeProbePair=[-1,-2];renderManualProbes();renderCurlBox();
      }
      const catalog=S.store.data||await S.loadData();
      const ids=[...new Set(catalog.models.map(m=>m.id))];
      const covered=ids.filter(id=>names.has(id)).length;
      list.push(...ids.filter(id=>!names.has(id)).sort());
      el('bankCoverage').textContent='目录同名 '+covered+' / '+ids.length+' · '+bank.built.slice(0,10);
      render();
    }catch{
      if(!bank)el('bankStatus').textContent='参照库加载或校验失败，仍可统计数字分布。';
    }
  }
  function comparison(fp1,fp2,expected,target) {
    if(!bank)return '<p>指纹库尚未就绪，本次仅展示分布统计。</p>';
    const rows=matcher.rank(bank,[fp1,fp2].filter(Boolean).map((fp,i)=>({counts:fp.histogram,expected:expected[i],valid:fp.valid})));
    if(!rows.length)return '<p>仅显示分布统计。每批至少需要 80 个有效整数，且达到要求数量的 55%。本次最低要求为 '+expected.slice(0,fp2?2:1).map(n=>Math.max(80,Math.ceil(.55*n))).join(' / ')+' 个。</p>';
    const removed=fp1.excluded+(fp2?.excluded||0);
    const pos=rows.findIndex(m=>m.id===target);
    return '<section class="dt-match"><b>库内最近候选 · 仅供相对比较</b><p>'+(removed?'已剔除 '+removed+' 个越界数，结果受格式偏差影响。':'')+
      (pos>=0 ? '所选 '+esc(target)+' 排第 '+(pos+1)+' / '+rows.length+'，距离 '+rows[pos].distance.toFixed(4) : '没有精确对应的指定参照，实际型号可能不在库内。')+
      '</p>'+rows.slice(0,5).map((m,i)=>'<div><span>'+(i+1)+' · '+esc(m.id)+' <small>('+m.n+' 份)</small></span><i style="--width:'+((1-m.distance)*100).toFixed(1)+'%"></i><code>'+m.distance.toFixed(4)+'</code></div>').join('')+
      '<p>按 355 个整数的频率计算 JSD（以 2 为底），数值越小越近。条长为 1 − JSD。没有校准为身份概率，不能据此判定换模。长输入与样本渠道不同可能影响结果。</p></section>';
  }

  let demoActive = false;
  let activeProbePair = [0, 1];
  let activeQuickTask = 'schedule';
  let curlProto = 'openai-chat';
  let curlShell = 'bash';

  function buildProbePrompt(idx, isLong = false) {
    if(idx<0){
      const q=bank.prompts[-idx-1];
      return {lang:'English · '+q.id,count:q.count,prompt:(isLong?LONG_CONTEXT_PREFIX:'')+q.prompt};
    }
    const tpl = PROBE_TEMPLATES[idx % PROBE_TEMPLATES.length];
    const n = 296 + ((idx * 7) % 29);
    const body = tpl.build(n, 355);
    return { lang: tpl.lang, count: n, prompt: isLong ? LONG_CONTEXT_PREFIX + body : body };
  }

  function renderSeriesPills() {
    const host = document.getElementById('detSeriesPills');
    if (!host) return;
    host.innerHTML = SERIES_LIST.map(
      (s) => `<button class="soft-chip" data-det-series="${esc(s.sample)}" type="button" style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--md-line-soft);background:var(--md-surface-raised);cursor:pointer;padding:6px 12px;font-weight:550;">${S.vendorMiniSvg ? S.vendorMiniSvg(s.name, 16) : ''}<span>${esc(s.name)}</span></button>`,
    ).join('');
  }

  let firstLong = false;
  function renderManualProbes() {
    const p1 = buildProbePrompt(activeProbePair[0], firstLong);
    const p2 = buildProbePrompt(activeProbePair[1], document.getElementById('detManualLongToggle')?.checked);
    const el1 = document.getElementById('detProbe1Text');
    const el2 = document.getElementById('detProbe2Text');
    const m1 = document.getElementById('detProbe1Meta');
    const m2 = document.getElementById('detProbe2Meta');
    if (el1) el1.textContent = p1.prompt;
    if (el2) el2.textContent = p2.prompt;
    if (m1) m1.textContent = `语种：${p1.lang} · 目标 ${p1.count} 个整数 [1..355]`;
    if (m2) m2.textContent = `语种：${p2.lang} · 目标 ${p2.count} 个整数${document.getElementById('detManualLongToggle')?.checked ? ' · 含 2,100 字长上下文干扰' : ''}`;
    document.getElementById('detCopyProbe1')?.setAttribute('data-copy', p1.prompt);
    document.getElementById('detCopyProbe2')?.setAttribute('data-copy', p2.prompt);
  }

  function renderQuickTask() {
    const q = QUICK_CHECKS[activeQuickTask];
    const box = document.getElementById('detQuickPromptBox');
    const btn = document.getElementById('detCopyQuickBtn');
    const title = document.getElementById('detQuickTitle');
    if (title) title.textContent = `${q.title}（${q.badge}）`;
    if (box) box.textContent = q.prompt;
    if (btn) btn.setAttribute('data-copy', q.prompt);
    document.querySelectorAll('[data-quick-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.quickTab === activeQuickTask));
  }

  function renderCurlBox() {
    const model = document.getElementById('detModel').value.trim();
    const base = document.getElementById('detBaseUrl').value.trim();
    const code = document.getElementById('detCurlCode');
    const copy = document.getElementById('detCurlCopyBtn');
    const target = document.getElementById('detTarget');
    const mode = document.getElementById('detSweepMode').value;
    el('detRunBtn').textContent=mode==='single'?'开始快速检测':mode==='double'?'开始标准检测':'开始检测';
    const count = (['double','short-vs-long'].includes(mode) ? 2 : 1) + Number(document.getElementById('detWithQuick').checked);
    const protocol = document.getElementById('detApiProto').value;
    let path;
    try { path = base ? api.endpoint(base, protocol) : '请先选择来源或填写接口地址'; }
    catch (e) { path = e.message; }
    target.textContent = (el('detRelay').checked?'本站转发 · ':'浏览器直连 · ') + path + ' · 最多 ' + count + ' 次请求，服务商可能计费';
    copy.disabled = true;
    copy.removeAttribute('data-copy');
    if (!base || !model) { code.textContent = '在上方填写 API 地址和模型 ID 后生成命令，无需在网页填写密钥。'; return; }
    let endpoint;
    try { endpoint = api.endpoint(base, curlProto); } catch (e) { code.textContent=e.message; return; }
    const prompt = buildProbePrompt(activeProbePair[0],mode === 'long').prompt;
    const body = JSON.stringify(api.payload(curlProto,model,prompt));
    const anthropic = curlProto === 'anthropic';
    const auth = anthropic ? 'x-api-key: ' : 'Authorization: Bearer ';
    const extra = anthropic ? " -H 'anthropic-version: 2023-06-01'" : '';
    const quote = text => "'" + text.replaceAll("'",curlShell === 'pwsh' ? "''" : "'\"'\"'") + "'";
    const args = ' -sS ' + quote(endpoint) + extra + " -H 'Content-Type: application/json' --data-binary @-";
    const cmd = curlShell === 'pwsh'
      ? `# PowerShell 7+\n& { $OutputEncoding = [Text.UTF8Encoding]::new($false); $k = Read-Host 'API Key' -AsSecureString | ConvertFrom-SecureString -AsPlainText; ${quote(body)} | curl.exe -q${args} -H "${auth}$k" }`
      : `( read -rsp 'API Key: ' k && echo && printf '%s' ${quote(body)} | curl -q${args} -H "${auth}$k" )`;
    code.textContent = cmd;
    copy.disabled = false;
    copy.dataset.copy = cmd;
  }

  function renderHistory() {
    const host = document.getElementById('detHistoryList');
    if (!host) return;
    const list = loadHistory();
    if (!list.length) {
      host.innerHTML = '<div style="font-size:13px;color:var(--md-faint);padding:8px 0;">暂无本地保存的检测记录。完成一次 API 或手动检测后将自动归档到这里（仅存本机浏览器，不含任何 API Key）。</div>';
      return;
    }
    host.innerHTML = list
      .map(
        (r) => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;background:var(--md-card);font-size:12.5px;flex-wrap:wrap;">
            <div>
              <strong>${esc(r.model || '未指定模型')}</strong>
              <span class="soft-chip" style="margin-left:6px;">${esc(r.mode)}</span>
              <span style="color:var(--md-faint);margin-left:6px;font-family:var(--mono);">${esc(r.time)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:10px;font-family:var(--mono);">
              <span>熵 ${esc(r.entropy)}</span>
              ${r.jsd !== undefined ? `<span>JSD ${esc(r.jsd)}</span>` : ''}
              <strong style="color:${r.verdictOk ? 'var(--md-positive)' : 'var(--md-warning)'};">${esc(r.verdict)}</strong>
            </div>
          </div>
        `,
      )
      .join('');
  }

  function renderAnalysisReport(host, { modelLabel, fp1, fp2, isLongCompare, latencyMs, returnedModel, quickRes, demo = false }) {
    if (!fp1) {
      host.innerHTML = '<span style="color:var(--md-warning);font-weight:600;">未提取到足够的有效整数（至少需要 20 个位于 1..355 的整数）。请确认粘贴了完整输出或检查模型是否拒答。</span>';
      return;
    }

    const jsd = fp2 ? jsDivergence(fp1.bins, fp2.bins) : null;
    const entropyLow = fp1.entropy < 6.0 || fp1.arithRatio > 0.15;
    let verdict = '已完成分布统计';
    let verdictOk = true;
    if (entropyLow) {
      verdict = '⚠️ 数字分布集中或规律性偏高';
      verdictOk = false;
    } else if (jsd !== null && jsd > 0.085) {
      verdict = isLongCompare ? '⚠️ 长短输入分布差异偏大' : '⚠️ 双批分布差异偏大';
      verdictOk = false;
    } else if (jsd !== null) {
      verdict = isLongCompare ? '✓ 长短输入分布差异较小' : '✓ 双批分布差异较小';
    }

    const reportHtml = `
      <div style="display:grid;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <span class="soft-chip ${verdictOk ? 'pareto' : ''}" style="font-weight:650;">${esc(verdict)}</span>
            ${returnedModel ? `<span style="margin-left:8px;font-size:12.5px;color:var(--md-muted);">接口声明 model：<code style="font-family:var(--mono);color:var(--md-ink);">${esc(returnedModel)}</code></span>` : ''}
            ${latencyMs ? `<span style="margin-left:8px;font-size:12.5px;font-family:var(--mono);color:var(--md-muted);">首批总耗时 ${latencyMs} ms</span>` : ''}
          </div>
          <span style="font-family:var(--mono);font-size:11.5px;color:var(--md-faint);">指纹签名 #${esc(fp1.sigHash.slice(0, 14))}</span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;">
          <div style="padding:10px 12px;border-radius:12px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
            <div style="font-size:11.5px;color:var(--md-faint);">有效样本数</div>
            <strong style="font-family:var(--mono);font-size:17px;">${fp1.count}${fp2 ? ` / ${fp2.count}` : ''}</strong>
          </div>
          <div style="padding:10px 12px;border-radius:12px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
            <div style="font-size:11.5px;color:var(--md-faint);">香农熵</div>
            <strong style="font-family:var(--mono);font-size:17px;color:${fp1.entropy >= 6.8 ? 'var(--md-positive)' : 'var(--md-warning)'};">${fp1.entropy.toFixed(2)} bits</strong>
          </div>
          <div style="padding:10px 12px;border-radius:12px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
            <div style="font-size:11.5px;color:var(--md-faint);">去重率 / 滞后自相关</div>
            <strong style="font-family:var(--mono);font-size:15px;">${(fp1.uniqueRatio * 100).toFixed(0)}% · ${fp1.lag1.toFixed(2)}</strong>
          </div>
          <div style="padding:10px 12px;border-radius:12px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
            <div style="font-size:11.5px;color:var(--md-faint);">${isLongCompare ? '短 vs 长 JSD 漂移' : '批间 JSD 散度'}</div>
            <strong style="font-family:var(--mono);font-size:17px;color:${jsd === null ? 'var(--md-muted)' : jsd <= 0.085 ? 'var(--md-positive)' : 'var(--md-warning)'};">${jsd === null ? '单批' : jsd.toFixed(4)}</strong>
          </div>
        </div>

        <div class="bento-2" style="gap:14px;">
          <div style="padding:14px;border-radius:14px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
            <div style="font-size:12.5px;font-weight:650;margin-bottom:8px;">10 区间整数分布直方图${fp2 ? '（蓝=探针1 · 绿=探针2/长输入）' : '（虚线=理想均匀分布）'}</div>
            ${renderBinBarsSvg(fp1.bins, fp2 ? fp2.bins : null)}
          </div>
          <div style="padding:14px;border-radius:14px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
            <div style="font-size:12.5px;font-weight:650;margin-bottom:8px;">如何解读结果</div>
            <p>直方图统计各区间的数字占比。熵越低，选择越集中。两批数字的 JSD 越大，分布差异越大。</p>
            <p>语言、采样参数和样本量都可能影响差异。公开指纹库不覆盖所有型号，单次接近不能证明模型身份。结果不进入正式榜。</p>
          </div>
        </div>
        ${quickRes ? renderQuickResultHtml(quickRes) : ''}
      </div>
    `;
    host.innerHTML = (demo ? '<p><b>模拟演示 · 不代表真实模型，未保存记录</b></p>' : '') + reportHtml;
    if (demo) return;
    const target=el('detReference').value||referenceAuto();
    host.insertAdjacentHTML('afterbegin',comparison(fp1,fp2,activeProbePair.map(idx=>buildProbePrompt(idx).count),target));

    saveHistoryItem({
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      model: returnedModel || modelLabel,
      mode: isLongCompare ? '短 vs 长双批' : fp2 ? '双批指纹' : '单批指纹',
      entropy: fp1.entropy.toFixed(2),
      jsd: jsd !== null ? jsd.toFixed(4) : undefined,
      verdict,
      verdictOk,
      sigHash: fp1.sigHash,
    });
  }

  function renderQuickResultHtml(res) {
    return `
      <div style="padding:14px 16px;border-radius:14px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:13.5px;">能力快检规则判分：${res.passed} / ${res.total} 项通过</strong>
          <span class="soft-chip ${res.score >= 85 ? 'pareto' : ''}" style="font-family:var(--mono);font-weight:700;">${res.score} 分</span>
        </div>
        <div style="display:grid;gap:5px;font-size:12.5px;">
          ${res.items
            .map(([label, ok, detail]) => `<div><span style="color:${ok ? 'var(--md-positive)' : 'var(--md-warning)'};font-weight:700;margin-right:6px;">${ok ? '✓' : '✗'}</span><strong>${esc(label)}</strong> <span style="color:var(--md-faint);">— ${esc(detail)}</span></div>`)
            .join('')}
        </div>
        ${res.svg || ''}
      </div>
    `;
  }

  function init() {
    setupLibrary();
    renderSeriesPills();
    renderManualProbes();
    renderQuickTask();
    renderCurlBox();
    renderHistory();

    // Series quick-fill
    document.getElementById('detSeriesPills')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-det-series]');
      if (!btn) return;
      const mInput = document.getElementById('detModel');
      if (mInput) mInput.value = btn.dataset.detSeries;
      referenceHint();
      renderCurlBox();
      document.querySelectorAll('#detSeriesPills [data-det-series]').forEach((b) => {
        b.style.borderColor = b === btn ? 'var(--md-accent)' : 'var(--md-line-soft)';
      });
    });

    const reference=document.querySelector('.dt-reference'),apiStep=reference.parentElement;
    el('detResetRef').onclick=()=>{el('detReference').value='';referenceHint();};
    // Mode switch
    const switchMode = (m) => {
      if (m === 'manual') {el('detApiKey').value = '';el('detRelay').checked=false;renderCurlBox();}
      const isApi = m === 'api';
      if(isApi)apiStep.append(reference);
      else el('detManualPanel').prepend(reference);
      document.getElementById('detApiPanel').hidden = !isApi;
      document.getElementById('detManualPanel').hidden = isApi;
      referenceHint();
      const apiBtn = document.getElementById('detModeApiBtn');
      const manBtn = document.getElementById('detModeManualBtn');
      apiBtn.style.boxShadow = isApi ? '0 0 0 2px var(--md-accent)' : '';
      manBtn.style.boxShadow = !isApi ? '0 0 0 2px var(--md-accent)' : '';
      apiBtn.setAttribute('aria-pressed',String(isApi));
      manBtn.setAttribute('aria-pressed',String(!isApi));
      const apiDot = apiBtn.querySelector('span');
      const manDot = manBtn.querySelector('span');
      if (apiDot) { apiDot.textContent = isApi ? '◉' : '○'; apiDot.style.color = isApi ? 'var(--md-accent)' : 'var(--md-faint)'; }
      if (manDot) { manDot.textContent = !isApi ? '◉' : '○'; manDot.style.color = !isApi ? 'var(--md-accent)' : 'var(--md-faint)'; }
    };
    document.getElementById('detModeApiBtn')?.addEventListener('click', () => switchMode('api'));
    document.getElementById('detModeManualBtn')?.addEventListener('click', () => switchMode('manual'));

    el('detManualLink').onclick=()=>{
      switchMode('manual');el('detStart').scrollIntoView();
    };

    // Provider presets
    document.querySelectorAll('[data-fill-base]').forEach((b) => {
      b.addEventListener('click', () => {
        document.getElementById('detApiKey').value = '';
        document.getElementById('detBaseUrl').value = b.dataset.fillBase;
        if (b.dataset.fillProto) document.getElementById('detApiProto').value = b.dataset.fillProto;
        if(!b.dataset.fillBase)el('detBaseUrl').focus();
        renderCurlBox();
      });
    });

    // Shuffle multilingual probes
    document.getElementById('detShuffleProbesBtn')?.addEventListener('click', () => {
      if (['detProbe1Reply','detProbe2Reply'].some(id => document.getElementById(id).value) && !confirm('更换探针会清空手动回复，继续吗？')) return;
      demoActive = false;
      document.getElementById('detProbe1Reply').value = '';
      document.getElementById('detProbe2Reply').value = '';
      document.getElementById('detManualResult').textContent = '请粘贴新探针的回复。';
      firstLong = false;
      el('detProbe1Text').dataset.changed='true';
      const next=activeProbePair[0]<0?0:activeProbePair[0]+2;
      activeProbePair=next>=PROBE_TEMPLATES.length && bank?[-2,-3]:[next%PROBE_TEMPLATES.length,(next+1)%PROBE_TEMPLATES.length];
      renderManualProbes();
      renderCurlBox();
    });
    document.getElementById('detManualLongToggle')?.addEventListener('change', renderManualProbes);

    // Quick-check task switcher
    document.querySelectorAll('[data-quick-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        if (activeQuickTask !== b.dataset.quickTab) {
          quickExample = false;
          document.getElementById('detQuickInput').value = '';
          document.getElementById('detQuickResult').textContent = '请粘贴这道题的回复。';
        }
        activeQuickTask = b.dataset.quickTab;
        renderQuickTask();
      });
    });

    let quickExample = false;
    document.getElementById('detQuickInput').addEventListener('input', () => { quickExample = false; });
    // Quick-check standalone grader
    document.getElementById('detGradeQuickBtn')?.addEventListener('click', () => {
      const raw = document.getElementById('detQuickInput').value;
      const out = document.getElementById('detQuickResult');
      const res = activeQuickTask === 'schedule' ? gradeSchedule(raw) : activeQuickTask === 'pelican' ? gradePelican(raw) : gradeTraps(raw);
      out.innerHTML = (quickExample ? '<strong>示例答案 · 不代表实测成绩</strong>' : '') + renderQuickResultHtml(res);
    });

    for (const id of ['detProbe1Reply','detProbe2Reply']) {
      document.getElementById(id).addEventListener('input', () => {
        if (demoActive) document.getElementById(id === 'detProbe1Reply' ? 'detProbe2Reply' : 'detProbe1Reply').value = '';
        demoActive = false;
      });
    }
    // Manual fingerprint analyzer (supports Probe 1 + optional Probe 2)
    document.getElementById('detAnalyzeManualBtn')?.addEventListener('click', () => {
      const r1 = document.getElementById('detProbe1Reply').value;
      const r2 = document.getElementById('detProbe2Reply').value;
      const parsed=extractIntegers(r1);
      if(!parsed.valid){
        el('detManualResult').textContent=parsed.reason+'。请只粘贴完整回答或单独的整数数组。';
        return;
      }
      const fp1 = computeFingerprint(parsed);
      const fp2 = r2.trim() ? computeFingerprint(extractIntegers(r2)) : null;
      if (r2.trim() && !fp2) {
        document.getElementById('detManualResult').textContent = '请检查第二份回复的格式和数量，或清空后仅分析第一份。';
        return;
      }
      renderAnalysisReport(document.getElementById('detManualResult'), {
        demo: demoActive,
        modelLabel: document.getElementById('detManualModelNote')?.value.trim() || '手动盲测模型',
        fp1,
        fp2,
        isLongCompare: Boolean(fp2 && document.getElementById('detManualLongToggle')?.checked),
      });
    });

    // Demo sample filler so user can experience the full analyzer with 1 click
    document.getElementById('detFillDemoBtn')?.addEventListener('click', () => {
      demoActive = true;
      const makePseudo = (seed, bias = 0) => {
        let x = seed;
        const arr = [];
        for (let i = 0; i < 310; i++) {
          x = (x * 1664525 + 1013904223) >>> 0;
          let v = (x % 355) + 1;
          if (bias && i % 4 === 0) v = (v % 90) + 1;
          arr.push(v);
        }
        return arr.join(', ');
      };
      document.getElementById('detProbe1Reply').value = makePseudo(4219, 0);
      document.getElementById('detProbe2Reply').value = makePseudo(8873, 0);
      document.getElementById('detAnalyzeManualBtn').click();
    });

    // Demo pelican filler so user can see live SVG skeleton rendering immediately
    document.getElementById('detFillQuickDemoBtn')?.addEventListener('click', () => {
      quickExample = true;
      const demo = activeQuickTask === 'schedule'
        ? JSON.stringify(QUICK_CHECKS.schedule.solution)
        : activeQuickTask === 'pelican'
          ? JSON.stringify({
              rear_wheel: [180, 258], front_wheel: [370, 266], bb: [265, 258],
              seat: [240, 198], handlebar: [345, 192], fork_top: [348, 210],
              branch_y: 62, pelican_body: [246, 152], pelican_head: [282, 114], beak_tip: [334, 120],
            })
          : JSON.stringify({ larger_decimal: '9.9', r_count_strawberry: 3, remaining_eggs: 4, river_trips: 0 });
      document.getElementById('detQuickInput').value = demo;
      document.getElementById('detGradeQuickBtn').click();
    });

    const runBtn = document.getElementById('detRunBtn');
    const cancel = document.getElementById('detCancel');
    const retryManual = document.getElementById('detFallback');
    const out = document.getElementById('detOutput');
    const keyEl = document.getElementById('detApiKey');
    const modeEl = document.getElementById('detSweepMode');
    const protoEl = document.getElementById('detApiProto');
    const state=el('detState'),meter=el('detProgress'),metrics=el('detMetrics');
    function measure(result,index,parsed){
      const row=document.createElement('div');
      const n=result.tokens;
      const rate=result.firstMs!=null && result.latencyMs>result.firstMs && n>1
        ? ((n-1)*1000/(result.latencyMs-result.firstMs)).toFixed(1)+' Token/s' : '—';
      const received=parsed ? (parsed.valid?'有效整数 '+parsed.nums.length+' 个，剔除越界 '+parsed.excluded+' 个':parsed.reason) : '能力快检';
      row.textContent='请求 '+index+' · '+result.transport+' · '+received;
      const details=document.createElement('small');
      details.textContent='接口声明 '+(result.returnedModel||'—')+' · 耗时 '+result.latencyMs+' ms · 首段正文 '+
        (result.firstMs==null?'—':result.firstMs+' ms')+' · 输出 '+(n??'—')+' Token · 缓存读取 '+(result.cached??'—')+' Token · 估算速度 '+rate;
      row.append(details);
      metrics.append(row);
      meter.value=index;
    }
    function collect(result,index,progress){
      const parsed=matcher.extract(result.text);
      measure(result,index,parsed);
      const slot=index===1?'first':'second';
      progress[slot]=result.text.length<=128000&&!/<\/?(?:think|reasoning)\b/i.test(result.text)?result.text:'';
      if(!parsed.valid || parsed.nums.length<20){
        throw new Error('已收到正文，'+(parsed.reason||'只找到 '+parsed.nums.length+' 个整数，统计至少需要 20 个')+'。已停止后续请求。');
      }
      return computeFingerprint(parsed);
    }
    let active = null, pending = null;
    const relay=el('detRelay'), listBtn=el('detLoadModels'), ref=el('detReference');
    const resetConsent=()=>{
      relay.checked=false;
      let supported=false;
      try{supported=api.relayFor(el('detBaseUrl').value,protoEl.value);}catch{}
      relay.disabled=!supported;
      el('detRouteHelp').textContent=supported
        ? '本次操作的密钥和探针将经本站边缘函数发往 '+new URL(el('detBaseUrl').value).host+'。本站代码不保存密钥和原始回复。直连遇到跨域限制时可选。'
        : '支持自定义公网 HTTPS 域名转发。内网、IP 地址和特殊端口请使用浏览器直连或手动检测。';
      el('detModelList').replaceChildren();
      el('detListNotice').textContent='获取列表只查询目录，不运行模型。查询后需重新填写临时 Key。';
      const sources=[...document.querySelectorAll('[data-fill-base]')];
      const chosen=sources.find(b=>b.dataset.fillBase===el('detBaseUrl').value)||sources[0];
      sources.forEach(b=>b.setAttribute('aria-pressed',String(b===chosen)));
      renderCurlBox();
    };
    const consumeRelay=()=>{
      const approved=relay.checked&&!relay.disabled;
      relay.checked=false;
      return approved;
    };
    const controls=disable=>{
      document.querySelectorAll('#detApiPanel input, #detApiPanel select, [data-fill-base], [data-det-series], #detModeManualBtn, #detModeApiBtn, #detManualLink, #detResetRef, #detRunBtn, #detReference, #detLoadModels, #detFallback').forEach(x=>x.disabled=disable);
      if(!disable) {
        try{relay.disabled=!api.relayFor(el('detBaseUrl').value,protoEl.value);}catch{relay.disabled=true;}
        renderCurlBox();
      }
      cancel.hidden=!disable;
      out.setAttribute('aria-busy',String(disable));
    };
    resetConsent();
    relay.addEventListener('change',renderCurlBox);
    el('detBaseUrl').addEventListener('input',()=>{
      protoEl.value=api.suggest(el('detBaseUrl').value)||'openai-chat';
      resetConsent();syncProto();
    });
    protoEl.addEventListener('change',resetConsent);
    for(const name of ['detModel','detReference','detManualModelNote'])el(name).addEventListener('input',referenceHint);
    document.querySelectorAll('[data-fill-base]').forEach(b=>b.addEventListener('click',resetConsent));
    listBtn.addEventListener('click',async()=>{
      if(active)return;
      const key=keyEl.value.trim(),base=el('detBaseUrl').value.trim(),proto=protoEl.value;
      if(!base||!key){el('detListNotice').textContent='请先填写接口地址和临时 Key。';return;}
      if(key.length>=8&&base.includes(key)){el('detListNotice').textContent='请移除地址中的密钥。';keyEl.value='';return;}
      const via=consumeRelay();
      keyEl.value='';
      active=new AbortController();controls(true);
      el('detListNotice').textContent='正在查询服务商目录…';
      try{
        const ids=await api.models({base,key,proto,relay:via,signal:active.signal});
        el('detModelList').replaceChildren(...ids.map(id=>new Option(id,id)));
        if(!ids.includes(el('detModel').value.trim()))el('detModel').value='';
        referenceHint();
        el('detListNotice').textContent='已获取 '+ids.length+' 个模型。点击输入框选择或搜索，检测前请重新填写临时 Key 并核对连接方式。';
      }catch(e){el('detListNotice').textContent=e.message;}
      finally{active=null;controls(false);}
    });
    const syncProto = () => {
      curlProto = protoEl.value;
      document.querySelectorAll('[data-curl-proto]').forEach(x => x.classList.toggle('is-active',x.dataset.curlProto === curlProto));
      renderCurlBox();
    };
    document.querySelectorAll('[data-fill-base]').forEach(b => b.addEventListener('click',syncProto));
    protoEl.addEventListener('change',syncProto);
    modeEl.addEventListener('change',renderCurlBox);
    document.getElementById('detWithQuick').addEventListener('change',renderCurlBox);
    cancel.addEventListener('click', () => active?.abort());
    retryManual.addEventListener('click', () => {
      if(active)return;
      if (pending) {
        const { mode, pair, first, second } = pending;
        const a = document.getElementById('detProbe1Reply'), b = document.getElementById('detProbe2Reply');
        if ((a.value || b.value) && !confirm('用本次检测覆盖手动区的回复？')) return;
        document.getElementById('detManualLongToggle').checked = mode === 'short-vs-long';
        activeProbePair = pair;
        el('detManualModelNote').value=pending.model;
        a.value = first || '';
        b.value = second || '';
        demoActive = false;
        firstLong = mode === 'long';
        renderManualProbes();
        document.getElementById('detManualResult').textContent = first ? '已保留本次收到的回复，请核对后分析。' : '请复制当前探针并粘贴回复。';
      }
      switchMode('manual');
      document.getElementById('detManualPanel').scrollIntoView({block:'center'});
    });
    runBtn.addEventListener('click', async () => {
      if (active) return;
      const base = document.getElementById('detBaseUrl').value.trim();
      const key = keyEl.value.trim();
      const model = document.getElementById('detModel').value.trim();
      const proto = protoEl.value, mode = modeEl.value;
      const withQuick = document.getElementById('detWithQuick').checked;
      retryManual.hidden = true;
      pending = null;
      state.textContent='待检查';
      metrics.replaceChildren();meter.hidden=true;
      retryManual.textContent='转到手动检测 · 免 Key';
      if (!base || !key || !model) {
        out.textContent = '请填写接口地址、临时 Key 和对应服务商的模型 ID。没有 Key 可切换手动检测。';
        retryManual.hidden = false;
        return;
      }
      keyEl.value = '';
      if(!globalThis.GouziRelayPolicy.modelId(model)){
        out.textContent='请检查模型 ID 的长度和特殊字符。';
        retryManual.hidden=false;
        return;
      }
      if (key.length >= 8 && (model.includes(key) || base.includes(key))) {
        retryManual.hidden=false;
        out.textContent = '请勿将密钥填入模型名或地址。';
        return;
      }
      try { api.endpoint(base,proto); } catch (e) { out.textContent = e.message; retryManual.hidden = false; return; }
      active = new AbortController();
      const via=consumeRelay(),stream=el('detStream').value==='on',limit=Number(el('detLimit').value);
      controls(true);
      const pair = [...activeProbePair];
      const dual = mode === 'double' || mode === 'short-vs-long';
      const count = 1 + Number(dual) + Number(withQuick);
      const progress = {mode,pair,model};
      state.textContent='检测中';
      meter.max=count;meter.value=0;meter.hidden=false;
      let i = 0;
      const call = async prompt => {
        ++i;
        const started=performance.now();
        let stats={stage:'连接中',count:0};
        const tick=()=>{
          out.textContent=(via?'本站转发':'浏览器直连')+' · 第 '+i+' / '+count+' 次 · '+stats.stage+' · '+Math.floor((performance.now()-started)/1000)+' 秒 · '+stats.count+' B';
        };
        const timer=setInterval(tick,1000);
        try{
          return await api.call({base,key,model,proto,prompt,signal:active.signal,relay:via,stream,limit,
            onProgress:s=>{stats=s;tick();}});
        }finally{clearInterval(timer);}
      };
      try {
        const r1 = await call(buildProbePrompt(pair[0],mode === 'long').prompt);
        const fp1=collect(r1,i,progress);
        let fp2=null,quickRes=null;
        if(dual){
          const r2=await call(buildProbePrompt(pair[1],mode==='short-vs-long').prompt);
          fp2=collect(r2,i,progress);
        }
        if(withQuick){
          const quick=await call(QUICK_CHECKS.schedule.prompt);
          measure(quick,i);
          quickRes=gradeSchedule(quick.text);
        }
        state.textContent='检测完成';
        if(progress.first){
          pending=progress;
          retryManual.hidden=false;
          retryManual.textContent='核对已收回复 · 转手动分析';
        }
        renderAnalysisReport(out, {modelLabel:model,fp1,fp2,isLongCompare:mode === 'short-vs-long',
          latencyMs:r1.latencyMs,returnedModel:r1.returnedModel,quickRes});
      } catch (err) {
        pending = progress;
        state.textContent=active.signal.aborted?'已取消':'检测未完成';
        const hint=!via && /跨域|连接中断/.test(err.message) && api.relayFor(base,proto)
          ? ' 可勾选本站转发，重试前请先核对用量。' : '';
        out.textContent='第 '+i+' / '+count+' 次检测未完成 · '+err.message+hint+
          (progress.first?' 可转到手动检测核对已收回复，无需重新请求。':'');
        retryManual.textContent=progress.first?'查看已收回复 · 转手动分析':'转到手动检测 · 免 Key';
        retryManual.hidden = false;
      } finally {
        active = null;
        controls(false);
      }
    });

    // Curl switcher
    document.querySelectorAll('[data-curl-proto]').forEach((b) => {
      b.addEventListener('click', () => {
        curlProto = b.dataset.curlProto;
        document.querySelectorAll('[data-curl-proto]').forEach((x) => x.classList.toggle('is-active', x === b));
        renderCurlBox();
      });
    });
    document.querySelectorAll('[data-curl-shell]').forEach((b) => {
      b.addEventListener('click', () => {
        curlShell = b.dataset.curlShell;
        document.querySelectorAll('[data-curl-shell]').forEach((x) => x.classList.toggle('is-active', x === b));
        renderCurlBox();
      });
    });
    document.getElementById('detBaseUrl').addEventListener('input', () => { keyEl.value = ''; renderCurlBox(); });
    document.getElementById('detModel')?.addEventListener('input', renderCurlBox);

    // Export / Clear local history + Poster Export
    document.getElementById('detPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      const recent = loadHistory().slice(0,4);
      const latest = recent[0];
      if (!latest) { document.getElementById('detHistoryList').textContent = '请先完成一次非演示检测，再导出报告。'; return; }
      window.GouziPoster.open({
        filename: 'detector-report',
        badge: 'GouziKit 模型指纹体检战报',
        title: `${latest.model} · ${latest.verdict}`,
        subtitle: '浏览器本地行为统计，仅用于对照，不验证模型身份。',
        kpis: [
              { label: '待测模型', value: String(latest.model).slice(0, 14) },
              { label: '香农熵', value: `${latest.entropy} bits`, accent: true },
              { label: '批间 JSD 漂移', value: latest.jsd || '单批' },
        ],
        rows: recent.map((r,i) => ({
              rank: `0${i + 1}`,
              label: r.model || '未命名模型',
              sub: `${r.mode} · ${r.time} · ${r.verdict}`,
              pct: Math.min(100, Math.round((Number(r.entropy) / 8) * 100)),
              value: `熵 ${r.entropy}`,
        })),
        footerNote: 'GouziKit · https://gouzikit.com/detector/',
      });
    });
    document.getElementById('detExportHistBtn')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(loadHistory(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `gouzikit-detector-records-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });
    document.getElementById('detClearHistBtn')?.addEventListener('click', () => {
      try { localStorage.removeItem(HIST_KEY); } catch (_) {}
      renderHistory();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once:true });
  else init();
})();
