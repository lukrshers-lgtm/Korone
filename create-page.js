// Create: the games you made, each opened in Studio to edit (Create New Game starts one from the
// Baseplate template and goes straight into Studio), and the shirts you uploaded.
import { api, getSession, setSession } from './session.js';
import { SHIRT_UPLOAD_COST, MIN_CLOTHING_PRICE, setPrice } from './js/catalog.js';
import { TEMPLATE_W, TEMPLATE_H, shirtThumb, pantsThumb, useLocalImage } from './js/shirt.js';
import { createPreview, view3d } from './preview3d.js';
import { isAdmin } from './site-messages.js';
import { robuxTag, syncRobux } from './robux.js';
import { fillAvatars } from './js/avatar.js';
import { adLinkTo } from './ads.js';
import { isPcWeb } from './pc-landing.js';
import { initSettings, openSettings } from './js/studio-settings.js';

const $ = id => document.getElementById(id);
const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  const [n, u] = s < 3600 ? [s / 60, 'minute'] : s < 86400 ? [s / 3600, 'hour'] : [s / 86400, 'day'];
  const k = Math.floor(n);
  return `${k} ${u}${k === 1 ? '' : 's'} ago`;
};

function row(p) {
  const el = document.createElement('div');
  el.className = 'create-item';
  el.innerHTML = '<img alt=""><div class="ci-info"><b></b><span class="ci-status"></span><span class="ci-time"></span></div>' +
    '<div class="ci-buttons"><button type="button" class="btn ci-settings">Game Settings</button><a class="btn">Play</a><a class="btn blue">Edit</a></div>';
  el.querySelector('img').src = p.thumb || 'img/thumb-place.png';
  el.querySelector('b').textContent = p.title;
  el.querySelector('.ci-status').textContent = !p.published ? 'Not published' : p.access === 'private' ? 'Private'
    : p.price > 0 ? `Public · R$ ${p.price.toLocaleString()} to join` : 'Public';
  el.querySelector('.ci-status').classList.toggle('on', p.published);
  el.querySelector('.ci-time').textContent = `Updated ${ago(p.updated_at)}`;
  const [play, edit] = el.querySelectorAll('a');
  if (p.published) play.dataset.href = `#/games/p${p.id}`; else play.href = `./?play=1&place=${p.id}&test=1`;
  edit.href = `studio.html?place=${p.id}`;
  // Game Settings right here (access, price, icon, thumbnails), without opening Studio
  el.querySelector('.ci-settings').onclick = () => {
    initSettings(p.id, p, saved => el.replaceWith(row({ ...p, ...saved, title: p.title, updated_at: p.updated_at })));
    openSettings();
  };
  // Website: Advertise opens User Ads with this game picked
  if (p.published && isPcWeb()) {
    const ad = Object.assign(document.createElement('button'), { className: 'btn', type: 'button', textContent: 'Advertise' });
    ad.onclick = () => { adLinkTo(`#/games/p${p.id}`); location.hash = '#/ads'; };
    play.before(ad);
  }
  return el;
}

export async function showCreate() {
  syncKind();
  showMyShirts();
  const list = $('create-list');
  const r = await api('/api/places/mine').catch(() => ({}));
  if (!r.places) { list.innerHTML = '<p class="no-results">Couldn\'t load your games.</p>'; return; }
  if (!r.places.length) list.innerHTML = '<p class="no-results">You haven\'t made any games yet.</p>';
  else list.replaceChildren(...r.places.map(row));
}

$('create-new').onclick = async () => {
  const b = $('create-new');
  b.disabled = true;
  const r = await api('/api/places', { method: 'POST', body: '{}' }).catch(() => ({}));
  b.disabled = false;
  if (r.id) location.href = `studio.html?place=${r.id}`;
  else alert(r.error || 'Something went wrong. Please try again.');
};

// ---------- Clothing: pick a shirt or pants template, see it on a 3D character, price it, upload it ----------
// It goes into your inventory and the Catalog. Prices start at R$ 5 (admins can set any price).
let kind = 'shirt', shirtBlob = null, localKey = null, preview = null;
const shirtErr = msg => { $('shirt-err').textContent = msg || ''; };
const minPrice = () => (isAdmin() ? 0 : MIN_CLOTHING_PRICE);
function syncKind() {
  $('cl-kinds').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.kind === kind));
  $('shirt-name').placeholder = kind === 'pants' ? 'Pants name' : 'Shirt name';
  $('shirt-template').textContent = kind === 'pants' ? 'Get Pants Template' : 'Get Shirt Template';
  $('shirt-price').min = minPrice();
  $('shirt-submit').innerHTML = `Upload${SHIRT_UPLOAD_COST ? ` · ${robuxTag(SHIRT_UPLOAD_COST)}` : ''}`;
  if (localKey) showPreview();
}
$('cl-kinds').onclick = e => {
  const b = e.target.closest('[data-kind]');
  if (!b) return;
  kind = b.dataset.kind;
  syncKind();
};
syncKind();

