// Admin: generate promo codes — Robux and/or an item, how many uses, when it expires
import { api } from './session.js';
import { FACES } from './js/catalog.js';
import { loadCatalog, catalogData, assetThumb } from './js/appearance.js';

const $ = id => document.getElementById(id);
const MAX_SHOWN = 40;
let pool = [], chosen = null;

function buildPool() {
  const { assets } = catalogData();
  pool = [
    ...Object.entries(assets).filter(([id]) => id !== 'acc:draft').map(([id, a]) => ({ id, name: a.name, type: a.type, img: assetThumb(id) })),
    ...FACES.filter(f => !f.owned).map(f => ({ id: f.id, name: f.name, type: 'Face', img: f.img })),
  ];
}

function renderPicks() {
  const q = $('pa-search').value.trim().toLowerCase();
  const shown = q ? pool.filter(i => i.name.toLowerCase().includes(q) || String(i.type).toLowerCase().includes(q)) : [];
  $('pa-picks').replaceChildren(...shown.slice(0, MAX_SHOWN).map(item => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bdl-pick' + (chosen?.id === item.id ? ' on' : '');
    b.title = `${item.name} (${item.type})`;
    b.innerHTML = '<img loading="lazy" alt=""><span></span>';
    Promise.resolve(item.img).then(src => { b.querySelector('img').src = src; });
    b.querySelector('span').textContent = item.name;
    b.onclick = () => { chosen = chosen?.id === item.id ? null : item; renderPicks(); };
    return b;
  }));
  $('pa-chosen').replaceChildren(...(chosen ? [chosen] : []).map(item => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.name;
    b.onclick = () => { chosen = null; renderPicks(); };
    return b;
  }));
}
$('pa-search').oninput = renderPicks;

const when = t => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
function renderList(list) {
  const box = $('pa-list');
  if (!list.length) { box.innerHTML = '<p class="admin-empty">No promo codes yet.</p>'; return; }
  box.replaceChildren(...list.map(p => {
    const expired = p.expires_at && p.expires_at <= Date.now();
    const full = p.max_uses && p.uses >= p.max_uses;
    const row = document.createElement('div');
    row.className = 'pa-row' + (expired || full ? ' dead' : '');
    row.innerHTML = '<code title="Copy"></code><span class="pa-info"></span><span class="pa-uses"></span>';
    row.querySelector('code').textContent = p.code;
    row.querySelector('code').onclick = e => { navigator.clipboard?.writeText(p.code); e.target.textContent = 'Copied!'; setTimeout(() => { e.target.textContent = p.code; }, 900); };
    const gives = [p.robux ? `R$ ${p.robux.toLocaleString()}` : '', p.asset_name || ''].filter(Boolean).join(' + ');
    row.querySelector('.pa-info').textContent = `${gives} · ${expired ? 'expired' : p.expires_at ? `expires ${when(p.expires_at)}` : 'never expires'}`;
    row.querySelector('.pa-uses').textContent = `${p.uses}/${p.max_uses || '∞'} uses`;
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'btn gray'; del.textContent = 'Delete';
    del.onclick = async () => {
      del.disabled = true;
      const r = await api(`/api/admin/promos/${encodeURIComponent(p.code)}`, { method: 'DELETE' }).catch(() => null);
      if (r?.promos) renderList(r.promos); else del.disabled = false;
    };
    row.append(del);
    return row;
  }));
}

$('promo-admin').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type=submit]'), msg = $('pa-msg');
  const exp = $('pa-expires').value;
  btn.disabled = true;
  const r = await api('/api/admin/promos', { method: 'POST', body: JSON.stringify({
    code: $('pa-code').value, robux: Number($('pa-robux').value), maxUses: Number($('pa-uses').value),
    expiresAt: exp ? new Date(exp).getTime() : null, asset: chosen?.id || null, assetName: chosen?.name || null,
  }) }).catch(() => ({ error: 'Something went wrong. Please try again.' }));
  btn.disabled = false;
  msg.classList.toggle('ok', !r.error);
  if (r.error) { msg.textContent = r.error; return; }
  msg.textContent = `Made code ${r.code}.`;
  $('pa-code').value = ''; $('pa-search').value = ''; chosen = null;
  renderPicks();
  renderList(r.promos);
});

export async function showPromoAdmin() {
  const [, r] = await Promise.all([loadCatalog(), api('/api/admin/promos').catch(() => null)]);
  buildPool();
  renderPicks();
  if (r?.promos) renderList(r.promos);
}
