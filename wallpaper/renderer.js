(() => {
  'use strict';

  const width = 420, height = 560;
  const maxFps = 15;
  const rainInterval = 3000;

  function themePalette() {
    const style = getComputedStyle(document.documentElement);
    const color = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
    return {
      background: color('--bg', '#0D0F12'),
      role: color('--purple', '#BBA0FF'),
      face: color('--hero', '#F3F1F7'),
      scan: color('--mint', '#9BE9C2'),
      muted: color('--muted', '#A0A6B0'),
      warning: color('--warning', '#FF9388')
    };
  }

  function canvasSize(canvas, quality = 1) {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    const pixelsX = Math.max(1, Math.round(w * dpr));
    const pixelsY = Math.max(1, Math.round(h * dpr));
    const resized = canvas.width !== pixelsX || canvas.height !== pixelsY;
    if (resized) {
      canvas.width = pixelsX;
      canvas.height = pixelsY;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(pixelsX / (w || 1), 0, 0, pixelsY / (h || 1), 0, 0);
    return { ctx, w, h, resized };
  }

  function characterMask() {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    ctx.lineCap = ctx.lineJoin = 'round';
    return ctx;
  }

  // Only strokes become body glyphs. Keep the ears, cheeks and chest transparent.
  function characterPoints(ctx) {
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const result = [];
    for (let y = 9; y < height - 4; y += 6) {
      for (let x = 9; x < width - 4; x += 5) {
        const alpha = pixels[(y * width + x) * 4 + 3] / 255;
        const bit = (x * 17 + y * 31) % 7 < 3 ? '0' : '1';
        if (alpha > 0.3) result.push({ x, y, alpha, bit });
      }
    }
    ctx.canvas.width = ctx.canvas.height = 1;
    return result;
  }

  function bodyTemplates(palette) {
    const outline = characterMask(), muzzle = characterMask(), nose = characterMask();
    outline.lineWidth = 13;
    outline.beginPath();
    outline.moveTo(110, 180);
    outline.bezierCurveTo(99, 142, 102, 47, 127, 43);
    outline.bezierCurveTo(157, 39, 165, 113, 155, 154);
    outline.moveTo(310, 180);
    outline.bezierCurveTo(321, 142, 318, 47, 293, 43);
    outline.bezierCurveTo(263, 39, 255, 113, 265, 154);
    outline.stroke();
    outline.lineWidth = 14;
    outline.beginPath();
    outline.moveTo(116, 176);
    outline.bezierCurveTo(138, 179, 144, 158, 154, 145);
    outline.bezierCurveTo(179, 111, 241, 111, 266, 145);
    outline.bezierCurveTo(276, 158, 282, 179, 304, 176);
    outline.bezierCurveTo(354, 164, 379, 212, 367, 257);
    outline.bezierCurveTo(364, 271, 356, 282, 348, 291);
    outline.bezierCurveTo(342, 298, 344, 305, 350, 315);
    outline.bezierCurveTo(372, 347, 369, 387, 351, 410);
    outline.bezierCurveTo(343, 421, 343, 428, 349, 440);
    outline.bezierCurveTo(361, 467, 361, 500, 350, 520);
    outline.bezierCurveTo(298, 543, 122, 543, 70, 520);
    outline.bezierCurveTo(59, 500, 59, 467, 71, 440);
    outline.bezierCurveTo(77, 428, 77, 421, 69, 410);
    outline.bezierCurveTo(51, 387, 48, 347, 70, 315);
    outline.bezierCurveTo(76, 305, 78, 298, 72, 291);
    outline.bezierCurveTo(64, 282, 56, 271, 53, 257);
    outline.bezierCurveTo(41, 212, 66, 164, 116, 176);
    outline.closePath();
    outline.stroke();
    muzzle.lineWidth = 9;
    muzzle.beginPath();
    muzzle.ellipse(210, 293, 61, 43, 0, 0, Math.PI * 2);
    muzzle.stroke();
    nose.lineWidth = 8;
    nose.beginPath();
    nose.moveTo(202, 284);
    nose.lineTo(210, 291);
    nose.lineTo(218, 284);
    nose.moveTo(210, 291);
    nose.lineTo(210, 302);
    nose.stroke();
    return [
      { points: characterPoints(outline), color: palette.role },
      { points: characterPoints(muzzle), color: palette.role },
      { points: characterPoints(nose), color: palette.face }
    ];
  }

  function eyeTemplates() {
    const states = {};
    for (const state of ['GRAZING', 'WATCHFUL', 'BUSY', 'CLOSED']) {
      const eyes = characterMask();
      for (const x of [130, 290]) {
        eyes.beginPath();
        if (state === 'CLOSED') {
          eyes.lineWidth = 5.5;
          eyes.moveTo(x - 12, 251);
          eyes.quadraticCurveTo(x, 256, x + 12, 251);
          eyes.stroke();
        } else {
          eyes.ellipse(x, 251, 12, state === 'WATCHFUL' ? 16 : 14, 0, 0, Math.PI * 2);
          eyes.fill();
        }
      }
      states[state] = characterPoints(eyes);
      if (state === 'BUSY') {
        states[state] = states[state].filter(p => p.y - 251 >= -6 + (p.x < 210 ? p.x - 130 : 290 - p.x) * 0.35);
      }
    }
    return states;
  }

  function setGlyphFont(ctx, scale) {
    ctx.font = `${8 * scale}px Consolas,monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  // The points are sorted vertically. Skip straight to the narrow visible stripe.
  function drawScan(ctx, points, scan, scale, ox, oy) {
    let low = 0, high = points.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (points[mid].y < scan - 6) low = mid + 1;
      else high = mid;
    }
    for (let i = low; i < points.length && points[i].y < scan + 6; i++) {
      const p = points[i];
      ctx.fillText(p.bit === '0' ? '1' : '0', ox + p.x * scale, oy + p.y * scale);
    }
  }

  // Measure the visible text runs so rain can still fall in the gaps between
  // readings and process names. All positions are in viewport CSS pixels.
  function rainExclusions(alpaca) {
    const boxes = [];
    const text = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (text.nextNode()) {
      if (!text.currentNode.nodeValue.trim()) continue;
      range.selectNodeContents(text.currentNode);
      for (const box of range.getClientRects()) {
        if (box.width && box.height) boxes.push(box);
      }
    }
    // Keep the hollow body and ears clear, including the small breathing motion.
    const a = alpaca.getBoundingClientRect();
    const scale = Math.min(a.width / width, a.height / height) * 0.94;
    const x = a.left + a.width / 2, y = a.top + a.height / 2;
    boxes.push(
      { left: x - 130 * scale, right: x + 130 * scale, top: y - 256 * scale, bottom: y - 92 * scale },
      { left: x - 175 * scale, right: x + 175 * scale, top: y - 178 * scale, bottom: y + 274 * scale }
    );
    return boxes;
  }

  function paintRain({ ctx, w, h }, unit, near, offset, palette) {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const columns = Math.max(1, Math.round(w / (34 * unit)));
    // Both depths use the same column sequence, so each lane belongs to one layer.
    let seed = 93731;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < columns; i++) {
      const x = (i + 0.3 + random() * 0.4) * w / columns;
      const depth = random();
      const cycle = 20 + Math.floor(random() * 11);
      const length = 5 + Math.floor(random() * 4);
      const phase = random() * cycle;
      if ((depth >= 0.55) !== near) continue;
      const size = (12 + Math.floor(depth * 3)) * unit;
      const pitch = size + 2 * unit;
      const origin = phase * pitch + offset;
      ctx.font = `bold ${size}px Consolas,monospace`;
      ctx.fillStyle = i % 5 === 0 ? palette.scan : i % 3 === 0 ? palette.role : palette.muted;
      // Anchor every digit and trail to its absolute row across cache refreshes.
      for (let row = Math.floor(-origin / pitch); ; row++) {
        const y = origin + row * pitch;
        if (y > h + size) break;
        const distance = ((-row % cycle) + cycle) % cycle;
        if (distance >= length) continue;
        ctx.globalAlpha = (near ? 0.19 : 0.15) * (1 - distance / length) ** 1.5;
        ctx.fillText((seed >>> (row & 31)) & 1 ? '1' : '0', x, y);
      }
    }
    ctx.globalAlpha = 1;
  }

  window.createAlpacaRenderer = function createAlpacaRenderer() {
    const alpaca = document.getElementById('alpaca');
    const rain = [
      { canvas: document.getElementById('ambient-far'), speed: 18, near: false },
      { canvas: document.getElementById('ambient'), speed: 30, near: true }
    ];
    const mask = document.getElementById('ambient-mask');
    const palette = themePalette();
    const body = bodyTemplates(palette);
    const eyes = eyeTemplates();
    const scanPoints = [...body[0].points, ...body[1].points].sort((a, b) => a.y - b.y || a.x - b.x);
    const base = document.createElement('canvas');
    let baseKey = '', staticKey = '', rainSize = '';
    let rainTime = 0, rainLast = null, rainFrame = -1;
    let online = false, loadBand = '', glanceUntil = 0;
    let motion = true, ambient = true;
    let frameId = null, lastFrame = 0, fps = maxFps;

    function paintBase(w, h, scale, ox, oy) {
      base.width = alpaca.width;
      base.height = alpaca.height;
      const ctx = base.getContext('2d');
      ctx.setTransform(base.width / w, 0, 0, base.height / h, 0, 0);
      setGlyphFont(ctx, scale);
      for (const layer of body) {
        ctx.fillStyle = layer.color;
        for (const p of layer.points) {
          ctx.globalAlpha = 0.7 + 0.3 * p.alpha;
          ctx.fillText(p.bit, ox + p.x * scale, oy + p.y * scale);
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawAlpaca(t) {
      const { ctx, w, h, resized } = canvasSize(alpaca);
      if (!w || !h) return;
      const sizeKey = `${alpaca.width}:${alpaca.height}:${w}:${h}`;
      const key = `${sizeKey}:${online}:${loadBand}`;
      if (!motion && !resized && staticKey === key) return;
      staticKey = motion ? '' : key;

      const scale = Math.min(w / width, h / height) * 0.94;
      const ox = (w - width * scale) / 2, oy = (h - height * scale) / 2;
      // Load and connectivity change the eyes only, so reuse the body until resize.
      if (baseKey !== sizeKey) {
        paintBase(w, h, scale, ox, oy);
        baseKey = sizeKey;
      }
      const busy = online && loadBand === 'BUSY';
      const watchful = online && loadBand === 'WATCHFUL';
      const seconds = motion ? t / 1000 : 0;
      const sway = Math.sin(seconds * 0.6) * 1.3;
      const breathe = Math.sin(seconds * 1.25) * 1.8;
      const blink = seconds % 6.7 > 6.5;
      const gaze = online && motion ? (Date.now() < glanceUntil ? 7 : Math.sin(seconds * 0.55) * (watchful ? 4 : 2.5)) : 0;
      const eyeState = blink || !online ? 'CLOSED' : busy ? 'BUSY' : watchful ? 'WATCHFUL' : 'GRAZING';

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(sway * scale, breathe * scale);
      ctx.drawImage(base, 0, 0, w, h);
      setGlyphFont(ctx, scale);
      ctx.fillStyle = busy ? palette.warning : palette.face;
      for (const p of eyes[eyeState]) {
        ctx.globalAlpha = 0.7 + 0.3 * p.alpha;
        ctx.fillText(eyeState === 'CLOSED' ? '=' : p.bit, ox + (p.x + gaze) * scale, oy + p.y * scale);
      }
      ctx.globalAlpha = 1;
      if (online && motion) {
        ctx.fillStyle = palette.scan;
        drawScan(ctx, scanPoints, (seconds * 30) % (height + 100) - 50, scale, ox, oy);
      }
      ctx.restore();
    }

    function drawAmbient(t) {
      if (!ambient) return;
      if (rainLast !== null) rainTime += t - rainLast;
      rainLast = t;
      const frame = Math.floor(rainTime / rainInterval);
      const size = `${window.innerWidth}:${window.innerHeight}:${window.devicePixelRatio}`;
      if (frame !== rainFrame || size !== rainSize) {
        const { ctx, w, h } = canvasSize(mask, 0.5);
        const unit = Math.max(1, Math.min(w / 1600, h / 900));
        // The mask stays in screen space while both rain layers move underneath.
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = palette.background;
        const pad = 9 * unit;
        for (const b of rainExclusions(alpaca)) {
          ctx.fillRect(b.left - pad, b.top - pad, b.right - b.left + 2 * pad, b.bottom - b.top + 2 * pad);
        }
        // Prepaint the next three seconds above the viewport, including the
        // characters that will enter through the top edge.
        for (const layer of rain) {
          layer.travel = Math.round(layer.speed * unit * rainInterval / 1000);
          layer.canvas.style.height = `${h + layer.travel}px`;
          paintRain(canvasSize(layer.canvas, 0.5), unit, layer.near, frame * layer.travel, palette);
        }
        rainSize = size;
        rainFrame = frame;
      }
      const remaining = 1 - (rainTime % rainInterval) / rainInterval;
      for (const layer of rain) {
        layer.canvas.style.transform = `translate3d(0, ${-remaining * layer.travel}px, 0)`;
      }
    }

    function animate(t) {
      frameId = requestAnimationFrame(animate);
      if (t - lastFrame < 1000 / fps) return;
      lastFrame = t;
      drawAlpaca(t);
      drawAmbient(t);
    }

    function setActive(active) {
      if (active && frameId === null) {
        frameId = requestAnimationFrame(animate);
      } else if (!active && frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
        rainLast = null;
        rainFrame = -1;
      }
    }

    return {
      setActive,
      setFps(value) {
        if (Number.isFinite(value)) fps = Math.max(1, Math.min(maxFps, value));
      },
      setOptions(options) {
        motion = options.motion ?? motion;
        ambient = options.ambient ?? ambient;
        if (!ambient) {
          for (const { canvas } of rain) canvas.width = canvas.height = 1;
          mask.width = mask.height = 1;
          rainLast = null;
          rainFrame = -1;
        }
      },
      setStatus(status) {
        online = status.online;
        loadBand = status.loadBand;
      },
      glance(ms) {
        glanceUntil = Math.max(glanceUntil, Date.now() + ms);
      }
    };
  };
})();
