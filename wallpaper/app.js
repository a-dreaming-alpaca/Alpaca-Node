(() => {
  'use strict';

  // Keep the 1080p composition readable while allowing wider displays to use their full width.
  const stage = document.querySelector('main');
  function fitStage() {
    const scale = Math.max(1, Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    if (scale <= 1.001) {
      for (const property of ['width', 'height', 'max-width', 'margin', 'transform', 'transform-origin']) {
        stage.style.removeProperty(property);
      }
      return;
    }
    stage.style.width = window.innerWidth / scale + 'px';
    stage.style.height = window.innerHeight / scale + 'px';
    stage.style.maxWidth = 'none';
    stage.style.margin = '0';
    stage.style.transform = 'scale(' + scale + ')';
    stage.style.transformOrigin = 'top left';
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  const reporter = new window.AlpacaReports();
  const memory = new window.AlpacaMemory();
  const dashboard = window.createAlpacaDashboard();
  const renderer = window.createAlpacaRenderer(dashboard.frame);
  const music = window.createAlpacaMusic(() => renderer.glance(1800));
  const view = window.createAlpacaReportView(
    () => reporter.manualChatterStatus(Date.now()),
    () => publish(reporter.requestChatter(Date.now()))
  );
  const telemetry = window.createAlpacaTelemetry(update, offline);
  let latest = null;
  let memoryEnabled = true;
  let suspendedCore = null;
  let paused = false, pageHidden = false;
  let active = false;
  let clockTimer, saveTimer;

  function remember() {
    if (memoryEnabled) memory.save({ core: suspendedCore || reporter.snapshot(Date.now()), latest });
  }

  function publish(items) {
    if (!items.length) return;
    latest = items[items.length - 1];
    view.show(items);
    // Startup and telemetry recovery have their own animation sequences.
    if (latest.kind !== 'link') renderer.speak();
    renderer.glance(8000);
    remember();
  }

  function update(data) {
    const now = Date.now();
    publish(reporter.connection(true, now));
    publish(reporter.sample(data, now));
    renderer.setStatus({ online: true, loadBand: dashboard.update(data) });
  }

  function offline() {
    publish(reporter.connection(false, Date.now()));
    dashboard.offline();
    renderer.setStatus({ online: false, loadBand: 'DORMANT' });
  }

  function tick() {
    const now = new Date();
    document.getElementById('clock').textContent = now.toLocaleTimeString('en-GB', { hour12: false });
    document.getElementById('date').textContent = now.toLocaleDateString('en-CA');
  }

  // The host and page can suspend independently, and resume in either order.
  function syncActivity() {
    const next = !paused && !pageHidden;
    if (active === next) return;
    active = next;
    if (active) {
      if (suspendedCore) reporter.restore(suspendedCore, Date.now());
      suspendedCore = null;
      tick();
      clockTimer = setInterval(tick, 1000);
      saveTimer = setInterval(remember, 5000);
    } else {
      clearInterval(clockTimer);
      clearInterval(saveTimer);
      dashboard.suspend();
      suspendedCore = reporter.snapshot(Date.now());
      remember();
    }
    view.setActive(active);
    music.setActive(active && !document.hidden);
    renderer.setActive(active);
    telemetry.setActive(active);
  }

  window.wallpaperPropertyListener = {
    applyUserProperties(properties) {
      renderer.setOptions({ ambient: properties.ambient?.value, motion: properties.motion?.value });
      dashboard.configure({ motion: properties.motion?.value });
      if (typeof properties.memory?.value === 'boolean') {
        memoryEnabled = properties.memory.value;
        if (!memoryEnabled) memory.clear();
      }
      const settings = {};
      if (properties.personality) settings.personality = properties.personality.value;
      if (properties.quotes) settings.quotesEnabled = properties.quotes.value;
      if (properties.smalltalk) settings.smallTalkEnabled = properties.smalltalk.value;
      if (Object.keys(settings).length) {
        const now = Date.now();
        if (suspendedCore) reporter.restore(suspendedCore, now);
        reporter.configure(settings, now);
        if (suspendedCore) suspendedCore = reporter.snapshot(now);
      }
      remember();
      view.refreshAction();
    },
    applyGeneralProperties(properties) {
      if (properties.fps) {
        const frameRate = Number(properties.fps);
        renderer.setFps(frameRate);
        dashboard.configure({ frameRate });
      }
    },
    setPaused(value) {
      paused = value;
      syncActivity();
    }
  };

  window.addEventListener('pagehide', () => {
    pageHidden = true;
    syncActivity();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      pageHidden = false;
      syncActivity();
    }
  });
  document.addEventListener('visibilitychange', () => {
    music.setActive(active && !document.hidden);
    if (document.hidden) remember();
  });

  const saved = memory.read();
  if (saved && reporter.restore(saved.core, Date.now()) && saved.latest) {
    latest = saved.latest;
    view.show([latest], true);
  } else {
    publish([{ text: "I'm here. Waiting for a telemetry heartbeat.", kind: 'link', time: Date.now() }]);
  }
  offline();
  syncActivity();
})();
