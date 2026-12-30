/**
 * GouziKit Pure SVG Visualization Engine (zero dependencies)
 * - renderDialGauge(): ModelDial-style 5-axis radial arc dial gauge with center score
 * - renderRadarChart(): OpenCompass/AA-style 5-axis polygon radar (supports 1 or 2 overlaid models)
 * - renderParetoScatter(): ModelDial + Artificial Analysis log-scale cost vs score Pareto scatter plot
 */
(() => {
  'use strict';

  const AXES = [
    { key: 'coding', label: '工程编码' },
    { key: 'agent', label: 'Agent 自主' },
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

  function polar(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  }

  function arcPath(cx, cy, r, startDeg, endDeg) {
    const [sx, sy] = polar(cx, cy, r, startDeg);
    const [ex, ey] = polar(cx, cy, r, endDeg);
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }

  function renderDialGauge(model) {
    const cx = 190;
    const cy = 128;
    const r = 82;
    const startTotal = -118;
    const endTotal = 118;
    const span = endTotal - startTotal;
    const segGap = 4;
    const segSpan = (span - segGap * (AXES.length - 1)) / AXES.length;

    const segments = AXES.map((ax, i) => {
      const a0 = startTotal + i * (segSpan + segGap);
      const a1 = a0 + segSpan;
      const val = Math.max(0, Math.min(100, model.scores[ax.key] || 0));
      const fillEnd = a0 + (segSpan * val) / 100;
      const mid = (a0 + a1) / 2;
      const [lx, ly] = polar(cx, cy, r + 26, mid);
      const anchor = mid < -25 ? 'end' : mid > 25 ? 'start' : 'middle';
      return `
        <path d="${arcPath(cx, cy, r, a0, a1)}" fill="none" stroke="var(--border)" stroke-width="11" stroke-linecap="round"/>
        <path d="${arcPath(cx, cy, r, a0, fillEnd)}" fill="none" stroke="${esc(model.vendorColor || 'var(--accent)')}" stroke-width="11" stroke-linecap="round"/>
        <text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" fill="var(--ink-secondary)" font-size="11" font-weight="600">${esc(ax.label)}</text>
        <text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" text-anchor="${anchor}" fill="var(--ink)" font-size="11.5" font-weight="750">${val.toFixed(1)}</text>
      `;
    }).join('');

    // Needle angle based on overall score (55..95 mapped across dial)
    const norm = Math.max(0, Math.min(1, (model.scores.overall - 55) / 40));
    const needleDeg = startTotal + span * norm;
    const [nx, ny] = polar(cx, cy, r - 18, needleDeg);

    return `
      <svg viewBox="0 0 380 198" width="100%" height="196" role="img" aria-label="${esc(model.name)} 五维能力拨盘">
        <path d="${arcPath(cx, cy, r - 14, startTotal, endTotal)}" fill="none" stroke="var(--border)" stroke-width="1" stroke-dasharray="3 4"/>
        ${segments}
        <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" opacity="0.28"/>
        <circle cx="${cx}" cy="${cy}" r="4.5" fill="var(--ink)" opacity="0.35"/>
        <text x="${cx}" y="${cy + 34}" text-anchor="middle" fill="var(--ink)" font-size="30" font-weight="800">${model.scores.overall.toFixed(1)}</text>
        <text x="${cx}" y="${cy + 52}" text-anchor="middle" fill="var(--ink-muted)" font-size="11.5" font-weight="600">${esc(model.name)} · 综合指数</text>
      </svg>
    `;
  }

  function renderRadarChart(modelA, modelB = null, size = 210) {
    const vbW = size + 76;
    const vbH = size + 10;
    const cx = vbW / 2;
    const cy = vbH / 2 + 4;
    const r = size * 0.33;
    const rings = [0.4, 0.7, 1.0];

    const polyPoints = (scores) =>
      AXES.map((ax, i) => {
        const angle = (360 / AXES.length) * i;
        const frac = Math.max(0.15, Math.min(1, (scores[ax.key] - 50) / 50));
        const [x, y] = polar(cx, cy, r * frac, angle);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');

    const gridSvg = rings
      .map((f) => {
        const pts = AXES.map((_, i) => {
          const [x, y] = polar(cx, cy, r * f, (360 / AXES.length) * i);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');
        return `<polygon points="${pts}" fill="none" stroke="var(--border)" stroke-width="1"/>`;
      })
      .join('');

    const spokesSvg = AXES.map((ax, i) => {
      const angle = (360 / AXES.length) * i;
      const [x, y] = polar(cx, cy, r, angle);
      const [lx, ly] = polar(cx, cy, r + 15, angle);
      const anchor = lx < cx - 8 ? 'end' : lx > cx + 8 ? 'start' : 'middle';
      return `
        <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1"/>
        <text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="${anchor}" fill="var(--ink-secondary)" font-size="11" font-weight="600">${esc(ax.label)}</text>
      `;
    }).join('');

    const polyA = `<polygon points="${polyPoints(modelA.scores)}" fill="var(--accent)" fill-opacity="0.2" stroke="var(--accent)" stroke-width="2"/>`;
    const polyB = modelB
      ? `<polygon points="${polyPoints(modelB.scores)}" fill="var(--ok)" fill-opacity="0.18" stroke="var(--ok)" stroke-width="2" stroke-dasharray="4 2"/>`
      : '';

    return `
      <svg viewBox="0 0 ${vbW} ${vbH}" width="100%" height="${size}" role="img" aria-label="五维能力雷达图">
        ${gridSvg}
        ${spokesSvg}
        ${polyA}
        ${polyB}
      </svg>
    `;
  }

  function renderParetoScatter({ models, boardKey, selectedId, currency, fxRate }) {
    const W = 740;
    const H = 320;
    const pad = { top: 22, right: 32, bottom: 42, left: 48 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const minCost = 0.08;
    const maxCost = 28;
    const logMin = Math.log10(minCost);
    const logMax = Math.log10(maxCost);

    const vals = models.map((m) => m.scores[boardKey] || m.scores.overall);
    const minScore = Math.max(60, Math.floor(Math.min(...vals) - 3));
    const maxScore = Math.min(98, Math.ceil(Math.max(...vals) + 2));

    const sx = (usd) => {
      const clamped = Math.max(minCost, Math.min(maxCost, usd || 0.1));
      return pad.left + ((Math.log10(clamped) - logMin) / (logMax - logMin)) * iw;
    };
    const sy = (score) => pad.top + ih - ((score - minScore) / (maxScore - minScore)) * ih;

    // Compute dynamic Pareto frontier for active boardKey
    const byCost = [...models].sort((a, b) => a.blendedUsd - b.blendedUsd || b.scores[boardKey] - a.scores[boardKey]);
    const frontierPts = [];
    let best = -Infinity;
    for (const m of byCost) {
      const sc = m.scores[boardKey] || m.scores.overall;
      if (sc > best) {
        frontierPts.push(m);
        best = sc;
      }
    }

    const frontierPath = frontierPts
      .map((m, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(m.blendedUsd).toFixed(1)} ${sy(m.scores[boardKey]).toFixed(1)}`)
      .join(' ');

    const xTicks = [0.1, 0.3, 1, 3, 10, 20];
    const xGrid = xTicks
      .map((v) => {
        const x = sx(v);
        const label = currency === 'CNY' ? `¥${(v * fxRate).toFixed(v < 0.3 ? 1 : 0)}` : `$${v}`;
        return `
          <line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${pad.top + ih}" stroke="var(--border)" stroke-dasharray="3 3"/>
          <text x="${x.toFixed(1)}" y="${H - 18}" text-anchor="middle" fill="var(--ink-muted)" font-size="11">${label}</text>
        `;
      })
      .join('');

    const ySteps = 4;
    const yGrid = Array.from({ length: ySteps + 1 }, (_, i) => {
      const v = minScore + ((maxScore - minScore) * i) / ySteps;
      const y = sy(v);
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + iw}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="11">${v.toFixed(0)}</text>
      `;
    }).join('');

    const placedLabels = [];
    const pointsSvg = models
      .map((m) => {
        const x = sx(m.blendedUsd);
        const y = sy(m.scores[boardKey]);
        const isSel = m.id === selectedId;
        const isFront = frontierPts.some((f) => f.id === m.id);
        const r = isSel ? 8.5 : isFront ? 6.5 : 5;
        const showLabel = isSel || isFront;
        let labelY = y - 10 < pad.top + 10 ? y + 16 : y - 10;
        if (showLabel) {
          const overlaps = placedLabels.some((p) => Math.abs(p.x - x) < 76 && Math.abs(p.y - labelY) < 15);
          if (overlaps) labelY = y + 17;
          placedLabels.push({ x, y: labelY });
        }
        return `
          <g class="pareto-dot" data-pareto-id="${esc(m.id)}" tabindex="0" role="button" aria-label="${esc(m.name)} 得分 ${(m.scores[boardKey]).toFixed(1)}" style="cursor:pointer;">
            ${isSel ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="var(--accent)" fill-opacity="0.16"/>` : ''}
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${esc(m.vendorColor)}" stroke="var(--surface-raised)" stroke-width="${isSel ? 2.5 : 1.5}"/>
            ${showLabel ? `<text x="${x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" fill="var(--ink)" font-size="${isSel ? 11.5 : 10.5}" font-weight="${isSel ? 750 : 600}">${esc(m.name)}</text>` : ''}
          </g>
        `;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="320" role="img" aria-label="模型表现与价格帕累托散点图">
        <rect x="${pad.left}" y="${pad.top}" width="${(iw * 0.48).toFixed(1)}" height="${(ih * 0.46).toFixed(1)}" fill="var(--ok-soft)" opacity="0.55" rx="6"/>
        <text x="${pad.left + 10}" y="${pad.top + 18}" fill="var(--ok)" font-size="11" font-weight="700">高分低耗甜点象限</text>
        ${xGrid}
        ${yGrid}
        <path d="${frontierPath}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 4" opacity="0.85"/>
        ${pointsSvg}
        <text x="${pad.left + iw / 2}" y="${H - 2}" text-anchor="middle" fill="var(--ink-muted)" font-size="11">综合单价 / 1M Tokens（对数刻度，越左越省钱）</text>
      </svg>
    `;
  }

  window.GouziCharts = {
    AXES,
    renderDialGauge,
    renderRadarChart,
    renderParetoScatter,
  };
})();