// Template download (a blob link, so nothing navigates away)
$('shirt-template').onclick = async () => {
  const pants = kind === 'pants';
  const blob = await fetch(pants ? 'img/pants-template.png' : 'img/shirt-template.png').then(r => r.blob());
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: pants ? 'PantsTemplate.png' : 'ShirtTemplate.png' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

// The picked image on a 3D character before it's uploaded
function showPreview() {
  const box = $('cl-preview');
  box.hidden = false;
  const assets = () => [`${kind}:${localKey}`];
  if (!preview) preview = createPreview(box, assets);
  else preview.refresh();
  preview.focus(kind === 'pants' ? 'legs' : 'body');
}

// Any image is fitted to the 585x559 template size and saved as PNG (keeps transparency)
$('shirt-file').onchange = async () => {
  const file = $('shirt-file').files[0];
  $('shirt-file').value = '';
  if (!file) return;
  shirtErr('');
  try {
    const bmp = await createImageBitmap(file);
    const c = document.createElement('canvas');
    c.width = TEMPLATE_W; c.height = TEMPLATE_H;
    c.getContext('2d').drawImage(bmp, 0, 0, TEMPLATE_W, TEMPLATE_H);
    shirtBlob = await new Promise(r => c.toBlob(r, 'image/png'));
    $('shirt-preview').src = c.toDataURL('image/png');
    $('shirt-up').classList.add('picked');
    if (!$('shirt-name').value) $('shirt-name').value = file.name.replace(/\.[^.]+$/, '').slice(0, 50);
    // A number no uploaded item has, so the 3D view can wear it like any other
    localKey = String(9e15 + Date.now());
    useLocalImage(localKey, c);
    showPreview();
  } catch {
    shirtErr("That image couldn't be opened.");
  }
};

$('shirt-up').onsubmit = async e => {
  e.preventDefault();
  const name = $('shirt-name').value.trim();
  const price = Math.floor(Number($('shirt-price').value));
  if (!shirtBlob) return shirtErr('Choose an image first.');
  if (!name) return shirtErr(`Give your ${kind} a name.`);
  if (!(price >= minPrice())) return shirtErr(`The price can't be less than R$ ${minPrice()}.`);
  $('shirt-name').blur();
  const btn = $('shirt-submit');
  btn.disabled = true;
  shirtErr('');
  const r = await api(`/api/shirts?name=${encodeURIComponent(name)}&kind=${kind}&price=${price}`, { method: 'POST', body: shirtBlob, headers: { 'content-type': 'image/png' } })
    .catch(() => ({ error: 'Something went wrong. Please try again.' }));
  btn.disabled = false;
  if (typeof r.robux === 'number') { setSession({ ...getSession(), robux: r.robux }); syncRobux(); }
  if (r.error) return shirtErr(r.error);
  setSession({ ...getSession(), inventory: r.inventory });
  shirtBlob = null; localKey = null;
  preview?.destroy(); preview = null;
  $('cl-preview').hidden = true;
  $('shirt-name').value = '';
  $('shirt-preview').removeAttribute('src');
  $('shirt-up').classList.remove('picked');
  showMyShirts();
};

// Your shirts and pants: wear them, see them in 3D, change their price
export async function showMyShirts() {
  const box = $('my-shirts');
  const r = await api('/api/shirts?mine=1').catch(() => ({}));
  const mine = (r.shirts || []).sort((a, b) => b.created_at - a.created_at);
  box.replaceChildren(...mine.map(s => {
    const id = `${s.kind}:${s.id}`;
    setPrice(id, s.price);
    const el = document.createElement('div');
    el.className = 'catalog-card cl-card';
    el.innerHTML = '<div class="cc-thumb shimmer"><img alt=""><button type="button" class="cl-3d">3D</button><i class="cl-kind"></i></div><div class="cc-name"></div>' +
      '<form class="cl-reprice"><label><img src="img/robux/green.png" alt="R$"><input type="number" inputmode="numeric" step="1" max="1000000" aria-label="Price"></label><button type="submit">Save</button></form>' +
      '<button class="btn blue cl-wear">Wear</button>';
    el.querySelector('.cc-name').textContent = s.name;
    el.querySelector('.cl-kind').textContent = s.kind === 'pants' ? 'Pants' : 'Shirt';
    const pic = el.querySelector('img');
    pic.onload = () => pic.parentNode.classList.remove('shimmer');
    (s.kind === 'pants' ? pantsThumb : shirtThumb)(s.id).then(src => { pic.src = src; });
    el.querySelector('.cl-3d').onclick = () => view3d(s.name, [id], s.kind === 'pants' ? 'legs' : 'body');
    // Price: R$ 5 or more (admins: anything)
    const form = el.querySelector('.cl-reprice'), input = form.querySelector('input'), save = form.querySelector('button');
    input.value = s.price;
    input.min = minPrice();
    input.oninput = () => { save.textContent = 'Save'; form.classList.toggle('dirty', +input.value !== s.price); };
    form.onsubmit = async e => {
      e.preventDefault();
      const price = Math.floor(Number(input.value));
      if (!(price >= minPrice())) { save.textContent = `Min ${minPrice()}`; return; }
      save.disabled = true;
      const res = await api(`/api/shirts/${s.id}/price`, { method: 'POST', body: JSON.stringify({ price }) }).catch(() => ({ error: 'Error' }));
      save.disabled = false;
      if (res.error) { save.textContent = 'Error'; save.title = res.error; return; }
      s.price = res.price; setPrice(id, res.price);
      input.value = res.price;
      form.classList.remove('dirty');
      save.textContent = 'Saved';
    };
    const btn = el.querySelector('.cl-wear');
    const sync = () => { btn.textContent = (getSession()?.assets || []).includes(id) ? 'Take Off' : 'Wear'; };
    sync();
    // Wear it straight away (replacing any other of the same kind), or take it off
    btn.onclick = () => {
      const worn = getSession()?.assets || [];
      const list = worn.includes(id) ? worn.filter(a => a !== id) : [...worn.filter(a => !a.startsWith(`${s.kind}:`)), id];
      setSession({ ...getSession(), assets: list });
      api('/api/avatar', { method: 'POST', body: JSON.stringify({ assets: list }) }).catch(() => {});
      box.querySelectorAll('.catalog-card').forEach(c => c.syncWear?.());
      fillAvatars(document.getElementById('site'));
    };
    el.syncWear = sync;
    return el;
  }));
}
