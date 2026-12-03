// Creator money: the Developer Exchange tab on Create, gamepasses in a game's Store, the 7-day daily
// rewards, and the admin's list of exchange requests (with each creator's websim profile and credits to send).
import { api, getSession, setSession } from './session.js';
import { alertWindow, robuxTag, esc, shortfall, syncRobux } from './robux.js';

const $ = id => document.getElementById(id);
const fmt = n => Number(n || 0).toLocaleString();
const when = t => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
const setBalance = n => { if (typeof n === 'number') { setSession({ ...getSession(), robux: n }); syncRobux(); } };
const RATE = 0.25, MIN = 10000;

// ---------- Create: My Creations / Developer Exchange ----------
$('cr-tabs').onclick = e => {
  const t = e.target.closest('[data-crtab]')?.dataset.crtab;
  if (t) showCreateTab(t);
};
export function showCreateTab(t) {
  $('cr-tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.crtab === t));
  $('create-mine').hidden = t !== 'mine';
  $('create-devex').hidden = t !== 'devex';
  if (t === 'devex') loadDevex();
}

const EARN_LABEL = { shirt: 'Shirt sold', pants: 'Pants sold', pass: 'Gamepass sold', play: 'New player', access: 'Game access sold' };
const STATUS = { pending: 'Waiting for the admin', paid: 'Paid', declined: 'Declined · Robux returned' };
function renderDevex(r) {
  $('dx-earned').innerHTML = robuxTag(r.earned);
  $('dx-avail').innerHTML = robuxTag(r.available);
  $('dx-done').innerHTML = robuxTag(r.exchanged);
  $('dx-requests').innerHTML = r.requests.length ? '' : '<p class="admin-empty">No requests yet.</p>';
  for (const q of r.requests) {
    const el = document.createElement('div');
    el.className = `dx-row ${q.status}`;
    el.innerHTML = `<span>${robuxTag(q.robux)} → <b>${fmt(q.credits)} credits</b></span><i>${STATUS[q.status] || q.status} · ${when(q.created_at)}</i>`;
    $('dx-requests').append(el);
  }
  $('dx-recent').innerHTML = r.recent.length ? '' : '<p class="admin-empty">Sell clothing or gamepasses, or get players in your games, to earn Robux.</p>';
  for (const e of r.recent) {
    const el = document.createElement('div');
    el.className = 'dx-row';
    el.innerHTML = `<span>+${robuxTag(e.amount)} · ${EARN_LABEL[e.kind] || e.kind}</span><i>${when(e.at)}</i>`;
    $('dx-recent').append(el);
  }
}
async function loadDevex() {
  const r = await api('/api/devex').catch(() => null);
  if (r && !r.error) renderDevex(r);
}
$('dx-amount').oninput = () => { $('dx-gets').textContent = `= ${fmt(Math.floor((+$('dx-amount').value || MIN) * RATE))} credits`; };
$('dx-form').onsubmit = async e => {
  e.preventDefault();
  const robux = Math.floor(+$('dx-amount').value);
  const err = $('dx-err');
  if (!(robux >= MIN)) { err.textContent = `You can exchange ${fmt(MIN)} Robux or more.`; return; }
  const ok = await alertWindow({ title: 'Developer Exchange', html: `Exchange ${robuxTag(robux)} for <b>${fmt(Math.floor(robux * RATE))} credits</b>? The Robux are held until the admin sends your credits.`, confirm: 'Request' });
  if (!ok) return;
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  const r = await api('/api/devex', { method: 'POST', body: JSON.stringify({ robux }) }).catch(() => ({ error: 'Something went wrong. Please try again.' }));
  btn.disabled = false;
  err.textContent = r.error || '';
  if (r.error) return;
  $('dx-amount').value = '';
  setBalance(r.balance);
  renderDevex(r);
};

// ---------- Game Store: gamepasses ----------
let passSeq = 0;
export async function loadPasses(g) {
  const mine = ++passSeq, box = $('gd-passes'), form = $('gd-pass-add');
  const r = await api(`/api/games/${g.id}/passes`).catch(() => null);
  if (mine !== passSeq) return;
  form.hidden = !r?.canEdit;
  if (!r?.passes) { box.innerHTML = '<p class="gd-empty">Couldn\'t load gamepasses.</p>'; return; }
  renderPasses(g, r);
  form.onsubmit = async e => {
    e.preventDefault();
    const res = await api(`/api/games/${g.id}/passes`, { method: 'POST', body: JSON.stringify({ name: $('gd-pass-name').value, description: $('gd-pass-desc').value, price: +$('gd-pass-price').value }) })
      .catch(() => ({ error: "Couldn't reach the server." }));
    $('gd-pass-err').textContent = res.error || '';
    if (res.error) return;
    $('gd-pass-name').value = $('gd-pass-desc').value = '';
    renderPasses(g, res);
  };
}
function renderPasses(g, r) {
  const box = $('gd-passes');
  box.innerHTML = r.passes.length ? '' : '<p class="gd-empty">This game has no items for sale.</p>';
  for (const p of r.passes) {
    const el = document.createElement('div');
    el.className = 'gd-pass' + (p.owned ? ' owned' : '');
    el.innerHTML = '<div class="gp-icon">GP</div><div class="gp-info"><b></b><p></p><span class="gp-price"></span></div><div class="gp-btns"></div>';
    el.querySelector('b').textContent = p.name;
    el.querySelector('p').textContent = p.description;
    el.querySelector('.gp-price').innerHTML = robuxTag(p.price) + (r.canEdit ? ` · ${fmt(p.sales)} sold` : '');
    const btns = el.querySelector('.gp-btns');
    const buy = Object.assign(document.createElement('button'), { type: 'button', className: `btn ${p.owned ? 'gray' : 'green'}`, textContent: p.owned ? 'Owned' : 'Buy', disabled: p.owned });
    buy.onclick = () => buyPass(g, p);
    btns.append(buy);
    if (r.canEdit) {
      const del = Object.assign(document.createElement('button'), { type: 'button', className: 'gd-badge-del', textContent: 'Delete' });
      del.onclick = async () => {
        if (!confirm(`Delete the "${p.name}" gamepass? Everyone who bought it will lose it.`)) return;
        const res = await api(`/api/games/${g.id}/passes/${p.id}`, { method: 'DELETE' }).catch(() => null);
        if (res?.passes) renderPasses(g, res);
      };
      btns.append(del);
    }
    box.append(el);
  }
}
// Paid-access games: buy the right to join (true once you have it)
export async function buyAccess(g) {
  const balance = getSession()?.robux ?? 0, item = { name: g.title, price: g.price };
  if (balance < g.price) { shortfall(item, g.price - balance); return false; }
  const yes = await alertWindow({
    title: 'Buy Access',
    html: `Would you like to buy access to <b>${esc(g.title)}</b> for ${robuxTag(g.price)}?<div class="al-after">Your balance after this transaction will be ${robuxTag(balance - g.price)}</div>`,
    confirm: 'Buy Now',
  });
  if (!yes) return false;
  const r = await api(`/api/places/${g.place}/buy`, { method: 'POST', body: JSON.stringify({ price: g.price }) }).catch(() => ({}));
  setBalance(r.robux);
  if (r.shortfall) { shortfall(item, r.shortfall); return false; }
  if (r.owned) return true;
  alertWindow({ title: 'Purchase Failed', html: esc(r.error || 'Something went wrong. Please try again.'), confirm: 'OK', cancel: false });
  return false;
}
async function buyPass(g, p) {
  const balance = getSession()?.robux ?? 0;
  if (balance < p.price) return shortfall(p, p.price - balance);
  const yes = await alertWindow({
    title: 'Buy Gamepass',
    html: `Would you like to buy <b>${esc(p.name)}</b> for ${robuxTag(p.price)}?<div class="al-after">Your balance after this transaction will be ${robuxTag(balance - p.price)}</div>`,
    confirm: 'Buy Now',
  });
  if (!yes) return;
  const r = await api(`/api/games/${g.id}/passes/${p.id}/buy`, { method: 'POST', body: JSON.stringify({ price: p.price }) }).catch(() => ({}));
  setBalance(r.robux);
  if (r.shortfall) return shortfall(p, r.shortfall);
  if (r.passes) return renderPasses(g, r);
  alertWindow({ title: 'Purchase Failed', html: esc(r.error || 'Something went wrong. Please try again.'), confirm: 'OK', cancel: false });
}

// ---------- Daily rewards: day 1 to 7, then they're done ----------
export async function showDaily() {
  const r = await api('/api/daily').catch(() => null);
  if (!r?.claimable) return;
  const tiles = r.rewards.map((n, i) => `<div class="dr-day${i < r.claims ? ' got' : i === r.claims ? ' now' : ''}"><small>Day ${i + 1}</small>${robuxTag(n)}</div>`).join('');
  const yes = await alertWindow({ title: 'Daily Reward', html: `<div class="dr-days">${tiles}</div>`, confirm: `Claim Day ${r.claims + 1}` });
  if (!yes) return;
  const c = await api('/api/daily', { method: 'POST', body: '{}' }).catch(() => null);
  if (!c?.got) return;
  setBalance(c.robux);
  alertWindow({ title: 'Daily Reward', html: `You got ${robuxTag(c.got)}!${c.claims >= c.rewards.length ? '<br>That was the last daily reward.' : ' Come back tomorrow.'}`, confirm: 'OK', cancel: false });
}

// ---------- Admin: exchange requests ----------
export async function loadDevexAdmin() {
  const r = await api('/api/admin/devex').catch(() => null);
  if (r?.requests) renderDevexAdmin(r.requests);
}
function renderDevexAdmin(list) {
  const box = $('admin-devex');
  if (!list.length) { box.innerHTML = '<p class="admin-empty">No exchange requests.</p>'; return; }
  box.replaceChildren(...list.map(q => {
    const el = document.createElement('div');
    el.className = `admin-appeal dx-admin ${q.status}`;
    const ws = q.websim_user || '';
    el.innerHTML = `<div class="aa-head"><a class="dx-who" target="_blank" rel="noopener"><img alt=""><b></b></a><span></span></div>` +
      `<p class="dx-send"></p><p class="aa-note"></p><div class="aa-buttons"></div>`;
    const who = el.querySelector('.dx-who');
    who.href = `https://websim.com/@${encodeURIComponent(ws)}`;
    who.querySelector('img').src = `https://images.websim.com/avatar/${encodeURIComponent(ws)}`;
    who.querySelector('b').textContent = `@${ws}`;
    el.querySelector('.aa-head span').textContent = when(q.created_at);
    el.querySelector('.dx-send').innerHTML = `Send <b>${fmt(q.credits)} credits</b> · for ${robuxTag(q.robux)}`;
    el.querySelector('.aa-note').textContent = `Site account: ${q.username} · ${STATUS[q.status] || q.status}${q.decided_at ? ` ${when(q.decided_at)}` : ''}`;
    if (q.status === 'pending') {
      const btn = (label, cls, action) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: `btn ${cls}`, textContent: label });
        b.onclick = async () => {
          if (action === 'decline' && !confirm(`Decline ${ws}'s request? Their Robux go back to them.`)) return;
          b.disabled = true;
          const r = await api(`/api/admin/devex/${q.id}`, { method: 'POST', body: JSON.stringify({ action }) }).catch(() => null);
          if (r?.requests) renderDevexAdmin(r.requests); else b.disabled = false;
        };
        el.querySelector('.aa-buttons').append(b);
      };
      btn('Mark Paid', 'green', 'paid');
      btn('Decline', 'gray', 'decline');
    }
    return el;
  }));
}
