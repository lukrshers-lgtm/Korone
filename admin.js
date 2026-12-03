// Admin page: accessories, bundles, prices, Robux, bans and account controls. The server checks who is asking.
import { api, getSession, setSession } from './session.js';
import { syncRobux } from './robux.js';
import { showAccessoryMaker } from './admin-accessories.js';
import { showShopAdmin } from './admin-shop.js';
import { showPromoAdmin } from './admin-promo.js';
import { showStarAdmin } from './admin-star.js';
import { loadDevexAdmin } from './devex.js';

const $ = id => document.getElementById(id);

async function busy(form, fn) {
  const btn = form.querySelector('button[type=submit]');
  btn.disabled = true;
  try { return await fn(); } catch { return { error: 'Something went wrong. Please try again.' }; } finally { btn.disabled = false; }
}

function renderBans(bans) {
  $('admin-bans').replaceChildren(...bans.map(b => {
    const row = document.createElement('div');
    row.className = 'admin-ban';
    const who = document.createElement('b');
    who.textContent = b.username;
    const note = document.createElement('span');
    const until = b.expires_at ? `until ${new Date(b.expires_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}` : 'forever';
    note.textContent = `${until} · ${b.reason}`;
    const unban = document.createElement('button');
    unban.type = 'button';
    unban.className = 'btn gray';
    unban.textContent = 'Unban';
    unban.onclick = async () => {
      unban.disabled = true;
      const r = await api(`/api/admin/ban/${encodeURIComponent(b.username)}`, { method: 'DELETE' }).catch(() => null);
      if (r?.bans) { renderBans(r.bans); loadAdmin(); } else unban.disabled = false;
    };
    row.append(who, note, unban);
    return row;
  }));
}

