(() => {
  'use strict';
  const R = globalThis.Recipro;
  const app = R.mount({
    mode: 'desk',
    bridge: R.extensionBridge(),
    cssURL: chrome.runtime.getURL('panel.css'),
  });
  app.ready.catch((e) => {
    document.querySelector('.flag').textContent = e.message;
  });
})();
