(() => {
  const productionHosts = new Set([
    'studystudio-tracker.vercel.app',
    'snucstudies.vercel.app'
  ]);

  if (!productionHosts.has(window.location.hostname)) return;

  window.va = window.va || function () {
    (window.vaq = window.vaq || []).push(arguments);
  };

  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.append(script);
})();
