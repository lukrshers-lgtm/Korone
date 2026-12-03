// User Ads (website only, like roblox.com 2018): upload an ad at one of three exact sizes, link it to one
// of your games or groups, and bid Robux to run it for 24 hours. Running ads fill the ad slots on the
// website's pages (higher bids show more often); each shows ADVERTISEMENT under it.
import { openReport } from './report.js';
import { api, getSession, setSession } from './session.js';
import { syncRobux } from './robux.js';
import { isPcWeb } from './pc-landing.js';

const $ = id => document.getElementById(id);
export const AD_SIZES = { banner: [728, 90], skyscraper: [160, 600], rectangle: [300, 250] };
const LABELS = { banner: 'Banner', skyscraper: 'Skyscraper', rectangle: 'Rectangle' };
// Pages that get the banner over them
const BANNER_PAGES = new Set(['home', 'games', 'gameslist', 'game', 'catalog', 'groups', 'friends', 'feed', 'create', 'profile']);

const setBalance = n => { if (typeof n === 'number') { setSession({ ...getSession(), robux: n }); syncRobux(); } };
const fmt = n => Number(n).toLocaleString();
const ctr = (c, i) => (i ? `${(c / i * 100).toFixed(2)}%` : '0.00%');

// ---------- Ad slots ----------
let slotSeq = 0;
async function fill(slot) {
  const mine = slot.dataset.seq = String(++slotSeq);
  const r = await api(`/api/ads/serve?size=${slot.dataset.ad}`).catch(() => null);
  if (slot.dataset.seq !== mine) return;
  const ad = r?.ad;
  slot.hidden = !ad;
  if (!ad) { slot.replaceChildren(); return; }
  const [w, h] = AD_SIZES[slot.dataset.ad];
  const a = document.createElement('a');
  a.className = 'ad-img';
  a.title = ad.name;
  a.innerHTML = `<img width="${w}" height="${h}" alt="">`;
  a.querySelector('img').src = ad.url;
  a.onclick = e => {
    e.preventDefault();
    api(`/api/ads/${ad.id}/click`, { method: 'POST', body: '{}' }).catch(() => {});
    location.hash = ad.link;
  };
  const foot = document.createElement('div');
  foot.className = 'ad-foot';
  foot.innerHTML = '<span>Advertisement</span><a class="ad-report">Report</a>';
  foot.querySelector('a').onclick = () => openReport({ kind: 'ad', target: ad.id, name: ad.name, img: ad.url });
  slot.replaceChildren(a, foot);
}
// Slots drawn after the route (the Games page's right column)
export const fillSlots = root => root.querySelectorAll('.ad-slot').forEach(slot => { if (isPcWeb()) fill(slot); });
// Called on every route: website pages show ads, everywhere else the slots stay empty
export function refreshAds(page) {
  document.querySelectorAll('.ad-slot').forEach(slot => {
    const wanted = isPcWeb() && (slot.dataset.ad === 'banner' ? BANNER_PAGES.has(page) : !!slot.closest('.page:not([hidden])'));
    if (wanted) fill(slot);
    else { slot.hidden = true; slot.replaceChildren(); slot.dataset.seq = ''; }
  });
}

// ---------- Create a User Ad ----------
let pickedLink = null;
export const adLinkTo = link => { pickedLink = link; };

let blob = null, size = null;
const errBox = () => $('ads-err');
const resetForm = () => {
  blob = size = null;
  $('ads-file-info').textContent = '';
  $('ads-preview').hidden = true;
  $('ads-name').value = '';
  errBox().textContent = '';
};

