/**
 * GouziKit Precision Instrument SVG Charts (ModelDial exact geometry)
 * - renderPrecisionDial(): 0-100 tachometer ticks + segmented #345de3 arcs + #1f2328 needle
 * - renderRadar(): 5-axis polygon radar (single or dual model)
 * - renderPareto(): Log-scale cost vs score scatter plot with Pareto curve
 * - renderSubscriptionBars(): Grouped API-equivalent value bars
 */
(() => {
  'use strict';

  const AXES = [
    { key: 'coding', label: '工程编码' },
    { key: 'agent', label: '自主交付' },
    { key: 'reasoning', label: '深度推理' },
    { key: 'webdev', label: '前端视觉' },
    { key: 'antiHallucination', label: '抗幻觉' },
  ];

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function polar(cx, cy, r, deg) {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  }

  function arcPath(cx, cy, r, a0, a1) {
    const [sx, sy] = polar(cx, cy, r, a0);
    const [ex, ey] = polar(cx, cy, r, a1);
    const large = a1 - a0 > 180 ? 1 : 0;
    return `M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }

  /* ModelDial Signature Precision Tachometer Dial (0..100 ticks, #345de3 segments, #1f2328 pointer) */
  function renderPrecisionDial(model) {
    const cx = 220;
    const cy = 148;
    const r = 92;
    const startDeg = -132;
    const endDeg = 132;
    const span = endDeg - startDeg;
    const gap = 5;
    const segSpan = (span - gap * (AXES.length - 1)) / AXES.length;

    // 0..100 precision ticks inside the ring
    const ticks = [];
    for (let v = 0; v <= 100; v += 4) {
      const deg = startDeg + (span * v) / 100;
      const major = v % 20 === 0;
      const [x1, y1] = polar(cx, cy, r - 12, deg);
      const [x2, y2] = polar(cx, cy, r - (major ? 22 : 17), deg);
      ticks.push(
        `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${major ? 'var(--md-faint)' : 'var(--md-line-strong)'}" stroke-width="${major ? 1.3 : 0.9}"/>`,
      );
      if (major) {
        const [tx, ty] = polar(cx, cy, r - 33, deg);
        ticks.push(
          `<text x="${tx.toFixed(1)}" y="${(ty + 3.5).toFixed(1)}" text-anchor="middle" fill="var(--md-faint)" font-family="var(--mono)" font-size="10" font-weight="500">${v}</text>`,
        );
      }
    }

    // 5 outer segmented score arcs in #345de3 with refined watchmaking round caps
    const arcs = AXES.map((ax, i) => {
      const a0 = startDeg + i * (segSpan + gap) + 1.5;
      const a1 = a0 + segSpan - 3;
      const val = Math.max(0, Math.min(100, model.scores[ax.key] || 0));
      const fillA1 = a0 + ((a1 - a0) * val) / 100;
      const mid = (a0 + a1) / 2;
      const [lx, ly] = polar(cx, cy, r + 30, mid);
      const anchor = mid < -30 ? 'end' : mid > 30 ? 'start' : 'middle';
      return `
        <path d="${arcPath(cx, cy, r, a0, a1)}" fill="none" stroke="var(--md-card-strong)" stroke-width="10.5" stroke-linecap="round"/>
        <path d="${arcPath(cx, cy, r, a0, fillA1)}" fill="none" stroke="var(--md-accent)" stroke-width="10.5" stroke-linecap="round"/>
        <text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" fill="var(--md-muted)" font-size="11.5" font-weight="500">${esc(ax.label)}</text>
        <text x="${lx.toFixed(1)}" y="${(ly + 13).toFixed(1)}" text-anchor="${anchor}" fill="var(--md-ink)" font-family="var(--mono)" font-size="12.5" font-weight="650">${val.toFixed(1)}</text>
      `;
    }).join('');

    // Crisp dark pointer needle + indicator dot along outer rim at overall score
    const needleDeg = startDeg + (span * Math.max(0, Math.min(100, model.scores.overall))) / 100;
    const [p1x, p1y] = polar(cx, cy, r - 22, needleDeg);
    const [p2x, p2y] = polar(cx, cy, r + 8, needleDeg);

    return `
      <svg viewBox="0 0 440 264" width="100%" height="260" role="img" aria-label="${esc(model.name)} 精密能力拨盘">
        ${ticks.join('')}
        ${arcs}
        <line x1="${p1x.toFixed(1)}" y1="${p1y.toFixed(1)}" x2="${p2x.toFixed(1)}" y2="${p2y.toFixed(1)}" stroke="var(--md-ink)" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="${p2x.toFixed(1)}" cy="${p2y.toFixed(1)}" r="3.2" fill="var(--md-accent)" stroke="var(--md-page)" stroke-width="1.5"/>
        <text x="${cx}" y="${cy + 12}" text-anchor="middle" fill="var(--md-ink)" font-size="42" font-weight="700" letter-spacing="-0.035em">${model.scores.overall.toFixed(1)}</text>
        <text x="${cx}" y="${cy + 33}" text-anchor="middle" fill="var(--md-faint)" font-size="12" font-weight="500">综合指数</text>
        <text x="${cx}" y="250" text-anchor="middle" fill="var(--md-ink)" font-size="14" font-weight="650">${esc(model.name)} · ${esc(model.vendor)}</text>
      </svg>
    `;
  }

  function renderRadar(modelA, modelB = null, size = 230) {
    const vbW = size + 96;
    const vbH = size + 16;
    const cx = vbW / 2;
    const cy = vbH / 2 + 4;
    const r = size * 0.34;
    const rings = [0.4, 0.7, 1.0];

    const poly = (sc) =>
      AXES.map((ax, i) => {
        const frac = Math.max(0.15, Math.min(1, ((sc[ax.key] || 60) - 50) / 50));
        const [x, y] = polar(cx, cy, r * frac, (360 / AXES.length) * i);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');

    const grid = rings
      .map((f) => {
        const pts = AXES.map((_, i) => polar(cx, cy, r * f, (360 / AXES.length) * i).map((n) => n.toFixed(1)).join(',')).join(' ');
        return `<polygon points="${pts}" fill="none" stroke="var(--md-line)" stroke-width="1"/>`;
      })
      .join('');

    const spokes = AXES.map((ax, i) => {
      const deg = (360 / AXES.length) * i;
      const [x, y] = polar(cx, cy, r, deg);
      const [lx, ly] = polar(cx, cy, r + 16, deg);
      const anchor = lx < cx - 8 ? 'end' : lx > cx + 8 ? 'start' : 'middle';
      return `
        <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--md-line)" stroke-width="1"/>
        <text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${anchor}" fill="var(--md-muted)" font-size="11.5" font-weight="550">${esc(ax.label)}</text>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${vbW} ${vbH}" width="100%" height="${size}" role="img" aria-label="五维能力雷达图">
        ${grid}
        ${spokes}
        <polygon points="${poly(modelA.scores)}" fill="var(--md-accent)" fill-opacity="0.16" stroke="var(--md-accent)" stroke-width="2"/>
        ${modelB ? `<polygon points="${poly(modelB.scores)}" fill="var(--md-ink)" fill-opacity="0.1" stroke="var(--md-ink)" stroke-width="2" stroke-dasharray="4 3"/>` : ''}
      </svg>
    `;
  }

  function renderPareto({ models, boardKey = 'overall', selectedId, currency = 'USD', fxRate = 7.2 }) {
    const W = 760;
    const H = 340;
    const pad = { top: 24, right: 34, bottom: 44, left: 48 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const minCost = 0.08;
    const maxCost = 28;
    const logMin = Math.log10(minCost);
    const logMax = Math.log10(maxCost);
    const vals = models.map((m) => m.scores[boardKey] || m.scores.overall);
    const minScore = Math.max(60, Math.floor(Math.min(...vals) - 3));
    const maxScore = Math.min(98, Math.ceil(Math.max(...vals) + 2));

    const sx = (usd) => pad.left + ((Math.log10(Math.max(minCost, Math.min(maxCost, usd || 0.1))) - logMin) / (logMax - logMin)) * iw;
    const sy = (sc) => pad.top + ih - ((sc - minScore) / (maxScore - minScore)) * ih;

    const sorted = [...models].sort((a, b) => a.blendedUsd - b.blendedUsd || b.scores[boardKey] - a.scores[boardKey]);
    const frontier = [];
    let best = -Infinity;
    for (const m of sorted) {
      if (m.scores[boardKey] > best) {
        frontier.push(m);
        best = m.scores[boardKey];
      }
    }

    const linePath = frontier.map((m, i) => `${i === 0 ? 'M' : 'L'} ${sx(m.blendedUsd).toFixed(1)} ${sy(m.scores[boardKey]).toFixed(1)}`).join(' ');
    const areaPath = frontier.length
      ? `${linePath} L ${sx(frontier[frontier.length - 1].blendedUsd).toFixed(1)} ${(pad.top + ih).toFixed(1)} L ${sx(frontier[0].blendedUsd).toFixed(1)} ${(pad.top + ih).toFixed(1)} Z`
      : '';

    const xTicks = [0.1, 0.3, 1, 3, 10, 20];
    const xGrid = xTicks
      .map((v) => {
        const x = sx(v);
        const lbl = currency === 'CNY' ? `¥${(v * fxRate).toFixed(v < 0.3 ? 1 : 0)}` : `$${v}`;
        return `<line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${pad.top + ih}" stroke="var(--md-line-soft)"/><text x="${x.toFixed(1)}" y="${H - 18}" text-anchor="middle" fill="var(--md-faint)" font-family="var(--mono)" font-size="11">${lbl}</text>`;
      })
      .join('');

    const yGrid = [0, 1, 2, 3, 4]
      .map((i) => {
        const v = minScore + ((maxScore - minScore) * i) / 4;
        const y = sy(v);
        return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + iw}" y2="${y.toFixed(1)}" stroke="var(--md-line-soft)"/><text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--md-faint)" font-family="var(--mono)" font-size="11">${v.toFixed(0)}</text>`;
      })
      .join('');

    const placed = [];
    const pts = models
      .map((m) => {
        const x = sx(m.blendedUsd);
        const y = sy(m.scores[boardKey]);
        const isSel = m.id === selectedId;
        const isF = frontier.some((f) => f.id === m.id);
        const showLbl = isSel || isF;
        let ly = y - 11 < pad.top + 12 ? y + 17 : y - 11;
        if (showLbl) {
          if (placed.some((p) => Math.abs(p.x - x) < 78 && Math.abs(p.y - ly) < 15)) ly = y + 18;
          placed.push({ x, y: ly });
        }
        return `
          <g data-pareto-id="${esc(m.id)}" tabindex="0" role="button" aria-label="${esc(m.name)}" style="cursor:pointer;">
            ${isSel ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="var(--md-accent)" fill-opacity="0.16"/>` : ''}
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isSel ? 7.5 : isF ? 5.5 : 4.5}" fill="${isSel || isF ? 'var(--md-accent)' : 'var(--md-faint)'}" stroke="var(--md-surface-raised)" stroke-width="2"/>
            ${showLbl ? `<text x="${x.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="var(--md-ink)" font-size="${isSel ? 11.5 : 10.5}" font-weight="${isSel ? 650 : 500}">${esc(m.name)}</text>` : ''}
          </g>
        `;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="340" role="img" aria-label="表现与消耗帕累托散点图">
        ${xGrid}
        ${yGrid}
        ${areaPath ? `<path d="${areaPath}" fill="var(--md-accent)" fill-opacity="0.06"/>` : ''}
        <path d="${linePath}" fill="none" stroke="var(--md-accent)" stroke-width="2"/>
        <text x="${pad.left + 10}" y="${pad.top + 16}" fill="var(--md-muted)" font-size="11.5" font-weight="550">↖ 高分 · 低耗最优方向</text>
        ${pts}
        <text x="${pad.left + iw / 2}" y="${H - 2}" text-anchor="middle" fill="var(--md-faint)" font-size="11">1M Token 综合单价（对数刻度）</text>
      </svg>
    `;
  }

  function renderTokenEfficiencyScatter({ rows, selectedId, currency = 'USD', fxRate = 7.2 }) {
    const W = 760;
    const H = 340;
    const pad = { top: 24, right: 34, bottom: 44, left: 56 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const minX = 0.08;
    const maxX = 80;
    const minY = 0.08;
    const maxY = 260;
    const sx = (v) => pad.left + ((Math.log10(Math.max(minX, Math.min(maxX, v))) - Math.log10(minX)) / (Math.log10(maxX) - Math.log10(minX))) * iw;
    const sy = (v) => pad.top + ih - ((Math.log10(Math.max(minY, Math.min(maxY, v))) - Math.log10(minY)) / (Math.log10(maxY) - Math.log10(minY))) * ih;

    // Diagonal iso-multiplier lines (1x, 2x, 4x)
    const multLines = [1, 2, 4]
      .map((k) => {
        const x0 = minX;
        const y0 = x0 * k;
        const x1 = Math.min(maxX, maxY / k);
        const y1 = x1 * k;
        return `
          <line x1="${sx(x0).toFixed(1)}" y1="${sy(y0).toFixed(1)}" x2="${sx(x1).toFixed(1)}" y2="${sy(y1).toFixed(1)}" stroke="var(--md-line)" stroke-dasharray="4 4"/>
          <text x="${(sx(x1) - 4).toFixed(1)}" y="${(sy(y1) - 5).toFixed(1)}" text-anchor="end" fill="var(--md-faint)" font-family="var(--mono)" font-size="10.5">${k}×</text>
        `;
      })
      .join('');

    const ticks = [0.1, 0.5, 2, 10, 40];
    const xGrid = ticks
      .map((v) => `<line x1="${sx(v).toFixed(1)}" y1="${pad.top}" x2="${sx(v).toFixed(1)}" y2="${pad.top + ih}" stroke="var(--md-line-soft)"/><text x="${sx(v).toFixed(1)}" y="${H - 18}" text-anchor="middle" fill="var(--md-faint)" font-family="var(--mono)" font-size="11">${currency === 'CNY' ? '¥' + (v * fxRate).toFixed(v < 1 ? 1 : 0) : '$' + v}</text>`)
      .join('');
    const yGrid = [0.2, 1, 5, 25, 100]
      .map((v) => `<line x1="${pad.left}" y1="${sy(v).toFixed(1)}" x2="${pad.left + iw}" y2="${sy(v).toFixed(1)}" stroke="var(--md-line-soft)"/><text x="${pad.left - 8}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end" fill="var(--md-faint)" font-family="var(--mono)" font-size="11">${currency === 'CNY' ? '¥' + (v * fxRate).toFixed(0) : '$' + v}</text>`)
      .join('');

    const placed = [];
    const pts = rows
      .map((r, idx) => {
        const x = sx(r.priceOutUsd);
        const y = sy(r.effOutUsd);
        const isSel = r.id === selectedId;
        const showLbl = isSel || idx < 6;
        let ly = y - 10;
        if (showLbl) {
          if (placed.some((p) => Math.abs(p.x - x) < 78 && Math.abs(p.y - ly) < 15)) ly = y + 17;
          placed.push({ x, y: ly });
        }
        return `
          <g data-eff-id="${esc(r.id)}" style="cursor:pointer;">
            ${isSel ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12" fill="var(--md-accent)" fill-opacity="0.16"/>` : ''}
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isSel ? 7 : 5}" fill="${isSel ? 'var(--md-accent)' : 'var(--md-ink)'}" opacity="${isSel ? 1 : 0.72}" stroke="var(--md-surface-raised)" stroke-width="1.8"/>
            ${showLbl ? `<text x="${x.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="var(--md-ink)" font-size="10.5" font-weight="${isSel ? 650 : 500}">${esc(r.name)}</text>` : ''}
          </g>
        `;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="340" role="img" aria-label="官方输出标价与等效输出价双对数散点图">
        ${xGrid}${yGrid}${multLines}${pts}
        <text x="${pad.left + iw / 2}" y="${H - 2}" text-anchor="middle" fill="var(--md-faint)" font-size="11">官方输出标价 / 1M（横轴） → 含思考等效输出价 / 1M（纵轴，越低越省）</text>
      </svg>
    `;
  }

  function renderScoreRing(score, grade) {
    const r = 56;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, score));
    const offset = c * (1 - clamped / 100);
    const stroke = clamped >= 85 ? 'var(--md-positive)' : clamped >= 65 ? 'var(--md-accent)' : 'var(--md-warning)';
    return `
      <svg viewBox="0 0 150 150" width="146" height="146" role="img" aria-label="环境评分 ${clamped}">
        <circle cx="75" cy="75" r="${r}" fill="none" stroke="var(--md-card-strong)" stroke-width="11"/>
        <circle cx="75" cy="75" r="${r}" fill="none" stroke="${stroke}" stroke-width="11" stroke-linecap="round"
          stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 75 75)"/>
        <text x="75" y="76" text-anchor="middle" fill="var(--md-ink)" font-size="32" font-weight="700" font-family="var(--mono)">${clamped}</text>
        <text x="75" y="96" text-anchor="middle" fill="var(--md-muted)" font-size="12" font-weight="600">评级 ${esc(grade)}</text>
      </svg>
    `;
  }

  function renderMultiRadar(models, size = 246) {
    const palette = ['#345de3', '#1f2328', '#247557', '#d97757', '#7c3aed'];
    const vbW = size + 104;
    const vbH = size + 16;
    const cx = vbW / 2;
    const cy = vbH / 2 + 4;
    const r = size * 0.34;
    const rings = [0.4, 0.7, 1.0];

    const poly = (sc) =>
      AXES.map((ax, i) => {
        const frac = Math.max(0.15, Math.min(1, ((sc[ax.key] || 60) - 50) / 50));
        const [x, y] = polar(cx, cy, r * frac, (360 / AXES.length) * i);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');

    const grid = rings
      .map((f) => `<polygon points="${AXES.map((_, i) => polar(cx, cy, r * f, (360 / AXES.length) * i).map((n) => n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="var(--md-line)" stroke-width="1"/>`)
      .join('');

    const spokes = AXES.map((ax, i) => {
      const deg = (360 / AXES.length) * i;
      const [x, y] = polar(cx, cy, r, deg);
      const [lx, ly] = polar(cx, cy, r + 16, deg);
      const anchor = lx < cx - 8 ? 'end' : lx > cx + 8 ? 'start' : 'middle';
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--md-line)" stroke-width="1"/><text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${anchor}" fill="var(--md-muted)" font-size="11.5" font-weight="550">${esc(ax.label)}</text>`;
    }).join('');

    const polys = models
      .filter((m) => m.evaluated)
      .map((m, idx) => {
        const c = palette[idx % palette.length];
        return `<polygon points="${poly(m.scores)}" fill="${c}" fill-opacity="0.12" stroke="${c}" stroke-width="2" ${idx > 0 ? 'stroke-dasharray="5 3"' : ''}/>`;
      })
      .join('');

    return `<svg viewBox="0 0 ${vbW} ${vbH}" width="100%" height="${size}" role="img" aria-label="多模型五维叠加雷达图">${grid}${spokes}${polys}</svg>`;
  }

  function renderLatencyBars(statuses) {
    const items = statuses.map((s) => ({ name: s.name.split(' ')[0], ms: typeof s.latencyMs === 'number' ? s.latencyMs : null, ok: s.indicator === 'none' }));
    const maxMs = Math.max(...items.map((x) => x.ms || 0), 400);
    return items
      .map((it) => {
        const pct = it.ms !== null ? Math.max(8, Math.min(100, (it.ms / maxMs) * 100)) : 0;
        const barColor = !it.ok ? 'var(--md-warning)' : (it.ms || 0) > 600 ? 'var(--md-warning)' : 'var(--md-accent)';
        return `
          <div style="margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;font-variant-numeric:tabular-nums;">
              <strong>${esc(it.name)}</strong>
              <span style="font-family:var(--mono);color:var(--md-muted);">${it.ms !== null ? it.ms + ' ms' : '等待探测'}</span>
            </div>
            <div style="height:8px;border-radius:4px;background:var(--md-card-strong);overflow:hidden;">
              <div style="width:${pct.toFixed(0)}%;height:100%;background:${barColor};border-radius:4px;"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* Screenshot 3: 24h / 30d Health Area+Line Trend Chart with Dashed Baseline */
  function renderStatusTrendSvg(points, baseline = 82, labels = ['24 小时前', '12 小时前', '当前']) {
    const W = 720;
    const H = 220;
    const pad = { top: 20, right: 66, bottom: 32, left: 44 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;
    const minY = 50;
    const maxY = 100;

    const sx = (i) => pad.left + (i / Math.max(1, points.length - 1)) * iw;
    const sy = (v) => pad.top + ih - ((Math.max(minY, Math.min(maxY, v)) - minY) / (maxY - minY)) * ih;

    const lineD = points.map((v, i) => `${i === 0 ? 'M' : 'L'} ${sx(i).toFixed(1)} ${sy(v).toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${sx(points.length - 1).toFixed(1)} ${(pad.top + ih).toFixed(1)} L ${sx(0).toFixed(1)} ${(pad.top + ih).toFixed(1)} Z`;
    const baseY = sy(baseline);

    const yGrid = [50, 75, 100]
      .map((v) => `<line x1="${pad.left}" y1="${sy(v).toFixed(1)}" x2="${pad.left + iw}" y2="${sy(v).toFixed(1)}" stroke="var(--md-line-soft)" stroke-dasharray="3 3"/><text x="${pad.left - 8}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end" fill="var(--md-faint)" font-family="var(--mono)" font-size="10.5">${v}%</text>`)
      .join('');

    const dots = points
      .map((v, i) => `<circle cx="${sx(i).toFixed(1)}" cy="${sy(v).toFixed(1)}" r="${i === points.length - 1 ? 4 : 2.3}" fill="${v < baseline - 8 ? 'var(--md-warning)' : '#384654'}" stroke="var(--md-surface-raised)" stroke-width="1.4"/>`)
      .join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="24 小时稳定性走势图">
        <defs>
          <linearGradient id="stAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#247557" stop-opacity="0.14"/>
            <stop offset="100%" stop-color="#247557" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${yGrid}
        <path d="${areaD}" fill="url(#stAreaGrad)"/>
        <line x1="${pad.left}" y1="${baseY.toFixed(1)}" x2="${pad.left + iw}" y2="${baseY.toFixed(1)}" stroke="var(--md-faint)" stroke-dasharray="4 4" stroke-width="1.2"/>
        <text x="${pad.left + iw + 6}" y="${(baseY + 4).toFixed(1)}" fill="var(--md-muted)" font-size="10.5">平时 ${baseline}%</text>
        <path d="${lineD}" fill="none" stroke="#384654" stroke-width="2" stroke-linejoin="round"/>
        ${dots}
        <text x="${pad.left}" y="${H - 8}" fill="var(--md-faint)" font-size="10.5">${esc(labels[0])}</text>
        <text x="${pad.left + iw / 2}" y="${H - 8}" text-anchor="middle" fill="var(--md-faint)" font-size="10.5">${esc(labels[1])}</text>
        <text x="${pad.left + iw}" y="${H - 8}" text-anchor="end" fill="var(--md-faint)" font-size="10.5">${esc(labels[2])}</text>
      </svg>
    `;
  }

  /* Screenshot 4: 14-Day P25-P75 Shaded Band + Median Dashed Line + Teal Polyline */
  function renderSpeedBandChart({ points, dates, p25, median, p75, unit = 'tok/s' }) {
    const W = 1140;
    const H = 240;
    const pad = { top: 22, right: 74, bottom: 34, left: 48 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const allV = [...points, p25, p75];
    const minY = Math.max(0, Math.floor((Math.min(...allV) * 0.8) / 5) * 5);
    const maxY = Math.ceil((Math.max(...allV) * 1.15) / 5) * 5 || 100;

    const sx = (i) => pad.left + (i / Math.max(1, points.length - 1)) * iw;
    const sy = (v) => pad.top + ih - ((v - minY) / Math.max(1, maxY - minY)) * ih;

    const ySteps = 3;
    const yGrid = Array.from({ length: ySteps + 1 }, (_, i) => {
      const v = minY + ((maxY - minY) * i) / ySteps;
      return `<line x1="${pad.left}" y1="${sy(v).toFixed(1)}" x2="${pad.left + iw}" y2="${sy(v).toFixed(1)}" stroke="var(--md-line-soft)" stroke-dasharray="3 3"/><text x="${pad.left - 8}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end" fill="var(--md-faint)" font-family="var(--mono)" font-size="10.5">${v < 10 ? v.toFixed(1) : Math.round(v)}</text>`;
    }).join('');

    const bandTop = sy(p75);
    const bandBot = sy(p25);
    const medY = sy(median);
    const lineD = points.map((v, i) => `${i === 0 ? 'M' : 'L'} ${sx(i).toFixed(1)} ${sy(v).toFixed(1)}`).join(' ');

    const dots = points
      .map((v, i) => {
        const last = i === points.length - 1;
        return `${last ? `<circle cx="${sx(i).toFixed(1)}" cy="${sy(v).toFixed(1)}" r="8" fill="#177867" fill-opacity="0.18"/>` : ''}<circle cx="${sx(i).toFixed(1)}" cy="${sy(v).toFixed(1)}" r="${last ? 4.2 : 2.6}" fill="#177867" stroke="var(--md-surface-raised)" stroke-width="1.5"/>`;
      })
      .join('');

    const xLabels = dates
      .map((d, i) => (i % 2 === 0 || i === dates.length - 1 ? `<text x="${sx(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--md-faint)" font-family="var(--mono)" font-size="10.5">${esc(d)}</text>` : ''))
      .join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="14 日实测区间走势图">
        ${yGrid}
        <rect x="${pad.left}" y="${bandTop.toFixed(1)}" width="${iw}" height="${Math.max(4, bandBot - bandTop).toFixed(1)}" fill="#177867" fill-opacity="0.09" rx="3"/>
        <line x1="${pad.left}" y1="${bandTop.toFixed(1)}" x2="${pad.left + iw}" y2="${bandTop.toFixed(1)}" stroke="#177867" stroke-opacity="0.24"/>
        <line x1="${pad.left}" y1="${bandBot.toFixed(1)}" x2="${pad.left + iw}" y2="${bandBot.toFixed(1)}" stroke="#177867" stroke-opacity="0.24"/>
        <line x1="${pad.left}" y1="${medY.toFixed(1)}" x2="${pad.left + iw}" y2="${medY.toFixed(1)}" stroke="#177867" stroke-opacity="0.48" stroke-dasharray="4 4"/>
        <text x="${pad.left + iw + 6}" y="${(bandTop + 4).toFixed(1)}" fill="var(--md-faint)" font-family="var(--mono)" font-size="10.5">P75 ${p75}</text>
        <text x="${pad.left + iw + 6}" y="${(medY + 4).toFixed(1)}" fill="#177867" font-family="var(--mono)" font-size="10.5" font-weight="650">中位 ${median}</text>
        <text x="${pad.left + iw + 6}" y="${(bandBot + 4).toFixed(1)}" fill="var(--md-faint)" font-family="var(--mono)" font-size="10.5">P25 ${p25}</text>
        <path d="${lineD}" fill="none" stroke="#177867" stroke-width="2" stroke-linejoin="round"/>
        ${dots}
        ${xLabels}
        <text x="${pad.left - 8}" y="12" text-anchor="end" fill="var(--md-faint)" font-family="var(--mono)" font-size="10">${esc(unit)}</text>
      </svg>
    `;
  }

  window.GouziCharts = {
    AXES,
    renderPrecisionDial,
    renderRadar,
    renderMultiRadar,
    renderPareto,
    renderTokenEfficiencyScatter,
    renderScoreRing,
    renderLatencyBars,
    renderStatusTrendSvg,
    renderSpeedBandChart,
  };
})();
