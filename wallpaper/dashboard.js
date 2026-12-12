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

  function renderRanking(kind, rows, online) {
    const list = $('top-' + kind);
    if (!Array.isArray(rows) || !rows.length) {
      list.replaceChildren(element('li', online ? 'Process counters unavailable' : 'Collector offline', 'empty'));
      return;
    }
    list.replaceChildren();
    rows.slice(0, 4).forEach((row, index) => {
      const item = document.createElement('li');
      const rank = element('span', String(index + 1).padStart(2, '0'), 'rank-number');
      const name = element('span', row.name, 'process-name');
      name.title = row.name;
      if (row.count > 1) name.append(element('small', '×' + row.count));
      item.append(rank, name, element('span', formats[kind](row[kind]), 'process-value'));
      list.append(item);
    });
  }

  function render(data) {
    const online = Boolean(data);
    document.body.classList.toggle('offline', !online);
    $('status-dot').classList.toggle('online', online);
    $('connection').textContent = online ? 'TELEMETRY CONNECTED' : 'TELEMETRY OFFLINE';

    // Preserve the host identity and last update time on disconnect, but clear all live readings.
    if (online) {
      $('device-name').textContent = data.hostname || 'LOCAL HOST';
      $('device-name').title = data.hostname || '';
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
      renderRanking(kind, data?.processes?.available ? data.processes[kind] : [], online);
    }

    const band = !online ? 'DORMANT' : data.cpu >= 80 ? 'BUSY' : data.cpu >= 25 ? 'WATCHFUL' : 'GRAZING';
    $('entity-state').textContent = band;
    $('entity-caption').textContent = captions[band];
    document.body.classList.toggle('high-load', band === 'BUSY');
    return band;
  }

  window.createAlpacaDashboard = function createAlpacaDashboard() {
    $('cpu-trend').title = '0–100%, oldest → newest; 2-second cells hold the latest sample for at most 6s; dots = no recent sample';
    $('vram').parentElement.title = 'Dedicated GPU memory usage; shared system memory is listed separately';
    $('gpu-shared').title = 'Shared system RAM used by this GPU / Windows sharing limit. This limit is not preallocated VRAM.';
    return { update: render, offline: () => render(null) };
  };
})();
