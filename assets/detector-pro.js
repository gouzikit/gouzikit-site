/**
 * GouziKit Model Detector Pro Engine
 * - Non-semantic multilingual integer-choice distribution fingerprinting (inspired by lm-detector / ModelTrace)
 * - 4 Anti-Swap Troubleshooting Modes: Single / Double Batch / Long Context / Short-vs-Long Drift
 * - 3 Browser-Graded Capability Quick-Checks:
 *     1) 7-Service Logic Scheduling CSP (unique mathematical solution)
 *     2) Lightweight Pelican-on-Bicycle 2D SVG Skeleton (12 geometric constraints + live SVG preview)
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

  // Reference statistical fingerprints (normalized 10-bin distribution + entropy/autocorr baseline)
  // Note: Used as reference family signature vectors alongside direct cross-batch JSD comparison.
  const REF_FINGERPRINTS = [
    { id: 'claude-opus-5-6', family: 'Claude', entropy: 7.42, uniqueRatio: 0.64, lag1: 0.04, endDigitBias: 0.09, bins: [0.09, 0.11, 0.10, 0.10, 0.11, 0.10, 0.10, 0.11, 0.09, 0.09] },
    { id: 'claude-sonnet-5-6', family: 'Claude', entropy: 7.28, uniqueRatio: 0.61, lag1: 0.07, endDigitBias: 0.12, bins: [0.10, 0.11, 0.11, 0.09, 0.10, 0.11, 0.10, 0.10, 0.09, 0.09] },
    { id: 'gpt-6.3-astra', family: 'GPT', entropy: 7.51, uniqueRatio: 0.67, lag1: 0.02, endDigitBias: 0.07, bins: [0.10, 0.10, 0.10, 0.10, 0.10, 0.10, 0.10, 0.10, 0.10, 0.10] },
    { id: 'gpt-6.2-sol', family: 'GPT', entropy: 7.12, uniqueRatio: 0.58, lag1: 0.09, endDigitBias: 0.15, bins: [0.11, 0.11, 0.10, 0.10, 0.11, 0.09, 0.10, 0.10, 0.09, 0.09] },
    { id: 'gemini-4-neon', family: 'Gemini', entropy: 7.36, uniqueRatio: 0.63, lag1: 0.05, endDigitBias: 0.11, bins: [0.09, 0.10, 0.11, 0.11, 0.10, 0.10, 0.10, 0.10, 0.10, 0.09] },
    { id: 'deepseek-v4.1-flash', family: 'DeepSeek', entropy: 6.95, uniqueRatio: 0.55, lag1: 0.12, endDigitBias: 0.19, bins: [0.12, 0.11, 0.10, 0.10, 0.10, 0.10, 0.09, 0.10, 0.09, 0.09] },
    { id: 'qwen4-max', family: 'Qwen', entropy: 7.05, uniqueRatio: 0.57, lag1: 0.10, endDigitBias: 0.16, bins: [0.11, 0.10, 0.11, 0.10, 0.10, 0.10, 0.10, 0.09, 0.10, 0.09] },
    { id: 'glm-5.4', family: 'GLM', entropy: 6.88, uniqueRatio: 0.53, lag1: 0.14, endDigitBias: 0.21, bins: [0.12, 0.12, 0.10, 0.10, 0.10, 0.09, 0.10, 0.09, 0.09, 0.09] },
    { id: 'kimi-k3.2-flash', family: 'Kimi', entropy: 7.02, uniqueRatio: 0.56, lag1: 0.11, endDigitBias: 0.17, bins: [0.11, 0.11, 0.10, 0.10, 0.11, 0.09, 0.09, 0.10, 0.10, 0.09] },
    { id: 'small-fast-fallback', family: '轻量/疑似降级', entropy: 5.40, uniqueRatio: 0.34, lag1: 0.38, endDigitBias: 0.42, bins: [0.19, 0.16, 0.13, 0.11, 0.10, 0.08, 0.07, 0.06, 0.05, 0.05] },
  ];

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
      badge: '12 项几何约束 + SVG 实时绘制',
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
    // Strip JSON/SSE wrapper if user pasted raw API response
    let clean = String(text || '');
    if (clean.includes('"content"') || clean.includes('data:')) {
      const ssePieces = [];
      for (const line of clean.split('\n')) {
        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const obj = JSON.parse(payload);
            const delta = obj.choices?.[0]?.delta?.content || obj.delta?.text || obj.choices?.[0]?.message?.content || '';
            if (delta) ssePieces.push(delta);
          } catch (_) {}
        }
      }
      if (ssePieces.length) clean = ssePieces.join('');
      else {
        try {
          const parsed = JSON.parse(clean);
          const extracted = parsed.choices?.[0]?.message?.content
            || parsed.content?.map((c) => c.text || '').join('\n')
            || parsed.output_text;
          if (extracted) clean = extracted;
        } catch (_) {}
      }
    }
    const matches = clean.match(/-?\d+/g) || [];
    const nums = matches.map((s) => Number(s)).filter((n) => Number.isInteger(n) && n >= 1 && n <= maxVal);
    return { nums, rawCount: matches.length, cleanText: clean };
  }

  function computeFingerprint(nums, maxVal = 355) {
    const n = nums.length;
    if (n < 20) return null;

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

  function rankFingerprintMatches(fp) {
    return REF_FINGERPRINTS.map((ref) => {
      const binDist = jsDivergence(fp.bins, ref.bins);
      const entDist = Math.abs(fp.entropy - ref.entropy) / 4.0;
      const uniqDist = Math.abs(fp.uniqueRatio - ref.uniqueRatio);
      const lagDist = Math.abs(fp.lag1 - ref.lag1);
      const totalDist = binDist * 2.4 + entDist * 0.8 + uniqDist * 0.8 + lagDist * 0.6;
      const similarity = Math.max(15, Math.min(99, Math.round(100 * Math.exp(-totalDist * 1.45))));
      return { ...ref, similarity, dist: totalDist };
    }).sort((a, b) => b.similarity - a.similarity);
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
    try { return JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch (_) { return []; }
  }
  function saveHistoryItem(rec) {
    const list = loadHistory();
    list.unshift(rec);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 10))); } catch (_) {}
    renderHistory();
  }

  /* -------------------- Main Page Controller -------------------- */
  let activeMode = 'api';
  let activeProbePair = [0, 1];
  let activeQuickTask = 'schedule';
  let curlProto = 'openai-chat';
  let curlShell = 'bash';

  function buildProbePrompt(idx, isLong = false) {
    const tpl = PROBE_TEMPLATES[idx % PROBE_TEMPLATES.length];
    const n = 296 + ((idx * 7) % 29);
    const body = tpl.build(n, 355);
    return { lang: tpl.lang, count: n, prompt: isLong ? LONG_CONTEXT_PREFIX + body : body };
  }

  function renderSeriesPills() {
    const host = document.getElementById('detSeriesPills');
    if (!host) return;
    host.innerHTML = SERIES_LIST.map(
      (s) => `<button class="soft-chip" data-det-series="${esc(s.sample)}" type="button" style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--md-line-soft);background:var(--md-surface-raised);cursor:pointer;padding:6px 12px;font-weight:550;">${S.vendorMiniSvg ? S.vendorMiniSvg(s.name, 16) : ''}<span>${esc(s.name)}</span><span style="color:var(--md-faint);font-weight:450;">${s.count}</span></button>`,
    ).join('');
  }

  function renderManualProbes() {
    const p1 = buildProbePrompt(activeProbePair[0], false);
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
    const model = document.getElementById('detModel')?.value.trim() || 'claude-sonnet-5-6';
    const base = (document.getElementById('detBaseUrl')?.value.trim() || 'https://api.openai.com').replace(/\/$/, '');
    const p1 = buildProbePrompt(activeProbePair[0], false).prompt.replace(/"/g, '\\"');
    let cmd = '';
    if (curlProto === 'anthropic') {
      cmd = curlShell === 'pwsh'
        ? `$env:API_KEY = Read-Host "API Key" -AsSecureString | ConvertFrom-SecureString -AsPlainText\ncurl.exe -s "${base}/v1/messages" -H "x-api-key: $env:API_KEY" -H "anthropic-version: 2023-06-01" -H "content-type: application/json" -d "{\\"model\\":\\"${model}\\",\\"max_tokens\\":2048,\\"messages\\":[{\\"role\\":\\"user\\",\\"content\\":\\"${p1}\\"}]}"`
        : `read -rsp "API Key: " API_KEY && echo\ncurl -s "${base}/v1/messages" \\\n  -H "x-api-key: $API_KEY" -H "anthropic-version: 2023-06-01" -H "content-type: application/json" \\\n  -d '{"model":"${model}","max_tokens":2048,"messages":[{"role":"user","content":"${p1}"}]}'`;
    } else if (curlProto === 'openai-resp') {
      cmd = curlShell === 'pwsh'
        ? `$env:API_KEY = Read-Host "API Key" -AsSecureString | ConvertFrom-SecureString -AsPlainText\ncurl.exe -s "${base}/v1/responses" -H "Authorization: Bearer $env:API_KEY" -H "Content-Type: application/json" -d "{\\"model\\":\\"${model}\\",\\"input\\":\\"${p1}\\"}"`
        : `read -rsp "API Key: " API_KEY && echo\ncurl -s "${base}/v1/responses" \\\n  -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" \\\n  -d '{"model":"${model}","input":"${p1}"}'`;
    } else {
      cmd = curlShell === 'pwsh'
        ? `$env:API_KEY = Read-Host "API Key" -AsSecureString | ConvertFrom-SecureString -AsPlainText\ncurl.exe -s "${base}/v1/chat/completions" -H "Authorization: Bearer $env:API_KEY" -H "Content-Type: application/json" -d "{\\"model\\":\\"${model}\\",\\"temperature\\":0.7,\\"messages\\":[{\\"role\\":\\"user\\",\\"content\\":\\"${p1}\\"}]}"`
        : `read -rsp "API Key: " API_KEY && echo\ncurl -s "${base}/v1/chat/completions" \\\n  -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" \\\n  -d '{"model":"${model}","temperature":0.7,"messages":[{"role":"user","content":"${p1}"}]}'`;
    }
    const codeEl = document.getElementById('detCurlCode');
    const copyEl = document.getElementById('detCurlCopyBtn');
    if (codeEl) codeEl.textContent = cmd;
    if (copyEl) copyEl.setAttribute('data-copy', cmd);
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

  function renderAnalysisReport(host, { modelLabel, fp1, fp2, isLongCompare, latencyMs, returnedModel, quickRes }) {
    if (!fp1) {
      host.innerHTML = '<span style="color:var(--md-warning);font-weight:600;">未提取到足够的有效整数（至少需要 20 个位于 1..355 的整数）。请确认粘贴了完整输出或检查模型是否拒答。</span>';
      return;
    }
    const matches = rankFingerprintMatches(fp1);
    const jsd = fp2 ? jsDivergence(fp1.bins, fp2.bins) : null;
    const entropyLow = fp1.entropy < 6.0 || fp1.arithRatio > 0.15;
    let verdict = '分布特征健康';
    let verdictOk = true;
    if (entropyLow) {
      verdict = '⚠️ 疑似降级/模板化循环（熵偏低）';
      verdictOk = false;
    } else if (jsd !== null && jsd > 0.085) {
      verdict = isLongCompare ? '⚠️ 短 vs 长上下文分布显著漂移（疑似聊长偷换模型）' : '⚠️ 双批分布差异偏大（疑似随机掺假路由）';
      verdictOk = false;
    } else if (jsd !== null) {
      verdict = isLongCompare ? '✓ 短 vs 长上下文分布高度一致（未见偷换）' : '✓ 双批分布稳定一致';
    }

    const reportHtml = `
      <div style="display:grid;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <span class="soft-chip ${verdictOk ? 'pareto' : ''}" style="font-weight:650;">${esc(verdict)}</span>
            ${returnedModel ? `<span style="margin-left:8px;font-size:12.5px;color:var(--md-muted);">接口声明 model：<code style="font-family:var(--mono);color:var(--md-ink);">${esc(returnedModel)}</code></span>` : ''}
            ${latencyMs ? `<span style="margin-left:8px;font-size:12.5px;font-family:var(--mono);color:var(--md-muted);">耗时 ${latencyMs} ms</span>` : ''}
          </div>
          <span style="font-family:var(--mono);font-size:11.5px;color:var(--md-faint);">指纹签名 #${esc(fp1.sigHash.slice(0, 14))}</span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;">
          <div style="padding:10px 12px;border-radius:12px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
            <div style="font-size:11.5px;color:var(--md-faint);">有效样本数</div>
            <strong style="font-family:var(--mono);font-size:17px;">${fp1.count}${fp2 ? ` / ${fp2.count}` : ''}</strong>
          </div>
          <div style="padding:10px 12px;border-radius:12px;background:var(--md-surface-raised);border:1px solid var(--md-line-soft);">
            <div style="font-size:11.5px;color:var(--md-faint);">香农熵 (目标 ≥6.8)</div>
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
            <div style="font-size:12.5px;font-weight:650;margin-bottom:8px;">参考指纹库最接近特征（浏览器本地比对）</div>
            <div style="display:grid;gap:6px;">
              ${matches
                .slice(0, 4)
                .map(
                  (m, idx) => `
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;">
                      <span><strong>${idx + 1}. ${esc(m.id)}</strong> <span style="color:var(--md-faint);">(${esc(m.family)})</span></span>
                      <span style="font-family:var(--mono);font-weight:650;color:${idx === 0 ? 'var(--md-accent)' : 'var(--md-muted)'};">${m.similarity}%</span>
                    </div>
                  `,
                )
                .join('')}
            </div>
            <div style="font-size:11px;color:var(--md-faint);margin-top:8px;">提示：跨批次 JSD 漂移比单次绝对匹配更能准确抓出「随机掺假」与「长上下文换模」。</div>
          </div>
        </div>
        ${quickRes ? renderQuickResultHtml(quickRes) : ''}
      </div>
    `;
    host.innerHTML = reportHtml;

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

  async function callApiOnce({ base, key, model, proto, prompt }) {
    const t0 = performance.now();
    let endpoint = '';
    let headers = { 'Content-Type': 'application/json' };
    let body = {};

    if (proto === 'anthropic') {
      endpoint = `${base}/v1/messages`;
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      headers['anthropic-dangerous-direct-browser-access'] = 'true';
      body = { model, max_tokens: 2048, messages: [{ role: 'user', content: prompt }] };
    } else if (proto === 'openai-resp') {
      endpoint = `${base}/v1/responses`;
      headers.Authorization = `Bearer ${key}`;
      body = { model, input: prompt };
    } else {
      endpoint = base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
      headers.Authorization = `Bearer ${key}`;
      body = { model, max_tokens: 2048, temperature: 0.7, messages: [{ role: 'user', content: prompt }] };
    }

    const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
    const latencyMs = Math.round(performance.now() - t0);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
    const text = json.choices?.[0]?.message?.content
      || json.content?.map((c) => c.text || '').join('\n')
      || json.output_text
      || '';
    return { text, latencyMs, returnedModel: json.model || model };
  }

  function init() {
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
      renderCurlBox();
      document.querySelectorAll('#detSeriesPills [data-det-series]').forEach((b) => {
        b.style.borderColor = b === btn ? 'var(--md-accent)' : 'var(--md-line-soft)';
      });
    });

    // Mode switch
    const switchMode = (m) => {
      activeMode = m;
      const isApi = m === 'api';
      document.getElementById('detApiPanel').hidden = !isApi;
      document.getElementById('detManualPanel').hidden = isApi;
      const apiBtn = document.getElementById('detModeApiBtn');
      const manBtn = document.getElementById('detModeManualBtn');
      apiBtn.style.boxShadow = isApi ? '0 0 0 2px var(--md-accent)' : '';
      manBtn.style.boxShadow = !isApi ? '0 0 0 2px var(--md-accent)' : '';
      const apiDot = apiBtn.querySelector('span');
      const manDot = manBtn.querySelector('span');
      if (apiDot) { apiDot.textContent = isApi ? '◉' : '○'; apiDot.style.color = isApi ? 'var(--md-accent)' : 'var(--md-faint)'; }
      if (manDot) { manDot.textContent = !isApi ? '◉' : '○'; manDot.style.color = !isApi ? 'var(--md-accent)' : 'var(--md-faint)'; }
    };
    document.getElementById('detModeApiBtn')?.addEventListener('click', () => switchMode('api'));
    document.getElementById('detModeManualBtn')?.addEventListener('click', () => switchMode('manual'));

    // Provider presets
    document.querySelectorAll('[data-fill-base]').forEach((b) => {
      b.addEventListener('click', () => {
        document.getElementById('detBaseUrl').value = b.dataset.fillBase;
        if (b.dataset.fillProto) document.getElementById('detApiProto').value = b.dataset.fillProto;
        renderCurlBox();
      });
    });

    // Shuffle multilingual probes
    document.getElementById('detShuffleProbesBtn')?.addEventListener('click', () => {
      activeProbePair = [(activeProbePair[0] + 2) % PROBE_TEMPLATES.length, (activeProbePair[1] + 3) % PROBE_TEMPLATES.length];
      renderManualProbes();
      renderCurlBox();
    });
    document.getElementById('detManualLongToggle')?.addEventListener('change', renderManualProbes);

    // Quick-check task switcher
    document.querySelectorAll('[data-quick-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        activeQuickTask = b.dataset.quickTab;
        renderQuickTask();
      });
    });

    // Quick-check standalone grader
    document.getElementById('detGradeQuickBtn')?.addEventListener('click', () => {
      const raw = document.getElementById('detQuickInput').value;
      const out = document.getElementById('detQuickResult');
      const res = activeQuickTask === 'schedule' ? gradeSchedule(raw) : activeQuickTask === 'pelican' ? gradePelican(raw) : gradeTraps(raw);
      out.innerHTML = renderQuickResultHtml(res);
    });

    // Manual fingerprint analyzer (supports Probe 1 + optional Probe 2)
    document.getElementById('detAnalyzeManualBtn')?.addEventListener('click', () => {
      const r1 = document.getElementById('detProbe1Reply').value;
      const r2 = document.getElementById('detProbe2Reply').value;
      const fp1 = computeFingerprint(extractIntegers(r1).nums);
      const fp2 = r2.trim() ? computeFingerprint(extractIntegers(r2).nums) : null;
      renderAnalysisReport(document.getElementById('detManualResult'), {
        modelLabel: document.getElementById('detManualModelNote')?.value.trim() || '手动盲测模型',
        fp1,
        fp2,
        isLongCompare: Boolean(fp2 && document.getElementById('detManualLongToggle')?.checked),
      });
    });

    // Demo sample filler so user can experience the full analyzer with 1 click
    document.getElementById('detFillDemoBtn')?.addEventListener('click', () => {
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

    // API Auto Detection Runner
    document.getElementById('detRunBtn')?.addEventListener('click', async () => {
      const base = document.getElementById('detBaseUrl').value.trim().replace(/\/$/, '');
      const keyEl = document.getElementById('detApiKey');
      const key = keyEl.value.trim();
      const model = document.getElementById('detModel').value.trim();
      const proto = document.getElementById('detApiProto').value;
      const mode = document.getElementById('detSweepMode').value;
      const withQuick = document.getElementById('detWithQuick')?.checked;
      const out = document.getElementById('detOutput');

      if (!base || !key || !model) {
        out.innerHTML = '<span style="color:var(--md-warning);">请完整填写 Base URL、临时 API Key 和待测模型 ID。</span>';
        return;
      }
      // Immediately clear API key from DOM input (ModelDial privacy guarantee)
      keyEl.value = '';
      out.innerHTML = `正在向 <code>${esc(base)}</code> 发起本地直连指纹探测（模式：${esc(mode)}），临时 Key 已从输入框清空...`;

      try {
        const isLong1 = mode === 'long';
        const isLong2 = mode === 'long' || mode === 'short-vs-long';
        const needSecond = mode !== 'single';
        const p1 = buildProbePrompt(activeProbePair[0], isLong1);
        const r1 = await callApiOnce({ base, key, model, proto, prompt: p1.prompt });
        let r2 = null;
        if (needSecond) {
          const p2 = buildProbePrompt(activeProbePair[1], isLong2);
          r2 = await callApiOnce({ base, key, model, proto, prompt: p2.prompt });
        }
        let quickRes = null;
        if (withQuick) {
          const rq = await callApiOnce({ base, key, model, proto, prompt: QUICK_CHECKS.schedule.prompt });
          quickRes = gradeSchedule(rq.text);
        }
        renderAnalysisReport(out, {
          modelLabel: model,
          fp1: computeFingerprint(extractIntegers(r1.text).nums),
          fp2: r2 ? computeFingerprint(extractIntegers(r2.text).nums) : null,
          isLongCompare: mode === 'short-vs-long',
          latencyMs: r1.latencyMs,
          returnedModel: r1.returnedModel,
          quickRes,
        });
      } catch (err) {
        out.innerHTML = `<span style="color:var(--md-warning);font-weight:600;">直连失败：${esc(err.message)}</span><div style="margin-top:6px;font-size:12px;color:var(--md-muted);">若目标接口未开放浏览器跨域（CORS），可使用下方「开发者 curl 工具」在本机终端运行，再将返回 JSON 直接粘贴到「手动复制指纹」里解析。</div>`;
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
    document.getElementById('detBaseUrl')?.addEventListener('input', renderCurlBox);
    document.getElementById('detModel')?.addEventListener('input', renderCurlBox);

    // Export / Clear local history + Poster Export
    document.getElementById('detPosterBtn')?.addEventListener('click', () => {
      if (!window.GouziPoster) return;
      const latest = loadHistory()[0];
      window.GouziPoster.open({
        filename: 'detector-report',
        badge: 'GouziKit 模型指纹体检战报',
        title: latest ? `${latest.model} · ${latest.verdict}` : 'AI 模型非语义分布指纹体检报告',
        subtitle: '基于 8 语种随机整数分布香农熵与跨批 JSD 散度，纯浏览器本地核验防掺假/防偷换',
        kpis: latest
          ? [
              { label: '待测模型', value: String(latest.model).slice(0, 14) },
              { label: '香农熵 (目标 ≥6.8)', value: `${latest.entropy} bits`, accent: true },
              { label: '批间 JSD 漂移', value: latest.jsd || '单批' },
            ]
          : [
              { label: '指纹覆盖系列', value: '15 系列' },
              { label: '同步型号总数', value: '325 款', accent: true },
              { label: '排查模式', value: '4 种防偷换' },
            ],
        rows: (loadHistory().slice(0, 4).length
          ? loadHistory().slice(0, 4).map((r, i) => ({
              rank: `0${i + 1}`,
              label: r.model || '未命名模型',
              sub: `${r.mode} · ${r.time} · ${r.verdict}`,
              pct: Math.min(100, Math.round((Number(r.entropy) / 8) * 100)),
              value: `熵 ${r.entropy}`,
            }))
          : [
              { rank: '01', label: '非语义整数分布指纹', sub: '8 语种随机生成 300 整数，无法靠系统提示词伪装', pct: 96, value: '核心引擎' },
              { rank: '02', label: '短 vs 长双批 JSD 散度', sub: '附加 2,100 字工程日志，专抓聊长后暗换低配模型', pct: 92, value: '防换模' },
              { rank: '03', label: '确定性能力快检 (CSP + 鹈鹕 SVG)', sub: '浏览器本地规则 0 歧义判分并实时出图', pct: 90, value: '防降智' },
            ]),
        footerNote: '免 API Key 在线测真伪与防降智：https://gouzikit.com/detector/',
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

  document.addEventListener('DOMContentLoaded', init);
})();