// Templates: a blank of each size to draw on
$('ads-templates').onclick = async e => {
  const kind = e.target.closest('[data-template]')?.dataset.template;
  if (!kind) return;
  const b = await fetch(`img/ads/template-${kind}.png`).then(r => r.blob());
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: `${LABELS[kind]}Template.png` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

// The image must be exactly one of the three sizes; it's sent as a PNG
$('ads-file').onchange = async () => {
  const file = $('ads-file').files[0];
  blob = size = null;
  $('ads-preview').hidden = true;
  $('ads-file-info').textContent = file ? file.name : '';
  errBox().textContent = '';
  if (!file) return;
  try {
    const bmp = await createImageBitmap(file);
    size = Object.keys(AD_SIZES).find(k => AD_SIZES[k][0] === bmp.width && AD_SIZES[k][1] === bmp.height) || null;
    if (!size) {
      errBox().textContent = `That image is ${bmp.width} x ${bmp.height}. Ads must be exactly 728 x 90, 160 x 600 or 300 x 250 pixels.`;
      $('ads-file').value = '';
      return;
    }
    const c = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    c.getContext('2d').drawImage(bmp, 0, 0);
    blob = await new Promise(r => c.toBlob(r, 'image/png'));
    $('ads-preview').src = c.toDataURL();
    $('ads-preview').className = `ads-preview ${size}`;
    $('ads-preview').hidden = false;
    $('ads-file-info').textContent = `${file.name} · ${LABELS[size]} ${bmp.width} x ${bmp.height}`;
    if (!$('ads-name').value) $('ads-name').value = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
  } catch {
    errBox().textContent = "That image couldn't be opened.";
  }
};

$('ads-form').onsubmit = async e => {
  e.preventDefault();
  if (!blob) { errBox().textContent = 'Choose an ad image to upload.'; return; }
  if (!$('ads-link').value) { errBox().textContent = 'Publish a game or join a group first, then advertise it.'; return; }
  const btn = e.target.querySelector('.ads-upload');
  btn.disabled = true;
  const q = new URLSearchParams({ name: $('ads-name').value, size, link: $('ads-link').value });
  const r = await api(`/api/ads?${q}`, { method: 'POST', body: blob, headers: { 'content-type': 'image/png' } }).catch(() => ({ error: 'Something went wrong. Please try again.' }));
  btn.disabled = false;
  if (r.error) { errBox().textContent = r.error; return; }
  resetForm();
  $('ads-file').value = '';
  showAds();
};

// ---------- Your ads: stats, Running / Not running, the gear menu (Run Ad, Delete) ----------
let targets = [];
function adRow(ad) {
  const row = document.createElement('div');
  row.className = 'ad-row';
  const ends = ad.running ? Math.max(1, Math.ceil((ad.run_until - Date.now()) / 3600000)) : 0;
  row.innerHTML = `<img class="ad-thumb" alt="">
    <div class="ad-info">
      <b class="ad-name"></b>
      <div class="ad-stats">
        <span>Impressions: <b>${fmt(ad.run_impressions)}</b></span><span>Clicks: <b>${fmt(ad.run_clicks)}</b></span><span>CTR: <b>${ctr(ad.run_clicks, ad.run_impressions)}</b></span><span>Bid: <b>${fmt(ad.bid)}</b></span>
        <span>Total Impr: <b>${fmt(ad.impressions)}</b></span><span>Total Clicks: <b>${fmt(ad.clicks)}</b></span><span>Total CTR: <b>${ctr(ad.clicks, ad.impressions)}</b></span><span>Total Bid: <b>${fmt(ad.total_bid)}</b></span>
      </div>
      <div class="ad-status ${ad.running ? 'on' : ''}"><i></i>${ad.running ? `Running · ends in ${ends} hour${ends === 1 ? '' : 's'}` : 'Not running'}</div>
      <form class="ad-bid" hidden>
        <label>Bid <img class="rbx-ic" src="img/robux/green.png" alt="R$"><input type="number" min="1" max="1000000" step="1" value="100" inputmode="numeric"></label>
        <button class="btn green" type="submit">Run</button><button class="btn gray" type="button">Cancel</button>
        <span class="hint form-err"></span>
      </form>
    </div>
    <div class="ad-gear-wrap">
      <button class="ad-gear" type="button" aria-label="Options"><svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm9 5v-3l-2.4-.6a7 7 0 0 0-.8-1.9l1.3-2.1-2.1-2.1-2.1 1.3a7 7 0 0 0-1.9-.8L12.5 2h-3l-.6 2.4a7 7 0 0 0-1.9.8L4.9 3.9 2.8 6l1.3 2.1a7 7 0 0 0-.8 1.9L1 10.5v3l2.4.6c.2.7.4 1.3.8 1.9l-1.3 2.1L5 20.2l2.1-1.3c.6.4 1.2.6 1.9.8l.5 2.3h3l.6-2.4a7 7 0 0 0 1.9-.8l2.1 1.3 2.1-2.1-1.3-2.1c.4-.6.6-1.2.8-1.9z"/></svg>▼</button>
      <div class="ad-menu" hidden></div>
    </div>`;
  row.querySelector('.ad-thumb').src = ad.url;
  row.querySelector('.ad-name').textContent = ad.name;
  row.querySelector('.ad-name').title = targets.find(t => t.link === ad.link)?.label || '';
  const menu = row.querySelector('.ad-menu'), bid = row.querySelector('.ad-bid');
  const item = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { menu.hidden = true; fn(); }; menu.append(b); };
  if (!ad.running) item('Run Ad', () => { bid.hidden = false; bid.querySelector('input').focus(); });
  item('Delete', async () => {
    if (!confirm(`Delete "${ad.name}"?${ad.running ? ' Its bid is not refunded.' : ''}`)) return;
    await api(`/api/ads/${ad.id}`, { method: 'DELETE' }).catch(() => {});
    showAds();
  });
  row.querySelector('.ad-gear').onclick = e => {
    e.stopPropagation();
    const open = menu.hidden;
    document.querySelectorAll('.ad-menu').forEach(m => { m.hidden = true; });
    menu.hidden = !open;
  };
  bid.querySelector('.btn.gray').onclick = () => { bid.hidden = true; };
  bid.onsubmit = async e => {
    e.preventDefault();
    const n = Math.floor(+bid.querySelector('input').value);
    const msg = bid.querySelector('.form-err');
    bid.querySelector('.btn.green').disabled = true;
    const r = await api(`/api/ads/${ad.id}/run`, { method: 'POST', body: JSON.stringify({ bid: n }) }).catch(() => ({ error: 'Something went wrong.' }));
    bid.querySelector('.btn.green').disabled = false;
    setBalance(r.robux);
    if (r.error) { msg.textContent = r.error; return; }
    showAds();
  };
  return row;
}
addEventListener('click', () => document.querySelectorAll('.ad-menu').forEach(m => { m.hidden = true; }));

export async function showAds() {
  const list = $('ads-list');
  if (!list.childElementCount) list.innerHTML = '<p class="no-results">Loading…</p>';
  const r = await api('/api/ads').catch(() => ({}));
  if (!r.ads) { list.innerHTML = '<p class="no-results">Couldn\'t load your ads.</p>'; return; }
  setBalance(r.robux);
  targets = r.targets;
  const sel = $('ads-link'), keep = pickedLink || sel.value;
  pickedLink = null;
  sel.replaceChildren(...(targets.length ? targets : [{ link: '', label: 'No published games or groups yet' }]).map(t => new Option(t.label, t.link)));
  if (targets.some(t => t.link === keep)) sel.value = keep;
  if (!r.ads.length) list.innerHTML = '<p class="no-results">You haven\'t uploaded any ads yet.</p>';
  else list.replaceChildren(...r.ads.map(adRow));
}
