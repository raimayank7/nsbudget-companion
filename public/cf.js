/* Cloudflare Web Analytics for the website pages (owner 11 Dec 2026), loaded only on the real site: test copies and previews
   would be refused by Cloudflare and show an error. The app at /app/ never loads this. */
(function () {
  if (location.hostname !== 'budget.niveshsahayak.in') return;
  var s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', '{"token": "489c5d5c177c4e4886cd9419c1867b06"}');
  document.head.appendChild(s);
})();
