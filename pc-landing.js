// PC website, logged out (2018 roblox.com): the top bar logs in right there, Play / About / Platforms
// scroll to their sections (the one you're on is underlined), and the sign up form sits in the white
// card on the coaster
import { api, setSession, pageAfterLogin } from './session.js';

const $ = id => document.getElementById(id);
export const isPcWeb = () => document.body.classList.contains('pcweb');

// The sign up form lives in the white card on PC, and back in the landing body everywhere else
export function placeSignup() {
  const form = $('signup'), card = $('pcl-card');
  if (isPcWeb()) { if (form.parentNode !== card) card.append(form); }
  else if (form.parentNode === card) $('login').before(form);
}

// Log In in the top bar
$('pcl-login').onsubmit = async e => {
  e.preventDefault();
  const err = $('pcl-err'), btn = e.target.querySelector('button');
  const username = $('pcl-user').value.trim(), password = $('pcl-pass').value;
  err.textContent = '';
  if (!username || !password) { err.textContent = 'Please enter your username and password.'; return; }
  btn.disabled = true;
  try {
    const r = await api('/api/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    if (r.error) { err.textContent = r.error; return; }
    setSession({ token: r.token, ...r.user, banned: r.banned || null });
    $('pcl-pass').value = '';
    location.hash = pageAfterLogin();
  } catch {
    err.textContent = 'Something went wrong. Please try again.';
  } finally {
    btn.disabled = false;
  }
};
['pcl-user', 'pcl-pass'].forEach(id => $(id).addEventListener('input', () => { $('pcl-err').textContent = ''; }));

// Play / About / Platforms
const SECTIONS = ['play', 'about', 'platforms'];
const barH = () => document.querySelector('.pcl-bar').offsetHeight;
document.querySelectorAll('[data-pcl]').forEach(a => a.onclick = () => {
  const el = $(`pcl-${a.dataset.pcl}`);
  scrollTo({ top: a.dataset.pcl === 'play' ? 0 : el.getBoundingClientRect().top + scrollY - barH(), behavior: 'smooth' });
});
function onScroll() {
  if (!isPcWeb() || $('landing').hidden) return;
  const y = barH() + 2;
  let at = 'play';
  for (const s of SECTIONS) if ($(`pcl-${s}`).getBoundingClientRect().top <= y) at = s;
  // The bottom of the page counts as Platforms
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) at = 'platforms';
  document.querySelectorAll('.pcl-nav a').forEach(a => a.classList.toggle('on', a.dataset.pcl === at));
  document.querySelector('.pcl-bar').classList.toggle('dark', $('pcl-play').getBoundingClientRect().bottom <= y);
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
export const pcLandingShown = onScroll;
