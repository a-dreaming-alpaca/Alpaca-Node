(() => {
  'use strict';

  const endpoint = 'http://127.0.0.1:8765/metrics';
  const pollDelay = 2000;
  const requestTimeout = 12000;

  function validSample(data) {
    return Number.isFinite(data?.cpu) && Number.isFinite(data.memory?.percent)
      && Array.isArray(data.cores) && Number.isFinite(Date.parse(data.timestamp))
      && Array.isArray(data.volumes ?? []) && Array.isArray(data.events?.items ?? [])
      && Array.isArray(data.cpuHistory ?? []);
  }

  window.createAlpacaTelemetry = function createAlpacaTelemetry(onSample, onOffline) {
    let active = false;
    let current = null;
    let timer;

    async function poll() {
      if (!active || current) return;
      const request = new AbortController();
      current = request;
      timer = setTimeout(() => request.abort(), requestTimeout);
      let data;
      try {
        const response = await fetch(endpoint, { cache: 'no-store', signal: request.signal });
        if (response.ok) data = await response.json();
      } catch {
        // A timeout or transport error on the current request is a lost connection.
      }
      // Even after abort, a queued completion may arrive after the page resumes.
      // Only the request that owns the timer can publish or schedule another poll.
      if (current !== request) return;
      clearTimeout(timer);
      current = null;
      timer = setTimeout(poll, pollDelay);
      if (!request.signal.aborted && validSample(data)) onSample(data);
      else onOffline();
    }

    function setActive(value) {
      if (active === value) return;
      active = value;
      if (active) {
        poll();
      } else {
        clearTimeout(timer);
        const previous = current;
        current = null;
        previous?.abort();
      }
    }

    return { setActive };
  };
})();
