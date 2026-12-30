/**
 * GouziKit Studio-Grade Shareable Poster Engine (Zero External Dependencies)
 * - Pure Canvas 2x Retina PNG export for Bilibili / X / Linux.do (1200x630) & Douyin / Xiaohongshu (900x1200)
 * - One-click Download PNG + Copy Image to Clipboard
 */
(() => {
  'use strict';

  let modalEl = null;
  let currentSpec = null;
  let currentRatio = 'landscape'; // 'landscape' (1200x630) | 'portrait' (900x1200)

  function ensureModal() {
    if (modalEl) return modalEl;
    const div = document.createElement('div');
    div.id = 'gzPosterModal';
    div.className = 'gz-modal-backdrop';
    div.hidden = true;
    div.innerHTML = `
      <div class="gz-modal-card" role="dialog" aria-modal="true" aria-label="生成分享海报">
        <div class="gz-modal-head">
          <div>
            <strong style="font-size:17px;">生成高清分享海报</strong>
            <div style="font-size:12.5px;color:var(--md-muted);">纯本地高清渲染，适合发 B 站动态、抖音图文、小红书、X 与技术社区</div>
          </div>
          <button id="gzPosterClose" class="icon-pill-btn" type="button" aria-label="关闭">✕</button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <div class="scope-switch">
            <button class="scope-btn is-active" data-poster-ratio="landscape" type="button">横版 16:9（B 站 / X / 社区）</button>
            <button class="scope-btn" data-poster-ratio="portrait" type="button">竖版 3:4（抖音 / 小红书）</button>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="gzPosterCopyBtn" class="md-btn sm" type="button">复制图片</button>
            <button id="gzPosterDownloadBtn" class="md-btn primary sm" type="button">下载高清 PNG</button>
          </div>
        </div>
        <div style="background:var(--md-card);border-radius:18px;padding:16px;display:flex;align-items:center;justify-content:center;max-height:66vh;overflow:auto;">
          <canvas id="gzPosterCanvas" style="max-width:100%;max-height:60vh;border-radius:14px;box-shadow:0 12px 32px rgba(15,23,42,0.12);"></canvas>
        </div>
      </div>
    `;
    document.body.appendChild(div);
    modalEl = div;

    div.addEventListener('click', (e) => { if (e.target === div) closeModal(); });
    div.querySelector('#gzPosterClose').addEventListener('click', closeModal);
    div.querySelectorAll('[data-poster-ratio]').forEach((b) => {
      b.addEventListener('click', () => {
        currentRatio = b.dataset.posterRatio;
        div.querySelectorAll('[data-poster-ratio]').forEach((x) => x.classList.toggle('is-active', x === b));
        if (currentSpec) drawPoster(currentSpec, currentRatio);
      });
    });
    div.querySelector('#gzPosterDownloadBtn').addEventListener('click', () => {
      const c = div.querySelector('#gzPosterCanvas');
      const a = document.createElement('a');
      a.download = `gouzikit-${currentSpec?.filename || 'poster'}-${currentRatio}-${new Date().toISOString().slice(0, 10)}.png`;
      a.href = c.toDataURL('image/png');
      a.click();
    });
    div.querySelector('#gzPosterCopyBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const c = div.querySelector('#gzPosterCanvas');
      try {
        const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        btn.textContent = '已复制图片 ✓';
      } catch (_) {
        btn.textContent = '浏览器限制，请点下载';
      }
      setTimeout(() => { btn.textContent = '复制图片'; }, 1800);
    });
    return div;
  }

  function closeModal() {
    if (modalEl) modalEl.hidden = true;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBrandMark(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    const k = s / 64;
    ctx.scale(k, k);
    // Porcelain badge
    const bg = ctx.createLinearGradient(0, 0, 64, 64);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(1, '#eef2f7');
    roundRect(ctx, 2, 2, 60, 60, 16);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = '#dce3ee';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Sculpted G ring
    ctx.beginPath();
    ctx.arc(32, 32, 18.2, -0.58, Math.PI * 1.98, true);
    ctx.lineWidth = 8.4;
    ctx.lineCap = 'round';
    const gGrad = ctx.createLinearGradient(12, 10, 50, 54);
    gGrad.addColorStop(0, '#3e4756');
    gGrad.addColorStop(1, '#0f131a');
    ctx.strokeStyle = gGrad;
    ctx.stroke();

    // 3D electric blue kinetic bar
    ctx.beginPath();
    ctx.moveTo(30, 32);
    ctx.lineTo(50, 24);
    ctx.lineWidth = 7.2;
    const bGrad = ctx.createLinearGradient(28, 34, 54, 20);
    bGrad.addColorStop(0, '#769eff');
    bGrad.addColorStop(1, '#244ad1');
    ctx.strokeStyle = bGrad;
    ctx.stroke();
    ctx.restore();
  }

  function drawWrappedText(ctx, text, x, y, maxW, lineH, maxLines = 2) {
    const chars = String(text || '').split('');
    let line = '';
    let row = 0;
    for (let i = 0; i < chars.length; i++) {
      const test = line + chars[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y + row * lineH);
        line = chars[i];
        row++;
        if (row >= maxLines) return y + row * lineH;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, y + row * lineH);
    return y + (row + 1) * lineH;
  }

  function drawPoster(spec, ratio) {
    const canvas = ensureModal().querySelector('#gzPosterCanvas');
    const isPort = ratio === 'portrait';
    const W = isPort ? 900 : 1200;
    const H = isPort ? 1200 : 630;
    const dpr = 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W * 0.62}px`;
    canvas.style.height = 'auto';

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // 1. Clean Laboratory Porcelain Background + subtle top blue ambient glow
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#ffffff');
    bgGrad.addColorStop(1, '#f4f7fb');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.86, H * 0.08, 10, W * 0.86, H * 0.08, W * 0.45);
    glow.addColorStop(0, 'rgba(52, 93, 227, 0.09)');
    glow.addColorStop(1, 'rgba(52, 93, 227, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const pad = isPort ? 56 : 52;

    // 2. Top Brand Row + Badge
    drawBrandMark(ctx, pad, pad - 4, 42);
    ctx.fillStyle = '#1f2328';
    ctx.font = '800 26px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
    ctx.fillText('gouzikit', pad + 54, pad + 26);

    const badge = spec.badge || 'GouziKit 实测战报';
    ctx.font = '600 15px "PingFang SC","Microsoft YaHei",sans-serif';
    const bw = ctx.measureText(badge).width + 28;
    roundRect(ctx, W - pad - bw, pad + 2, bw, 32, 16);
    ctx.fillStyle = '#eff3ff';
    ctx.fill();
    ctx.fillStyle = '#345de3';
    ctx.fillText(badge, W - pad - bw + 14, pad + 23);

    // 3. Headline + Subtitle
    const titleY = pad + (isPort ? 98 : 82);
    ctx.fillStyle = '#1f2328';
    ctx.font = `700 ${isPort ? 40 : 36}px "PingFang SC","Microsoft YaHei",sans-serif`;
    const afterTitleY = drawWrappedText(ctx, spec.title || 'AI 模型实测报告', pad, titleY, W - pad * 2, isPort ? 52 : 46, 2);

    ctx.fillStyle = '#59636e';
    ctx.font = `400 ${isPort ? 19 : 17}px "PingFang SC","Microsoft YaHei",sans-serif`;
    const contentTop = drawWrappedText(ctx, spec.subtitle || '', pad, afterTitleY + 4, W - pad * 2, 26, 2) + (isPort ? 28 : 16);

    // 4. Main Visual Rows (Supports ranked bars or KPI highlight cards)
    const rows = (spec.rows || []).slice(0, isPort ? 8 : 5);
    const footerH = 66;
    const availH = H - contentTop - footerH - 22;

    if (spec.kpis && spec.kpis.length) {
      const kpiW = (W - pad * 2 - (spec.kpis.length - 1) * 14) / spec.kpis.length;
      const kpiH = isPort ? 104 : 84;
      spec.kpis.forEach((k, idx) => {
        const kx = pad + idx * (kpiW + 14);
        roundRect(ctx, kx, contentTop, kpiW, kpiH, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#e3e7ee';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = '#858b96';
        ctx.font = '500 14px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(k.label, kx + 18, contentTop + 28);
        ctx.fillStyle = k.accent ? '#345de3' : '#1f2328';
        ctx.font = `700 ${isPort ? 30 : 26}px Consolas,"SFMono-Regular",monospace`;
        ctx.fillText(k.value, kx + 18, contentTop + (isPort ? 74 : 64));
      });
    }

    const listTop = contentTop + (spec.kpis?.length ? (isPort ? 128 : 102) : 0);
    const rowH = Math.min(isPort ? 92 : 66, Math.max(54, Math.floor((H - listTop - footerH - 18) / Math.max(1, rows.length)) - 10));

    rows.forEach((r, i) => {
      const ry = listTop + i * (rowH + 10);
      roundRect(ctx, pad, ry, W - pad * 2, rowH, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = i === 0 ? '#c8d6ff' : '#e6eaf1';
      ctx.lineWidth = i === 0 ? 1.8 : 1.1;
      ctx.stroke();

      // Rank pill
      ctx.fillStyle = i === 0 ? '#345de3' : '#858b96';
      ctx.font = '700 16px Consolas,monospace';
      ctx.fillText(r.rank || `0${i + 1}`, pad + 18, ry + rowH * 0.54);

      // Name & meta
      ctx.fillStyle = '#1f2328';
      ctx.font = `700 ${isPort ? 20 : 18}px "PingFang SC","Microsoft YaHei",sans-serif`;
      ctx.fillText(String(r.label || '').slice(0, 26), pad + 56, ry + rowH * 0.44);

      if (r.sub) {
        ctx.fillStyle = '#858b96';
        ctx.font = '400 13.5px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(String(r.sub).slice(0, 44), pad + 56, ry + rowH * 0.78);
      }

      // Progress bar (middle right)
      const barW = isPort ? 210 : 300;
      const barX = W - pad - barW - 145;
      if (barX > pad + 260 && typeof r.pct === 'number') {
        const barY = ry + rowH * 0.46;
        roundRect(ctx, barX, barY, barW, 10, 5);
        ctx.fillStyle = '#eef1f5';
        ctx.fill();
        roundRect(ctx, barX, barY, Math.max(10, (Math.min(100, Math.max(0, r.pct)) / 100) * barW), 10, 5);
        ctx.fillStyle = r.color || (i === 0 ? '#345de3' : '#1f2328');
        ctx.fill();
      }

      // Right bold metric
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 0 ? '#345de3' : '#1f2328';
      ctx.font = `700 ${isPort ? 24 : 22}px Consolas,monospace`;
      ctx.fillText(String(r.value || ''), W - pad - 18, ry + rowH * 0.56);
      ctx.textAlign = 'left';
    });

    // 5. Footer Watermark Bar
    const fy = H - footerH;
    ctx.strokeStyle = '#e3e7ee';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, fy);
    ctx.lineTo(W - pad, fy);
    ctx.stroke();

    ctx.fillStyle = '#59636e';
    ctx.font = '600 15px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(spec.footerNote || '实时数据与完整榜单：https://gouzikit.com', pad, fy + 38);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#858b96';
    ctx.font = '500 14px Consolas,monospace';
    ctx.fillText(`gouzikit.com · ${new Date().toISOString().slice(0, 10)}`, W - pad, fy + 38);
    ctx.textAlign = 'left';
  }

  function open(spec, defaultRatio = 'landscape') {
    currentSpec = spec;
    currentRatio = defaultRatio;
    const m = ensureModal();
    m.querySelectorAll('[data-poster-ratio]').forEach((b) => b.classList.toggle('is-active', b.dataset.posterRatio === currentRatio));
    m.hidden = false;
    drawPoster(currentSpec, currentRatio);
  }

  window.GouziPoster = { open, close: closeModal };
})();
