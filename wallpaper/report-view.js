(() => {
  'use strict';

  const messages = {
    ready: 'A quote or a little alpaca talk.',
    disabled: 'Enable quotes or small talk in wallpaper settings.',
    priority: 'A report comes first. One moment.',
    cooldown: 'Let that thought settle.',
    paused: 'Taking a quiet pause.'
  };

  function createArticle(item, restored) {
    const article = document.createElement('article');
    article.className = 'spoken-report';
    article.dataset.kind = item.kind;
    const date = new Date(item.time);
    const time = document.createElement('time');
    const today = date.toDateString() === new Date().toDateString();
    time.textContent = (today ? '' : date.toLocaleDateString('en-CA') + ' ')
      + date.toLocaleTimeString('en-GB', { hour12: false });
    if (restored) time.title = 'Saved report · ' + date.toLocaleString();
    const text = document.createElement('p');
    text.textContent = item.kind === 'quote' ? '“' + item.text + '”' : item.text;
    article.append(time, text);
    if (item.author) {
      const author = document.createElement('div');
      author.className = 'report-author';
      author.textContent = '— ' + item.author;
      article.append(author);
    }
    if (item.source) article.title = 'DSA course slide: ' + item.source;
    return article;
  }

  function alignReports() {
    const column = document.querySelector('.report-column');
    const row = document.querySelector('.telemetry-grid .stat-row');
    const rect = column.getBoundingClientRect();
    const scale = rect.width / column.offsetWidth || 1;
    // Align the body after the 14px timestamp and 9px gap.
    const top = (row.getBoundingClientRect().top - rect.top) / scale - 23;
    column.style.setProperty('--report-top', Math.max(0, top) + 'px');
  }

  window.createAlpacaReportView = function createAlpacaReportView(getStatus, onRequest) {
    const button = document.getElementById('ask-alpaca');
    const status = document.getElementById('ask-status');
    const stream = document.getElementById('report-stream');
    const reports = [];
    let active = false;
    let timer;

    function refreshAction() {
      const state = active ? getStatus() : 'paused';
      button.disabled = state !== 'ready';
      if (status.dataset.state !== state) {
        status.dataset.state = state;
        status.textContent = messages[state];
      }
    }

    function layout() {
      const visible = window.AlpacaReports.historyLayout(reports, Date.now());
      for (let i = reports.length - 1; i >= 0; i--) {
        if (!visible.some(item => item.report === reports[i])) reports.splice(i, 1)[0].el.remove();
      }
      let y = 0;
      visible.forEach(({ report, scale, opacity }, index) => {
        report.el.style.transform = 'translateY(' + y + 'px) scale(' + scale + ')';
        report.el.style.opacity = opacity;
        report.el.classList.toggle('latest', index === 0);
        y += report.el.offsetHeight * scale + 22;
      });
      refreshAction();
    }

    function show(items, restored = false) {
      const now = Date.now();
      for (const item of items) {
        if (reports.length) reports[0].retiredAt = now;
        const el = createArticle(item, restored);
        stream.prepend(el);
        reports.unshift({ el, born: now, retiredAt: null });
      }
      while (reports.length > 3) reports.pop().el.remove();
      layout();
    }

    function setActive(value) {
      if (active === value) return;
      active = value;
      clearInterval(timer);
      if (active) {
        layout();
        timer = setInterval(layout, 500);
      } else {
        refreshAction();
      }
    }

    button.addEventListener('click', () => {
      if (active) onRequest();
      refreshAction();
    });
    const observer = new ResizeObserver(alignReports);
    for (const selector of ['.workspace', '.telemetry-grid', '.session-info', '.system-events']) {
      observer.observe(document.querySelector(selector));
    }
    window.addEventListener('resize', alignReports);
    document.fonts.ready.then(alignReports);
    alignReports();
    return { show, setActive, refreshAction };
  };
})();
