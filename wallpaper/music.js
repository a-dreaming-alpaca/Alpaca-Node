(() => {
  'use strict';

  const bridgeUrl = 'http://127.0.0.1:8766';
  const previewOrigins = new Set(['http://127.0.0.1:8765', 'http://localhost:8765']);
  const playbackStates = new Set(['idle', 'playing', 'paused', 'starting', 'other', 'unavailable']);
  const previewKey = 'alpaca-node.music.preview';

  async function pairingToken() {
    const location = window.location;
    if (location.protocol === 'file:') {
      // Only an installed local wallpaper can load its private pairing file.
      await new Promise(resolve => {
        const script = document.createElement('script');
        script.src = 'music-pair.local.js';
        script.onload = script.onerror = resolve;
        document.head.append(script);
      });
      return window.AlpacaMusicPair?.token;
    }
    if (!previewOrigins.has(location.origin)) return null;
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (fragment.has('music')) {
      const token = fragment.get('music');
      window.history.replaceState(null, '', location.pathname + location.search);
      try { window.sessionStorage.setItem(previewKey, token); } catch { /* tab storage is optional */ }
      return token;
    }
    try { return window.sessionStorage.getItem(previewKey); } catch { return null; }
  }

  window.createAlpacaMusic = function createAlpacaMusic(onMusicStarted) {
    const group = document.getElementById('music-actions');
    const title = document.getElementById('music-title');
    const main = document.getElementById('music-main');
    const next = document.getElementById('music-next');
    const cancel = document.getElementById('music-cancel');
    let token;
    let active = false;
    let state = { state: 'unavailable' };
    let request;
    let timer;
    let confirmation;
    let glanceBefore = 0;
    let feedback = '';
    let refreshDelay = 2500;

    function render() {
      const busy = Boolean(request?.action);
      const playing = state.state === 'playing' && !busy && !feedback;
      const labels = { idle: 'Play music.', other: 'Play music.', paused: 'Resume music.',
        playing: 'Pause.', starting: 'Starting…', unavailable: 'Music unavailable.' };
      group.dataset.playing = String(playing);
      title.hidden = !playing;
      title.textContent = state.title || 'Now playing.';
      main.textContent = busy ? 'One moment…' : feedback || (confirmation ? 'Switch to music?' : labels[state.state]);
      main.setAttribute('aria-label', playing && state.title ? 'Pause ' + state.title : main.textContent);
      main.disabled = !active || busy || Boolean(feedback) || state.state === 'unavailable' || state.state === 'starting';
      next.hidden = !playing;
      cancel.hidden = !confirmation || busy;
    }

    function sync(view) {
      if (!view || !playbackStates.has(view.state)) throw new Error('Invalid playback state');
      state = view;
      if (view.state !== 'other' || confirmation?.until <= Date.now()) confirmation = null;
      if (glanceBefore && Date.now() <= glanceBefore && view.state === 'playing') {
        glanceBefore = 0;
        onMusicStarted();
      }
    }

    async function refresh(action, confirmToken) {
      if (!active || !token || request?.action || (!action && request)) return;
      clearTimeout(timer);
      request?.controller.abort();
      const current = { controller: new AbortController(), action };
      request = current;
      const timeout = setTimeout(() => current.controller.abort(), action ? 15000 : 5000);
      const route = action ? '/action/' + action : '/state';
      const headers = { Authorization: 'Bearer ' + token };
      if (confirmToken) headers['X-Music-Confirm'] = confirmToken;
      feedback = '';
      render();
      try {
        const response = await fetch(bridgeUrl + route, {
          method: action ? 'POST' : 'GET', headers, signal: current.controller.signal,
          cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
        });
        if (!response.ok) throw new Error('Player did not accept the request');
        const view = await response.json();
        if (current !== request) return;
        if (action === 'open' && view.state === 'other' && view.confirmToken) {
          confirmation = { token: view.confirmToken, until: Date.now() + 10000 };
        }
        if (['open', 'switch', 'resume'].includes(action) && ['starting', 'playing'].includes(view.state)) {
          glanceBefore = Date.now() + 12000;
        }
        sync(view);
        refreshDelay = 2500;
      } catch {
        if (current !== request) return;
        confirmation = null;
        glanceBefore = 0;
        state = { state: 'unavailable' };
        if (action) feedback = 'Music action unavailable.';
        refreshDelay = action ? 2500 : Math.min(30000, refreshDelay * 2);
      } finally {
        clearTimeout(timeout);
        if (current === request) {
          request = null;
          render();
          timer = setTimeout(() => refresh(), refreshDelay);
        }
      }
    }

    function cancelSwitch() {
      confirmation = null;
      render();
    }
    main.addEventListener('click', () => {
      if (!active || main.disabled || request?.action) return;
      if (confirmation) {
        const pending = confirmation;
        cancelSwitch();
        if (Date.now() < pending.until) refresh('switch', pending.token);
        return;
      }
      const actions = { idle: 'open', other: 'open', playing: 'pause', paused: 'resume' };
      if (actions[state.state]) refresh(actions[state.state]);
    });
    next.addEventListener('click', () => {
      if (!next.hidden && state.state === 'playing') refresh('next');
    });
    cancel.addEventListener('click', cancelSwitch);
    group.addEventListener('keydown', event => {
      if (event.key === 'Escape' && confirmation) {
        cancelSwitch();
        main.focus();
      }
    });

    function setActive(value) {
      if (value === active) return;
      active = value;
      clearTimeout(timer);
      request?.controller.abort();
      request = null;
      confirmation = null;
      glanceBefore = 0;
      feedback = '';
      state = { state: 'unavailable' };
      refreshDelay = 2500;
      render();
      if (active && token) refresh();
    }

    pairingToken().then(value => {
      if (typeof value !== 'string' || !/^[a-zA-Z0-9+/=_-]{32,256}$/.test(value)) return;
      token = value;
      group.hidden = false;
      if (active) refresh();
    }).catch(() => { /* unpaired wallpaper: keep the optional action hidden */ });
    return { setActive };
  };
})();
