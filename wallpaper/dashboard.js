(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const MiB = 1024 ** 2;
  const GiB = 1024 ** 3;
  const captions = {
    DORMANT: 'waiting for a heartbeat',
    GRAZING: 'all quiet. taking a byte of grass.',
    WATCHFUL: 'keeping an eye on the pasture',
    BUSY: 'ears up. your machine is working.'
  };

  const fixed = (value, digits = 0) => Number.isFinite(value) ? value.toFixed(digits) : '--';
  const gib = bytes => Number.isFinite(bytes) ? (bytes / GiB).toFixed(1) : '--';
  const capacity = (used, total) => gib(used) + ' / ' + gib(total) + ' GiB';

  function rate(bytes) {
    if (!Number.isFinite(bytes)) return '-- KB/s';
    return bytes >= MiB ? (bytes / MiB).toFixed(1) + ' MB/s' : (bytes / 1024).toFixed(1) + ' KB/s';
  }

  function memorySize(bytes) {
    if (!Number.isFinite(bytes)) return '--';
    return bytes >= GiB ? (bytes / GiB).toFixed(2) + ' GiB' : (bytes / MiB).toFixed(0) + ' MiB';
  }

  function clockText(timestamp) {
    const date = new Date(timestamp);
    return Number.isFinite(date.getTime()) ? date.toLocaleTimeString('en-GB', { hour12: false }) : '--:--:--';
  }

  function uptime(seconds) {
    if (!Number.isFinite(seconds)) return '--d --h --m';
    return Math.floor(seconds / 86400) + 'd ' + Math.floor(seconds / 3600) % 24 + 'h ' + Math.floor(seconds / 60) % 60 + 'm';
  }

  function cpuTrend(timestamp, history) {
    const now = Date.parse(timestamp);
    const blocks = '▁▂▃▄▅▆▇█';
    // The collector sends oldest first. Parse once and take the latest value in each six-second window.
    const samples = (history || []).map(s => ({ time: Date.parse(s.timestamp), value: s.value })).reverse();
    let trend = '';
    for (let i = 29; i >= 0; i--) {
      const end = now - i * 2000;
      const sample = samples.find(s => s.time <= end && s.time > end - 6000);
      trend += Number.isFinite(sample?.value) ? blocks[Math.max(0, Math.min(7, Math.floor(sample.value * 8 / 100)))] : '·';
    }
    return trend;
  }

  function renderGpu(gpu, online) {
    $('gpu').textContent = fixed(gpu.utilization);
    const name = gpu.name && gpu.source !== 'unavailable' ? gpu.name : 'GPU TELEMETRY UNAVAILABLE';
    $('gpu-name').textContent = online ? name : 'NO CURRENT GPU DATA';
    $('gpu-name').title = online ? gpu.source || 'Restart the updated collector' : '';
    $('gpu-temp').textContent = fixed(gpu.temperature) + ' °C';
    $('gpu-power').textContent = fixed(gpu.power) + ' W';
    $('gpu-fan').textContent = fixed(gpu.fan) + '%';

    const total = gpu.memoryTotal > 0 ? gpu.memoryTotal : null;
    $('vram').textContent = Number.isFinite(gpu.memoryUsed) && total ? fixed(gpu.memoryUsed / total * 100) : '--';
    $('vram-detail').textContent = online
      ? 'DEDICATED ' + memorySize(gpu.memoryUsed) + ' / ' + memorySize(total)
      : 'DEDICATED -- / -- GiB';
    $('gpu-shared').hidden = !(gpu.sharedTotal > 0);
    $('gpu-shared').textContent = 'SHARED ' + capacity(gpu.sharedUsed, gpu.sharedTotal);
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  // Keep the actual text in the layout and in the accessibility tree. The
  // binary traces and sliced copies are decorative, empty CSS overlays.
  function echo(value) {
    const layer = element('span', '', 'text-echo');
    layer.setAttribute('aria-hidden', 'true');
    layer.dataset.glyph = value;
    return layer;
  }

  function sliceState(node, text) {
    const layer = echo(text);
    node.append(layer);
    return progress => {
      const strength = Math.sin(Math.PI * progress) ** 2;
      const step = Math.floor(progress * 10);
      layer.style.opacity = String(strength);
      layer.style.setProperty('--shift', (step % 2 ? -0.46 : 0.35) * strength + 'em');
    };
  }

  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;
  function decodeName(node, text, vertical) {
    const chars = segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
    // The process column clips long names. Bound per-frame work but keep the
    // complete suffix in the DOM and the full title on the parent.
    const count = Math.min(chars.length, 64);
    const cells = chars.slice(0, count).map((char, index) => {
      const cell = element('span', char, 'text-cell');
      if (!char.trim()) return { cell };
      const layer = echo(index % 2 ? '1' : '0');
      cell.append(layer);
      return { cell, layer, delay: 0.64 * index / Math.max(1, count - 1) };
    });
    node.replaceChildren(...cells.map(item => item.cell));
    if (chars.length > count) node.append(element('span', chars.slice(count).join('')));
    return progress => {
      const step = Math.floor(progress * 20);
      cells.forEach(({ cell, layer, delay }, index) => {
        if (!layer || layer.hidden) return;
        const age = progress - delay;
        if (age >= 0.36) {
          cell.style.removeProperty('color');
          layer.hidden = true;
          return;
        }
        const travel = Math.max(0, 1 - Math.max(0, age) / 0.24);
        cell.style.color = age < 0.16 ? 'var(--decoding)' : age < 0.26 ? 'var(--hero)' : 'var(--mint)';
        layer.dataset.glyph = (step + index * 7) % 3 ? '1' : '0';
        layer.style.opacity = String(travel * (age < -0.08 ? 0.42 : 0.88));
        const distance = travel * (!vertical && index === count - 1 ? 0.4 : 0.56 + (index % 4) * 0.12);
        layer.style.transform = vertical ? `translateY(-${distance}em)` : `translateX(${distance}em)`;
      });
    };
  }

  function createTextRefresh() {
    const active = new Map();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const duration = { decode: 1100, slice: 780, join: 940 };
    const interval = () => 60000 + Math.random() * 30000;
    let enabled = true, fps = 15, previous = null, wait = interval();
    // At very low host frame rates show the real label immediately instead
    // of holding a half-decoded name for a whole sample.
    const allowed = () => enabled && fps >= 4 && !reduced?.matches;

    function finish(node) {
      const effect = active.get(node);
      if (!effect) return;
      node.textContent = effect.text;
      delete node.dataset.refresh;
      active.delete(node);
    }

    function play(node, type) {
      if (type === 'decode') wait = interval();
      if (!allowed()) return;
      const text = node.textContent;
      node.dataset.refresh = type;
      const draw = type === 'slice' ? sliceState(node, text) : decodeName(node, text, type === 'decode');
      active.set(node, { text, type, draw, start: window.performance.now() });
      draw(0);
    }

    function clear() {
      for (const node of active.keys()) finish(node);
      previous = null;
    }

    // Called by the existing frame limiter. No CSS animation clock or per-name timers.
    function frame(t, hostOnline) {
      if (!allowed()) {
        if (active.size || previous !== null) clear();
        return;
      }
      if (previous !== null && hostOnline) wait -= t - previous;
      previous = t;
      if (wait <= 0 && hostOnline) play($('device-name'), 'decode');
      for (const [node, effect] of active) {
        if (node.isConnected === false) {
          active.delete(node);
          continue;
        }
        const progress = Math.max(0, t - effect.start) / duration[effect.type];
        if (progress >= 1) finish(node);
        else effect.draw(progress);
      }
    }

    return {
      play, finish, clear, frame,
      configure({ motion, frameRate }) {
        enabled = motion ?? enabled;
        if (Number.isFinite(frameRate)) fps = frameRate;
        if (!allowed()) clear();
      }
    };
  }

  function renderVolumes(volumes) {
    const list = $('volumes');
    list.replaceChildren();
    if (!volumes?.length) list.textContent = 'Capacity unavailable';
    for (const volume of volumes || []) {
      const row = document.createElement('div');
      row.className = 'volume-row';
      row.append(element('span', volume.name), element('span', capacity(volume.free, volume.total)));
      list.append(row);
    }
  }

  function renderEvents(events, online) {
    const list = $('system-events');
    if (!events?.items?.length) {
      const message = events?.available ? 'No recent system events' : 'System event log unavailable';
      list.replaceChildren(element('li', online ? message : 'Collector offline', 'empty'));
      return;
    }
    list.replaceChildren();
    for (const event of events.items.slice(0, 3)) {
      const row = document.createElement('li');
      row.title = event.source + ' / ' + event.key;
      row.append(element('time', clockText(event.timestamp)), element('span', event.message));
      list.append(row);
    }
  }

  const formats = { cpu: value => fixed(value, 1) + '%', memory: memorySize, io: rate };

  function renderRanking(kind, rows, online, previous, refresh) {
    const list = $('top-' + kind);
    if (!Array.isArray(rows) || !rows.length) {
      list.replaceChildren(element('li', online ? 'Process counters unavailable' : 'Collector offline', 'empty'));
      return null;
    }
    const current = new Set();
    list.replaceChildren();
    rows.slice(0, 4).forEach((row, index) => {
      const item = document.createElement('li');
      const rank = element('span', String(index + 1).padStart(2, '0'), 'rank-number');
      const name = element('span', '', 'process-name');
      const label = element('span', row.name || '--');
      name.append(label);
      name.title = label.textContent;
      const key = name.title.toLowerCase();
      if (row.name && previous && !previous.has(key)) refresh.play(label, 'join');
      current.add(key);
      if (row.count > 1) name.append(element('small', '×' + row.count));
      item.append(rank, name, element('span', formats[kind](row[kind]), 'process-value'));
      list.append(item);
    });
    return current;
  }

  function render(data, ranks, refresh) {
    const online = Boolean(data);
    document.body.classList.toggle('offline', !online);
    $('status-dot').classList.toggle('online', online);
    $('connection').textContent = online ? 'TELEMETRY CONNECTED' : 'TELEMETRY OFFLINE';

    // Preserve the host identity and last update time on disconnect, but clear all live readings.
    if (online) {
      const device = $('device-name');
      const hostname = data.hostname || '';
      if (device.title !== hostname) {
        refresh.finish(device);
        device.textContent = hostname || 'LOCAL HOST';
        device.title = hostname;
        if (hostname) refresh.play(device, 'decode');
      }
      $('core-count').textContent = data.cores.length + ' LOGICAL PROCESSORS';
      $('sample-time').textContent = clockText(data.timestamp);
    }
    $('uptime').textContent = uptime(data?.uptime);
    $('cpu').textContent = fixed(data?.cpu);
    $('cpu-trend').textContent = cpuTrend(data?.timestamp, data?.cpuHistory);
    $('memory').textContent = fixed(data?.memory.percent);
    $('memory-detail').textContent = capacity(data?.memory.used, data?.memory.total);
    renderGpu(data?.gpu || {}, online);
    $('download').textContent = rate(data?.network?.rx);
    $('upload').textContent = rate(data?.network?.tx);
    for (const direction of ['rx', 'tx']) {
      $('boot-' + direction).textContent = data?.bootTraffic?.available ? memorySize(data.bootTraffic[direction]) : '--';
    }
    $('disk-read').textContent = rate(data?.disk?.read);
    $('disk-write').textContent = rate(data?.disk?.write);
    renderVolumes(data?.volumes);
    renderEvents(data?.events, online);
    for (const kind of ['cpu', 'memory', 'io']) {
      const rows = data?.processes?.available ? data.processes[kind] : [];
      ranks[kind] = renderRanking(kind, rows, online, ranks[kind], refresh);
    }

    const band = !online ? 'DORMANT' : data.cpu >= 80 ? 'BUSY' : data.cpu >= 25 ? 'WATCHFUL' : 'GRAZING';
    const state = $('entity-state');
    if (state.textContent !== band) {
      const initialized = Boolean(state.textContent);
      refresh.finish(state);
      state.textContent = band;
      if (initialized) refresh.play(state, 'slice');
    }
    $('entity-caption').textContent = captions[band];
    document.body.classList.toggle('high-load', band === 'BUSY');
    return band;
  }

  window.createAlpacaDashboard = function createAlpacaDashboard() {
    $('cpu-trend').title = '0–100%, oldest → newest; 2-second cells hold the latest sample for at most 6s; dots = no recent sample';
    $('vram').parentElement.title = 'Dedicated GPU memory usage; shared system memory is listed separately';
    $('gpu-shared').title = 'Shared system RAM used by this GPU / Windows sharing limit. This limit is not preallocated VRAM.';
    const refresh = createTextRefresh();
    let ranks = {}, hostOnline = false;
    return {
      update(data) {
        hostOnline = Boolean(data.hostname);
        return render(data, ranks, refresh);
      },
      offline() {
        hostOnline = false;
        refresh.finish($('device-name'));
        render(null, ranks, refresh);
      },
      frame: t => refresh.frame(t, hostOnline),
      configure: refresh.configure,
      suspend() {
        refresh.clear();
        hostOnline = false;
        ranks = {};
      }
    };
  };
})();
