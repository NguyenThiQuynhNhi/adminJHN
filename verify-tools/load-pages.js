const { JSDOM, VirtualConsole } = require('jsdom');
const base = 'http://127.0.0.1:8765/';
const pages = process.argv.slice(2);
(async () => {
  if (!pages.length) {
    console.error('Usage: node load-pages.js "path/to/page.html" [...]');
    process.exitCode = 2;
    return;
  }
  for (const page of pages) {
    const errors = [];
    const vc = new VirtualConsole();
    vc.on('jsdomError', e => {
      const message = (e.detail && e.detail.message) || e.message;
      if (!/Could not load link/.test(message)) errors.push(message);
    });
    vc.on('error', e => errors.push(String(e)));
    let dom;
    try {
      dom = await JSDOM.fromURL(base + encodeURI(page), {
        runScripts: 'dangerously',
        resources: 'usable',
        pretendToBeVisual: true,
        virtualConsole: vc,
        beforeParse(window) {
          window.structuredClone = value => JSON.parse(JSON.stringify(value));
          window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
          window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
        }
      });
      await new Promise(resolve => setTimeout(resolve, 900));
      const text = (dom.window.document.body.textContent || '').replace(/\\s+/g, ' ');
      const flags = ['CPM', '1,000 impressions', 'estimated impressions'].filter(term =>
        term === 'CPM' ? /CPM/i.test(text) : text.includes(term));
      console.log((errors.length ? 'ERR ' : 'ok  ') + page +
        ' | text=' + text.length + (flags.length ? ' | FLAGS: ' + flags.join(', ') : ''));
      errors.slice(0, 5).forEach(error => console.log('  ' + error));
    } catch (error) {
      console.log('LOADFAIL ' + page + ' | ' + error.message);
    } finally {
      if (dom) dom.window.close();
    }
  }
})();
