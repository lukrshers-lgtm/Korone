// Admin: make bundles out of catalog items, and set the price of any face or built-in bundle.
import { api, getSession } from './session.js';
import { FACES, priceOf, setPrice, loadPrices } from './js/catalog.js';
import { loadCatalog, catalogData, assetThumb, bundleThumb } from './js/appearance.js';
import { shirtThumb, pantsThumb } from './js/shirt.js';

const $ = id => document.getElementById(id);
const MAX_ITEMS = 20, MAX_SHOWN = 60;

// ---------- Bundle maker ----------
let pool = [], chosen = [], thumb = null, shirts = [];

// Everything a bundle can hold: body parts and hats, admin accessories, shirts and pants
function buildPool() {
  const { assets } = catalogData();
  pool = [
    ...Object.entries(assets).filter(([id, a]) => id !== 'acc:draft' && !a.free).map(([id, a]) => ({ id, name: a.name, type: a.type, img: assetThumb(id) })),
    ...shirts.map(s => ({ id: `${s.kind}:${s.id}`, name: s.name, type: s.kind === 'pants' ? 'Pants' : 'Shirt', img: (s.kind === 'pants' ? pantsThumb : shirtThumb)(s.id) })),
  ];
}

function pickCard(item) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'bdl-pick' + (chosen.includes(item.id) ? ' on' : '');
  b.title = `${item.name} (${item.type})`;
  b.innerHTML = '<img loading="lazy" alt=""><span></span>';
  Promise.resolve(item.img).then(src => { b.querySelector('img').src = src; });
  b.querySelector('span').textContent = item.name;
  b.onclick = () => {
    if (chosen.includes(item.id)) chosen = chosen.filter(x => x !== item.id);
    else if (chosen.length < MAX_ITEMS) chosen.push(item.id);
    renderPicks();
  };
  return b;
}

function renderPicks() {
  const q = $('bdl-search').value.trim().toLowerCase();
  const shown = q ? pool.filter(i => i.name.toLowerCase().includes(q) || i.type.toLowerCase().includes(q)) : [];
  $('bdl-picks').replaceChildren(...shown.slice(0, MAX_SHOWN).map(pickCard));
  $('bdl-chosen').replaceChildren(...chosen.map(id => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = pool.find(i => i.id === id)?.name || id;
    b.onclick = () => { chosen = chosen.filter(x => x !== id); renderPicks(); };
    return b;
  }));
}

function resetForm() {
  chosen = []; thumb = null;
  for (const id of ['bdl-name', 'bdl-desc', 'bdl-search']) $(id).value = '';
  $('bdl-price').value = 0;
  $('bdl-face').value = '';
  $('bdl-thumb-img').hidden = true;
  $('bdl-thumb-txt').hidden = false;
  renderPicks();
}

function renderBundles() {
  const list = catalogData().bundles.filter(b => b.custom);
  $('bdl-list').replaceChildren(...list.map(b => {
    const row = document.createElement('div');
    row.className = 'acc-item';
    row.innerHTML = '<img alt=""><div class="acc-item-info"><b></b><span></span></div>' +
      '<form class="cl-reprice"><label><img src="img/robux/green.png" alt="R$"><input type="number" min="0" max="1000000" step="1" aria-label="Price"></label><button type="submit">Save</button></form>' +
      '<button type="button" class="btn gray acc-del">Delete</button>';
    row.querySelector('img').src = bundleThumb(b);
    row.querySelector('b').textContent = b.name;
    row.querySelector('span').textContent = `${b.items.length + (b.face ? 1 : 0)} items`;
    const form = row.querySelector('form'), input = form.querySelector('input'), save = form.querySelector('button');
    input.value = b.price || 0;
    input.oninput = () => { save.textContent = 'Save'; };
    form.onsubmit = async e => {
      e.preventDefault();
      const r = await api(`/api/admin/bundles/${b.id.slice(1)}`, { method: 'POST', body: JSON.stringify({ price: Math.floor(Number(input.value)) }) }).catch(() => ({ error: 'Error' }));
      if (r.error) { save.textContent = 'Error'; save.title = r.error; return; }
      b.price = r.bundle.price; setPrice(`bundle:${b.id}`, b.price);
      save.textContent = 'Saved';
    };
    row.querySelector('.acc-del').onclick = async () => {
      if (!confirm(`Delete ${b.name}? It leaves the Catalog; people who have it keep its items.`)) return;
      const r = await api(`/api/admin/bundles/${b.id.slice(1)}`, { method: 'DELETE' }).catch(() => ({}));
      if (!r.ok) return;
      const all = catalogData().bundles;
      all.splice(all.indexOf(b), 1);
      renderBundles();
    };
    return row;
  }));
}

