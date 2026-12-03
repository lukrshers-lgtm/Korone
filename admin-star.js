// Admin: invite creators with 100,000+ followers to the Star Creator program, or remove them
import { api } from './session.js';

const $ = id => document.getElementById(id);

function render(list) {
  const box = $('sa-list');
  if (!list.length) { box.innerHTML = '<p class="admin-empty">No Star Creators yet.</p>'; return; }
  box.replaceChildren(...list.map(s => {
    const el = document.createElement('div');
    el.className = 'sa-row';
    el.innerHTML = '<b></b><span class="sa-info"></span><button type="button" class="btn gray">Remove</button>';
    el.querySelector('b').textContent = s.username;
    el.querySelector('.sa-info').textContent = `${s.status === 'member' ? 'Member' : 'Invited'} · ${Number(s.followers).toLocaleString()} followers`;
    el.querySelector('button').onclick = () => send({ username: s.username, action: 'remove' });
    return el;
  }));
}

async function send(body) {
  $('sa-msg').textContent = '';
  const r = await api('/api/admin/stars', { method: 'POST', body: JSON.stringify(body) }).catch(() => ({ error: "Couldn't reach the server." }));
  if (r.error) { $('sa-msg').textContent = r.error; return false; }
  render(r.stars);
  return true;
}

$('star-admin').onsubmit = async e => {
  e.preventDefault();
  const username = $('sa-user').value.trim();
  if (!username) return;
  if (await send({ username, action: 'invite' })) $('sa-user').value = '';
};

export async function showStarAdmin() {
  const r = await api('/api/admin/stars').catch(() => null);
  if (r?.stars) render(r.stars);
}
