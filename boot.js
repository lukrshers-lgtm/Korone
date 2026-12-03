// The page websim opens is the only one that gets websim's runtime (WebsimSocket for multiplayer), so the
// game runs here too: ./?play=1[&place=<id>][&server=<id>][&test=1] swaps the site for game.html's page.
const q = new URLSearchParams(location.search);
// Shared links carry their page in ?go=/games/123 (a #hash can be dropped on the way in): turn it back into the route
if (q.has('go') && !q.has('play')) {
  const u = new URL(location.href);
  u.hash = '#' + q.get('go');
  u.searchParams.delete('go');
  history.replaceState(null, '', u);
}
if (q.has('play')) {
  const doc = new DOMParser().parseFromString(await (await fetch('game.html')).text(), 'text/html');
  document.title = doc.title;
  document.querySelectorAll('link[rel="stylesheet"]').forEach(l => { if (!l.href.includes('fonts.googleapis')) l.remove(); });
  await Promise.all([...doc.querySelectorAll('link[rel="stylesheet"]')].filter(l => !l.href.includes('fonts.googleapis')).map(l => new Promise(res => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = l.getAttribute('href');
    link.onload = link.onerror = res;
    document.head.append(link);
  })));
  document.body.className = doc.body.className;
  document.body.replaceChildren(...[...doc.body.childNodes].filter(n => n.nodeName !== 'SCRIPT').map(n => document.importNode(n, true)));
  await import('./js/main.js');
} else {
  await import('./site.js');
}
