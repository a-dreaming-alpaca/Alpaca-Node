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

  const clamp = value => Math.max(0, Math.min(1, value));
  function smooth(value) {
    const u = clamp(value);
    return u * u * (3 - 2 * u);
  }

  function noise(key) {
    const n = Math.sin(key * 17.193 + 92.74) * 41715.945;
    return n - Math.floor(n);
  }

  // Keep each bit on the same trajectory from one frame to the next. The
  // original masks and cached body remain untouched, including the hollow face.
  function refreshPoints(body) {
    return body.flatMap(layer => layer.points.map(p => {
      const row = (p.y - 9) / 6;
      const key = row * 85 + (p.x - 9) / 5;
      const h = noise(key), q = noise(key + 4321);
      return {
        ...p, row, h, q, color: layer.color, inverse: p.bit === '0' ? '1' : '0',
        fall: 0.06 + 0.6 * p.y / height + 0.14 * q,
        speak: 0.06 + 0.6 * p.x / width + 0.14 * q,
        dx: (h - 0.5) * (52 + 108 * q), dy: 49 + 97 * h
      };
    }));
  }

  function createRefresh(body, palette) {
    const points = refreshPoints(body);
    const moving = [];
    const interval = () => 12000 + Math.random() * 4000;
    const sequences = {
      startup: [{ draw: gather, ms: 2550, strength: 1, power: 1 }],
      glitch: [{ draw: slice, ms: 1850, strength: 0.8, power: 1 }],
      gather: [{ draw: gather, ms: 2550, strength: 0.8, power: 1 }],
      speech: [{ draw: gather, ms: 1800, strength: 0.52, power: 0.9 }],
      reconnect: [
        { draw: slice, ms: 1080, strength: 1.22, power: 1.32 },
        { draw: gather, ms: 2450, strength: 1.08, power: 1.14 }
      ]
    };
    let kind = 'startup', next = interval(), age = 0, previous = null, turn = 0;

    // Reports and reconnects restart the quiet interval without consuming the
    // next daily effect. Only the renderer's active frame clock advances it.
    function start(effect) {
      kind = effect;
      age = 0;
      previous = null;
      next = interval();
    }

    function draw(ctx, t, scale, ox, oy) {
      if (previous !== null) age += t - previous;
      previous = t;
      if (age >= next) {
        turn = (turn + 1) % 4;
        start(turn % 2 ? 'glitch' : 'gather');
        previous = t;
      }
      if (!kind) return 0;
      let elapsed = age;
      for (const step of sequences[kind]) {
        if (elapsed < step.ms) {
          ctx.fillStyle = palette.background;
          return step.draw(elapsed / step.ms, step, bit, dim, streak);
        }
        elapsed -= step.ms;
      }
      kind = null;
      return 0;

      function bit(x, y, glyph, color, alpha) {
        ctx.globalAlpha = clamp(alpha);
        ctx.fillStyle = color;
        ctx.fillText(glyph, ox + x * scale, oy + y * scale);
      }

      function streak(x, y, length, alpha) {
        ctx.fillStyle = palette.scan;
        ctx.globalAlpha = alpha;
        ctx.fillRect(ox + x * scale, oy + y * scale, length * scale, 1.25 * scale);
      }

      // Fade the original cells before drawing any displaced bits, so the
      // neighbouring cells cannot erase one another's trails.
      function dim(p, amount) {
        ctx.globalAlpha = 0.87 * amount;
        ctx.fillRect(ox + (p.x - 2.5) * scale, oy + (p.y - 3) * scale, 5 * scale, 6 * scale);
      }
    }

    function slice(u, { strength, power }, bit, dim, streak) {
      const reverse = kind === 'glitch' && turn === 3;
      const scan = (reverse ? 1 - u : u) * 805 - 115;
      moving.length = 0;
      for (const p of points) {
        const delta = scan - p.y + (reverse ? -0.17 : 0.17) * (p.x - width / 2);
        if (Math.abs(delta) > 102) continue;
        p.delta = delta;
        p.dim = smooth(1 - Math.abs(delta) / 102);
        dim(p, p.dim);
        moving.push(p);
      }
      const flick = Math.floor(u * 45);
      for (const p of moving) {
        const strip = Math.floor(p.row / 2);
        const offset = (noise(strip * 4 + Math.floor(flick / 3)) - 0.5) * 54;
        const shift = (offset + Math.sin(p.delta * 0.12) * 6) * p.dim * strength;
        const alt = (flick + p.row) % 2 ? '1' : '0';
        bit(p.x - shift * 0.68, p.y + 2, alt, palette.role, p.dim * 0.72 * power);
        bit(p.x + shift * 1.42, p.y - 1, p.inverse, palette.scan, p.dim * 0.94 * power);
        bit(p.x + shift, p.y, p.dim > 0.28 ? alt : p.bit, p.dim > 0.57 ? palette.face : p.color, p.dim);
        if (p.dim > 0.45 && p.q > 0.66) {
          streak(p.x + shift, p.y, -1.9 * shift, 0.54 * p.dim * power);
        }
      }
      return smooth(1 - Math.abs(scan - 251) / 110);
    }

    function gather(u, { strength, power }, bit, dim) {
      const phase = u * 1.28;
      moving.length = 0;
      for (const p of points) {
        const delta = phase - (kind === 'speech' ? p.speak : p.fall);
        if (delta > 0.22) continue;
        if (delta < -0.24 && kind !== 'startup') continue;
        if (delta < 0.07) dim(p, kind === 'startup' ? 1 : smooth((delta + 0.24) / 0.09));
        if (delta < -0.24) continue;
        p.delta = delta;
        moving.push(p);
      }
      for (const p of moving) {
        const arrive = clamp((p.delta + 0.22) / 0.29);
        if (arrive >= 1) {
          const flash = 1 - (p.delta - 0.07) / 0.15;
          bit(p.x, p.y, p.inverse, flash > 0.78 ? palette.face : palette.scan, flash * power);
          continue;
        }
        const off = (1 - arrive) ** 2;
        const x = p.x + p.dx * strength * off + Math.sin(arrive * Math.PI) * 8 * (p.q - 0.5);
        const y = p.y - p.dy * strength * off;
        const alpha = (0.35 + 0.65 * arrive) * clamp(1.4 + 5 * p.delta);
        if (p.h > 0.64 && arrive < 0.86) {
          bit(x + p.dx * strength * 0.18, y - 12, p.bit, palette.scan, 0.28 * alpha * power);
          bit(x + p.dx * strength * 0.30, y - 24, p.inverse, palette.role, 0.18 * alpha * power);
        }
        bit(x, y, arrive > 0.82 ? p.bit : p.inverse, arrive > 0.57 ? palette.face : palette.scan, alpha * power);
      }
      return smooth(1 - Math.abs(phase - 0.53) / 0.22);
    }

    return { draw, start, pause() { previous = null; } };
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

  window.createAlpacaRenderer = function createAlpacaRenderer(drawText) {
    const alpaca = document.getElementById('alpaca');
    const rain = [
      { canvas: document.getElementById('ambient-far'), speed: 18, near: false },
      { canvas: document.getElementById('ambient'), speed: 30, near: true }
    ];
    const mask = document.getElementById('ambient-mask');
    const palette = themePalette();
    const body = bodyTemplates(palette);
    const eyes = eyeTemplates();
    const refresh = createRefresh(body, palette);
    const base = document.createElement('canvas');
    let baseKey = '', staticKey = '', rainSize = '';
    let rainTime = 0, rainLast = null, rainFrame = -1;
    let online = false, hasBeenOnline = false, loadBand = '', glanceUntil = 0;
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
      // Eyes and refresh effects are overlays. Only a resize rebuilds the body.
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
      const spark = motion ? refresh.draw(ctx, t, scale, ox, oy) : 0;
      if (spark > 0 && online && !blink && !busy) {
        ctx.shadowColor = palette.scan;
        ctx.shadowBlur = 9 * spark * scale * alpaca.width / w;
      }
      ctx.fillStyle = busy ? palette.warning : palette.face;
      for (const p of eyes[eyeState]) {
        ctx.globalAlpha = 0.7 + 0.3 * p.alpha;
        ctx.fillText(eyeState === 'CLOSED' ? '=' : p.bit, ox + (p.x + gaze) * scale, oy + p.y * scale);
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
      drawText?.(t);
    }

    function setActive(active) {
      if (active && frameId === null) {
        frameId = requestAnimationFrame(animate);
      } else if (!active && frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
        refresh.pause();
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
        if (motion && options.motion === false) refresh.start(null);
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
        if (motion && status.online && !online && hasBeenOnline) refresh.start('reconnect');
        online = status.online;
        if (online) hasBeenOnline = true;
        loadBand = status.loadBand;
      },
      speak() {
        if (motion) refresh.start('speech');
      },
      glance(ms) {
        glanceUntil = Math.max(glanceUntil, Date.now() + ms);
      }
    };
  };
})();
