(() => {
  'use strict';
  if (window.top !== window) return;
  const R = globalThis.Recipro;
  const app = R.mount({
    mode: 'live',
    bridge: R.extensionBridge(),
    cssURL: chrome.runtime.getURL('panel.css'),
  });
  const toggle = (message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message?.checkList) {
      reply(R.onList(message.checkList) && R.identity() === message.checkList);
      return;
    }
    if (!message?.toggleRecipro) return;
    app.toggle();
    reply(true);
  };
  chrome.runtime.onMessage.addListener(toggle);
  app.ready.catch((e) => {
    chrome.runtime.onMessage.removeListener(toggle);
    app.destroy();
    console.warn('互关清单', e.message);
  });
})();