// Appeals: who, their ban's note, what they wrote; Unban lifts the ban, Deny tells them it was denied
function renderAppeals(list) {
  const box = $('admin-appeals');
  if (!list.length) { box.innerHTML = '<p class="admin-empty">No appeals waiting.</p>'; return; }
  box.replaceChildren(...list.map(a => {
    const el = document.createElement('div');
    el.className = 'admin-appeal';
    el.innerHTML = '<div class="aa-head"><b></b><span></span></div><p class="aa-note"></p><p class="aa-text"></p><div class="aa-buttons"></div>';
    el.querySelector('b').textContent = a.username;
    el.querySelector('.aa-head span').textContent = new Date(a.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
    el.querySelector('.aa-note').textContent = `Moderator Note: ${a.reason}`;
    el.querySelector('.aa-text').textContent = a.text;
    const btn = (label, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `btn ${cls}`; b.textContent = label;
      b.onclick = async () => { b.disabled = true; await fn().catch(() => {}); b.disabled = false; };
      el.querySelector('.aa-buttons').append(b);
    };
    btn('Unban', 'green', async () => {
      const r = await api(`/api/admin/ban/${encodeURIComponent(a.username)}`, { method: 'DELETE' });
      if (r?.bans) { renderBans(r.bans); loadAdmin(); }
    });
    btn('Deny', 'gray', async () => {
      const r = await api(`/api/admin/appeals/${a.id}`, { method: 'DELETE' });
      if (r?.appeals) renderAppeals(r.appeals);
    });
    return el;
  }));
}

// Reports from the in-game Report menu: who reported, what and why; a place report links to the place,
// a player report opens that player's chat history (in games and in messages)
const when = t => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
function renderReports(list) {
  const box = $('admin-reports');
  if (!list.length) { box.innerHTML = '<p class="admin-empty">No reports.</p>'; return; }
  box.replaceChildren(...list.map(r => {
    const el = document.createElement('div');
    el.className = 'admin-appeal admin-report';
    el.innerHTML = '<div class="aa-head"><b></b><span></span></div><p class="aa-note"></p><p class="aa-text"></p><div class="aa-buttons"></div><div class="ar-log" hidden></div>';
    el.querySelector('b').textContent = r.reported ? `Player: ${r.reported}` : /^(Game|Catalog Item|User Ad): /.test(r.place) ? r.place : `Place: ${r.place}`;
    el.querySelector('.aa-head span').textContent = when(r.created_at);
    el.querySelector('.aa-note').textContent = `${r.reason} · reported by ${r.account || 'someone signed out'}${r.reported ? ` · in ${r.place.split(' / player:')[0]}` : ''}`;
    el.querySelector('.aa-text').textContent = r.description || '(no description)';
    const buttons = el.querySelector('.aa-buttons');
    const btn = (label, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `btn ${cls}`; b.textContent = label; b.onclick = fn;
      buttons.append(b);
      return b;
    };
    if (r.game) btn('View Place', 'blue', () => { location.hash = `#/games/${r.game}`; });
    if (r.reported) {
      const log = el.querySelector('.ar-log');
      const b = btn('Chat History', 'gray', async () => {
        if (!log.hidden) { log.hidden = true; return; }
        b.disabled = true;
        const h = await api(`/api/admin/chatlog?user=${encodeURIComponent(r.reported)}`).catch(() => null);
        b.disabled = false;
        log.hidden = false;
        if (!h || h.error) { log.textContent = h?.error || "Couldn't load the chat history."; return; }
        const lines = [...h.game.map(m => ({ at: m.at, where: m.game === 'baseplate' ? 'Baseplate' : `Game ${m.game}`, text: m.text })),
          ...h.messages.map(m => ({ at: m.at, where: `Message to ${m.recipient || '?'}`, text: m.body.startsWith('{') ? '(shared a game)' : m.body }))]
          .sort((a, c) => c.at - a.at);
        if (!lines.length) { log.textContent = `${h.username} hasn't chatted yet.`; return; }
        log.replaceChildren(...lines.map(l => {
          const row = document.createElement('p');
          row.innerHTML = '<time></time><i></i><span></span>';
          row.querySelector('time').textContent = when(l.at);
          row.querySelector('i').textContent = l.where;
          row.querySelector('span').textContent = l.text;
          return row;
        }));
      });
    }
    return el;
  }));
}

// Purchases: who bought what with credits; paying less than the price is marked in red
function renderPurchases(list) {
  const box = $('admin-purchases');
  if (!list.length) { box.innerHTML = '<p class="admin-empty">No purchases yet.</p>'; return; }
  box.replaceChildren(...list.map(p => {
    const el = document.createElement('div');
    el.className = 'admin-appeal' + (p.short ? ' ap-short' : '');
    el.innerHTML = '<div class="aa-head"><b></b><span></span></div><p class="aa-note"></p>';
    el.querySelector('b').textContent = `${p.username || p.name_key} · ${p.kind === 'robux' ? `${p.value.toLocaleString()} Robux` : `Builders Club ${p.value}`}`;
    el.querySelector('.aa-head span').textContent = when(p.at);
    el.querySelector('.aa-note').textContent = `${p.short ? 'PAID LESS: ' : ''}paid ${p.credits_paid} of ${p.credits_due} credits` +
      `${p.robux_given ? ` · got ${p.robux_given.toLocaleString()} Robux` : ''} · order #${p.order_id}${p.ip ? ` · IP ${p.ip}` : ''}`;
    return el;
  }));
}

export async function loadAdmin() {
  showAccessoryMaker();
  showShopAdmin();
  showPromoAdmin();
  showStarAdmin();
  loadDevexAdmin();
  const [r, ap] = await Promise.all([api('/api/admin/bans').catch(() => null), api('/api/admin/appeals').catch(() => null)]);
  if (r?.bans) renderBans(r.bans);
  if (ap?.appeals) renderAppeals(ap.appeals);
  const pu = await api('/api/admin/purchases').catch(() => null);
  if (pu?.purchases) renderPurchases(pu.purchases);
  const rp = await api('/api/admin/reports').catch(() => null);
  if (rp?.reports) renderReports(rp.reports);
  const st = await api('/api/admin/support').catch(() => null);
  if (st?.tickets) renderTickets(st.tickets);
}

// Contact Us messages from Roblox Support
function renderTickets(list) {
  const box = $('admin-support');
  if (!list.length) { box.innerHTML = '<p class="admin-empty">No support messages.</p>'; return; }
  box.replaceChildren(...list.map(t => {
    const el = document.createElement('div');
    el.className = 'admin-appeal';
    el.innerHTML = '<div class="aa-head"><b></b><span></span></div><p class="aa-note"></p><p class="aa-text"></p>';
    el.querySelector('b').textContent = t.category;
    el.querySelector('.aa-head span').textContent = when(t.created_at);
    el.querySelector('.aa-note').textContent = `${t.first_name} · ${t.email} · ${t.username || 'no username'} · ${t.device}${t.account ? ` · signed in as ${t.account}` : ''}`;
    el.querySelector('.aa-text').textContent = t.description;
    return el;
  }));
}

$('admin-robux').addEventListener('submit', async e => {
  e.preventDefault();
  const input = $('admin-robux-amount');
  const amount = Number(input.value);
  if (!amount) return;
  const username = $('admin-robux-user').value.trim();
  const r = await busy(e.target, () => api('/api/admin/robux', { method: 'POST', body: JSON.stringify({ amount, username }) }));
  const msg = $('admin-robux-msg');
  msg.classList.toggle('ok', !r.error);
  if (r.error) { msg.textContent = r.error; return; }
  input.value = '';
  if (!r.self) { msg.textContent = `Sent ${amount.toLocaleString()} Robux to ${r.username}. They have ${r.robux.toLocaleString()} now.`; return; }
  msg.textContent = `+${amount.toLocaleString()} Robux. You have ${r.robux.toLocaleString()} now.`;
  setSession({ ...getSession(), robux: r.robux });
  syncRobux();
});

$('admin-ban').addEventListener('submit', async e => {
  e.preventDefault();
  const user = $('admin-ban-user'), reason = $('admin-ban-reason'), msg = $('admin-ban-msg');
  const r = await busy(e.target, () => api('/api/admin/ban', { method: 'POST', body: JSON.stringify({ username: user.value, reason: reason.value, hours: Number($('admin-ban-hours').value) }) }));
  msg.classList.toggle('ok', !r.error);
  if (r.error) { msg.textContent = r.error; return; }
  const len = $('admin-ban-hours').selectedOptions[0].textContent;
  msg.textContent = `${user.value.trim()} is banned (${len}).`;
  user.value = reason.value = '';
  renderBans(r.bans);
});