$('bdl-search').oninput = renderPicks;
$('bdl-face').replaceChildren(new Option('No face', ''), ...FACES.filter(f => !f.owned).map(f => new Option(f.name, f.id)));
$('bdl-thumb').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  $('bdl-err').textContent = 'Uploading…'; $('bdl-err').className = 'hint';
  try {
    const res = await fetch('/api/files', { method: 'POST', body: file, headers: { 'content-type': file.type, 'x-app-token': getSession()?.token || '' } });
    const r = await res.json().catch(() => ({}));
    if (!r.url) throw new Error(r.error || 'Upload failed.');
    thumb = r.url;
    $('bdl-thumb-img').src = r.url;
    $('bdl-thumb-img').hidden = false;
    $('bdl-thumb-txt').hidden = true;
    $('bdl-err').textContent = '';
  } catch (err) { $('bdl-err').textContent = err.message; }
};
$('bdl-form').onsubmit = async e => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type=submit]'), msg = $('bdl-err');
  btn.disabled = true;
  const r = await api('/api/admin/bundles', { method: 'POST', body: JSON.stringify({
    name: $('bdl-name').value, description: $('bdl-desc').value, price: Math.floor(Number($('bdl-price').value)),
    items: chosen, face: $('bdl-face').value || null, thumb,
  }) }).catch(() => ({ error: 'Something went wrong. Please try again.' }));
  btn.disabled = false;
  msg.className = r.error ? 'hint' : 'hint ok';
  if (r.error) { msg.textContent = r.error; return; }
  msg.textContent = `${r.bundle.name} is in the Catalog.`;
  catalogData().bundles.unshift({ ...r.bundle, custom: true });
  setPrice(`bundle:${r.bundle.id}`, r.bundle.price);
  resetForm();
  renderBundles();
};

// ---------- Prices: faces and built-in bundles ----------
function priceItems() {
  if ($('price-kind').value === 'faces') return FACES.filter(f => !f.owned).map(f => ({ id: f.id, name: f.name, img: f.img }));
  return catalogData().bundles.filter(b => !b.custom).map(b => ({ id: `bundle:${b.id}`, name: b.name, img: bundleThumb(b) }));
}
function renderPrices() {
  const q = $('price-search').value.trim().toLowerCase();
  const items = priceItems().filter(i => !q || i.name.toLowerCase().includes(q));
  $('price-list').replaceChildren(...items.slice(0, MAX_SHOWN).map(item => {
    const row = document.createElement('div');
    row.className = 'acc-item';
    row.innerHTML = '<img loading="lazy" alt=""><div class="acc-item-info"><b></b><span></span></div>' +
      '<form class="cl-reprice"><label><img src="img/robux/green.png" alt="R$"><input type="number" min="0" max="1000000" step="1" aria-label="Price"></label><button type="submit">Save</button></form>';
    row.querySelector('img').src = item.img;
    row.querySelector('b').textContent = item.name;
    const form = row.querySelector('form'), input = form.querySelector('input'), save = form.querySelector('button');
    const note = () => { row.querySelector('span').textContent = priceOf(item.id) ? `R$ ${priceOf(item.id).toLocaleString()}` : 'Free'; };
    note();
    input.value = priceOf(item.id);
    input.oninput = () => { save.textContent = 'Save'; };
    form.onsubmit = async e => {
      e.preventDefault();
      const r = await api('/api/admin/price', { method: 'POST', body: JSON.stringify({ id: item.id, price: Math.floor(Number(input.value)) }) }).catch(() => ({ error: 'Error' }));
      if (r.error) { save.textContent = 'Error'; save.title = r.error; return; }
      setPrice(item.id, r.price);
      note();
      save.textContent = 'Saved';
    };
    return row;
  }));
  if (items.length > MAX_SHOWN) $('price-list').insertAdjacentHTML('beforeend', `<p class="admin-empty">${items.length - MAX_SHOWN} more: search to find them.</p>`);
}
$('price-kind').onchange = renderPrices;
$('price-search').oninput = renderPrices;

export async function showShopAdmin() {
  const [, r] = await Promise.all([loadCatalog(), api('/api/shirts').catch(() => ({})), loadPrices(true)]);
  shirts = r.shirts || [];
  buildPool();
  renderPicks();
  renderBundles();
  renderPrices();
}
