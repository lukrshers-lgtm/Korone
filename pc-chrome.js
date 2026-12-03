// Website chrome (2018): the hamburger opens the side menu (it stays open until closed, and is
// remembered), the current page is marked in it, and Back To Top scrolls up.
const $ = id => document.getElementById(id);
const KEY = 'rbx2018.sideMenu';

const setOpen = on => {
  document.body.classList.toggle('side-open', on);
  $('nav-menu-btn').classList.toggle('on', on);
  try { localStorage.setItem(KEY, on ? '1' : ''); } catch {}
};
setOpen(!!localStorage.getItem(KEY) && innerWidth > 1100);
$('nav-menu-btn').onclick = () => setOpen(!document.body.classList.contains('side-open'));
// On narrow windows the menu covers the page: picking something closes it
$('side-menu').addEventListener('click', e => { if (e.target.closest('a') && innerWidth <= 1100) setOpen(false); });
$('back-top').onclick = e => { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); };

// The page showing, marked in the side menu; the name on top
export function syncSideMenu(page, username) {
  $('sm-name').textContent = username || '';
  document.querySelectorAll('#side-menu [data-side]').forEach(a => a.classList.toggle('on', a.dataset.side === page));
}
