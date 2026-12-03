// Catalog: bundles, accessories (made by admins), shirts and pants (uploaded by players) and faces with their
// Robux price (or Free) and a Buy / Get button; what you get goes into your inventory (a bundle gets all of
// its items), and you put it on in the Avatar Editor. Clothing and accessories can be seen on a 3D character.
import { getSession, api } from './session.js';
import { FACES, priceOf, setPrice, loadPrices } from './js/catalog.js';
import { purchase, robuxTag } from './robux.js';
import { loadCatalog, bundleThumb, assetThumb } from './js/appearance.js';
import { shirtThumb, pantsThumb } from './js/shirt.js';
import { view3d } from './preview3d.js';
import { openReport } from './report.js';

const $ = id => document.getElementById(id);
const WEEK = 7 * 24 * 3600 * 1000;

// What the catalog shows, by section
let items = { bundles: [], animations: [], accessories: [], heads: [], tshirts: [], shirts: [], pants: [], faces: [] };
// Roblox's own shirts and pants (from the catalog file) and the ones players uploaded
let robloxClothes = { shirts: [], pants: [] }, uploadedClothes = { shirts: [], pants: [] };

// The item's "..." button (upper right): Report Item
function moreMenu(el, { id, name }, pic) {
  const box = document.createElement('span');
  box.className = 'cat-more';
  box.innerHTML = '<button type="button" class="cat-more-btn" aria-label="More"><i></i><i></i><i></i></button><span class="cat-more-menu" hidden><button type="button">Report Item</button></span>';
  const menu = box.querySelector('.cat-more-menu');
  box.querySelector('.cat-more-btn').onclick = e => {
    e.stopPropagation();
    const open = menu.hidden;
    document.querySelectorAll('.cat-more-menu').forEach(m => { m.hidden = true; });
    menu.hidden = !open;
  };
  menu.querySelector('button').onclick = e => { e.stopPropagation(); openReport({ kind: 'item', target: id, name, img: pic.src }); };
  el.append(box);
}
addEventListener('click', e => { if (!e.target.closest('.cat-more')) document.querySelectorAll('.cat-more-menu').forEach(m => { m.hidden = true; }); });

// One catalog card; the thumbnail shimmers until it loads (ShimmerAnimation), and Get shows the
// purchasing dots while it goes through (PurchasingAnimation). Wearables have a 3D button.
function card({ id, name, img, title, view }) {
  const owned = (getSession()?.inventory || []).includes(id);
  const el = document.createElement('div');
  el.className = 'catalog-card';
  el.innerHTML = '<div class="cc-thumb shimmer"><img loading="lazy" alt=""></div><div class="cc-name"></div><div class="cc-price">Free</div><button class="btn"></button>';
  const pic = el.querySelector('img');
  pic.onload = () => pic.parentNode.classList.remove('shimmer');
  Promise.resolve(img).then(src => { pic.src = src; });
  el.querySelector('.cc-name').textContent = name;
  const price = priceOf(id);
  el.querySelector('.cc-price').innerHTML = price ? robuxTag(price) : 'Free';
  if (title) el.title = title;
  if (view) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cl-3d';
    b.textContent = '3D';
    b.onclick = () => view3d(name, [id], view);
    el.firstChild.append(b);
  }
  moreMenu(el, { id, name }, pic);
  const btn = el.querySelector('.btn');
  btn.textContent = owned ? 'Owned' : price ? 'Buy' : 'Get';
  btn.className = owned ? 'btn owned' : 'btn green';
  btn.disabled = owned;
  btn.onclick = async () => {
    btn.disabled = true;
    btn.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
    await purchase({ id, name, price });
    showCatalog(viewing);
  };
  return el;
}

// ---------- App catalog: a list of rows (thumbnail | name, price), search, and the menu button's
// Category / Filter / Sorting screen with Cancel and Apply ----------
const DAY = 24 * 3600 * 1000;
const ACC_TYPES = [['Hat', 'Hats'], ['Hair', 'Hair'], ['Face Accessory', 'Face'], ['Neck Accessory', 'Neck'], ['Shoulder Accessory', 'Shoulder'],
  ['Front Accessory', 'Front'], ['Back Accessory', 'Back'], ['Waist Accessory', 'Waist']];
// [key, label, children?]; a parent's own key shows all of its children
const CATS = [
  ['featured', 'Featured (All)', [['f:bundles', 'Bundles'], ['f:animations', 'Animations'], ['f:accessories', 'Accessories'], ['f:heads', 'Heads']]],
  ['clothing', 'Clothing', [['tshirts', 'T-Shirts'], ['shirts', 'Shirts'], ['pants', 'Pants']]],
  ['bodyparts', 'Body Parts', [['heads', 'Heads'], ['faces', 'Faces']]],
  ['gear', 'Gear'],
  ['accessories', 'Accessories', ACC_TYPES.map(([t, l]) => [`acc:${t}`, l])],
  ['bundles', 'Bundles'],
  ['animations', 'Avatar Animations'],
];
const HEADS = { all: 'All Categories', featured: 'Featured Items on Korone' };
const SORTS = [['relevance', 'Relevance'], ['favorited', 'Most Favorited'], ['bestselling', 'Bestselling'], ['recent', 'Recently Updated']];
const TIMES = [['all', 'All Time', 0], ['week', 'Past Week', 7 * DAY], ['day', 'Past Day', DAY]];
const PRICES = [['any', 'Any Price'], ['free', 'Free'], ['robux', 'Robux']];
let opts = { cat: 'featured', price: 'any', sort: 'relevance', time: 'all' }, query = '';
const sales = {}; // time window -> { asset id: how many people got it }

const accs = () => items.accessories.filter(i => i.type !== 'Gear');
function itemsOf(k) {
  if (k === 'all') return [...items.bundles, ...items.animations, ...items.accessories, ...items.heads, ...items.tshirts, ...items.shirts, ...items.pants, ...items.faces];
  if (k === 'featured') return [...items.bundles, ...items.animations, ...accs(), ...items.heads];
  if (k.startsWith('f:')) return itemsOf(k.slice(2));
  if (k === 'clothing') return [...items.tshirts, ...items.shirts, ...items.pants];
  if (k === 'bodyparts') return [...items.heads, ...items.faces];
  if (k === 'gear') return items.accessories.filter(i => i.type === 'Gear');
  if (k === 'accessories') return accs();
  if (k.startsWith('acc:')) return items.accessories.filter(i => i.type === k.slice(4));
  return items[k] || [];
}
const labelOf = k => HEADS[k] || CATS.flatMap(([ck, l, ch = []]) => [[ck, l], ...ch]).find(c => c[0] === k)?.[1] || '';

function listRow({ id, name, img, isNew, view }) {
  const owned = (getSession()?.inventory || []).includes(id);
  const price = priceOf(id);
  const el = document.createElement('div');
  el.className = 'cat-row';
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.innerHTML = '<span class="cat-thumb shimmer"><img loading="lazy" alt=""></span><span class="cat-info"><b></b><span class="cat-price"></span></span>';
  const pic = el.querySelector('img');
  pic.onload = () => pic.parentNode.classList.remove('shimmer');
  Promise.resolve(img).then(src => { pic.src = src; });
  el.querySelector('b').textContent = name;
  el.querySelector('.cat-price').innerHTML = price ? robuxTag(price) : 'Free';
  moreMenu(el, { id, name }, pic);
  if (owned || isNew) el.insertAdjacentHTML('beforeend', `<i class="cat-tag ${owned ? 'owned' : ''}">${owned ? 'Owned' : 'New'}</i>`);
  if (view) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cl-3d';
    b.textContent = '3D';
    b.onclick = e => { e.stopPropagation(); view3d(name, [id], view); };
    el.querySelector('.cat-thumb').append(b);
  }
  el.onclick = () => openItem(id);
  return el;
}
function renderList() {
  const list = $('cat-list');
  if (!list) return;
  const q = query.toLowerCase();
  let shown = itemsOf(opts.cat).filter(i => !q || i.name.toLowerCase().includes(q));
  if (opts.price !== 'any') shown = shown.filter(i => !priceOf(i.id) === (opts.price === 'free'));
  if (q && opts.sort === 'relevance') shown.sort((a, b) => a.name.toLowerCase().startsWith(q) ? (b.name.toLowerCase().startsWith(q) ? 0 : -1) : b.name.toLowerCase().startsWith(q) ? 1 : 0);
  if (opts.sort === 'favorited' || opts.sort === 'bestselling') {
    const n = sales[opts.sort === 'favorited' ? 'all' : opts.time] || {};
    shown.sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0));
  } else if (opts.sort === 'recent') shown.sort((a, b) => (b.created || 0) - (a.created || 0));
  $('cat-head').textContent = q ? `Results for "${query}"` : labelOf(opts.cat);
  list.replaceChildren(...shown.map(listRow));
  if (!shown.length) list.innerHTML = '<p class="cat-empty">No items found.</p>';
}
async function loadSales(time) {
  if (sales[time]) return;
  const since = TIMES.find(t => t[0] === time)[2];
  const r = await api(`/api/catalog/sales${since ? `?since=${Date.now() - since}` : ''}`).catch(() => null);
  sales[time] = r?.sales || {};
}

// The Category / Filter / Sorting screen: changes wait for Apply, Cancel puts them back
{
  const panel = $('cat-filter'), body = $('cf-body');
  let draft, tab = 'category';
  const open = new Set(['featured']);
  const radio = (on, label, pick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `cf-radio${on ? ' on' : ''}`;
    b.innerHTML = '<i></i><span></span>';
    b.lastChild.textContent = label;
    b.onclick = pick;
    return b;
  };
  const section = title => { const h = document.createElement('div'); h.className = 'cf-section'; h.textContent = title; return h; };
  function catRow(k, label, children, sub) {
    const row = document.createElement('div');
    row.className = `cf-cat${sub ? ' sub' : ''}${draft.cat === k ? ' on' : ''}`;
    row.innerHTML = '<button type="button" class="cf-pick"><i></i><span></span></button>';
    row.querySelector('span').textContent = label;
    row.firstChild.onclick = () => { draft.cat = k; draw(); };
    const wrap = document.createDocumentFragment();
    wrap.append(row);
    if (children) {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = `cf-expand${open.has(k) ? ' open' : ''}`;
      x.setAttribute('aria-label', 'Expand');
      x.onclick = () => { open.has(k) ? open.delete(k) : open.add(k); draw(); };
      row.append(x);
      if (open.has(k)) for (const [ck, cl] of children) wrap.append(catRow(ck, cl, null, true));
    }
    return wrap;
  }
  function draw() {
    panel.querySelectorAll('.cf-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const parts = [];
    if (tab === 'category') {
      const all = catRow('all', 'All Categories');
      all.firstChild.classList.add('top');
      parts.push(all);
      for (const [k, l, ch] of CATS) {
        const kids = k === 'accessories' ? ch.filter(([ck]) => itemsOf(ck).length) : ch;
        parts.push(catRow(k, l, kids?.length ? kids : null));
      }
    } else if (tab === 'filter') {
      parts.push(section('Price'), ...PRICES.map(([k, l]) => radio(draft.price === k, l, () => { draft.price = k; draw(); })));
    } else {
      parts.push(...SORTS.map(([k, l]) => radio(draft.sort === k, l, () => { draft.sort = k; draw(); })));
      if (draft.sort === 'bestselling') parts.push(section('By Time'), ...TIMES.map(([k, l]) => radio(draft.time === k, l, () => { draft.time = k; draw(); })));
    }
    body.replaceChildren(...parts);
  }
  const close = () => { panel.hidden = true; panel.parentNode.classList.remove('filtering'); };
  $('cat-menu-btn').onclick = () => {
    draft = { ...opts };
    tab = 'category';
    panel.hidden = false;
    panel.parentNode.classList.add('filtering');
    draw();
    body.scrollTop = 0;
  };
  panel.querySelectorAll('.cf-tabs button').forEach(b => { b.onclick = () => { tab = b.dataset.tab; draw(); body.scrollTop = 0; }; });
  $('cf-cancel').onclick = close;
  $('cf-apply').onclick = async () => {
    opts = draft;
    close();
    renderList();
    if (opts.sort === 'favorited' || opts.sort === 'bestselling') { await loadSales(opts.sort === 'favorited' ? 'all' : opts.time); renderList(); }
  };
  $('cat-search').onsubmit = e => { e.preventDefault(); query = $('cat-search-input').value.trim(); $('cat-search-input').blur(); renderList(); };
  $('cat-search-input').oninput = e => { if (!e.target.value) { query = ''; renderList(); } };
}

// ---------- PC website catalog: the Category tree on the left (bold parents with +, their pages under them),
// search with a category dropdown, "Featured Items on Roblox" with Buy Robux, five big cards then six across ----------
const PC_LABELS = { featured: 'Featured', 'f:bundles': 'Featured Bundles', 'f:animations': 'Featured Animations', 'f:accessories': 'Featured Accessories', 'f:heads': 'Featured Heads' };
const pcOpen = new Set(['featured']);
let pcCat = 'featured', pcAll = false, pcQuery = '';
const PC_FIRST = 23; // the featured page: 5 big + 18, then View All
const pcTitle = k => (pcQuery ? `Results for "${pcQuery}"` : k === 'featured' ? 'Featured Items on Korone' : k === 'all' ? 'All Items' : PC_LABELS[k] || labelOf(k));
function pcCard(item, big) {
  const { id, name, img, isNew, view } = item;
  const owned = (getSession()?.inventory || []).includes(id);
  const price = priceOf(id);
  const el = document.createElement('div');
  el.className = 'cpc-card' + (big ? ' big' : '');
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.title = item.title || name;
  el.innerHTML = '<span class="cpc-thumb shimmer"><img loading="lazy" alt=""></span><span class="cpc-name"></span><span class="cpc-price"></span>';
  const pic = el.querySelector('img');
  pic.onload = () => pic.parentNode.classList.remove('shimmer');
  Promise.resolve(img).then(src => { pic.src = src; });
  el.querySelector('.cpc-name').textContent = name;
  el.querySelector('.cpc-price').innerHTML = price ? robuxTag(price) : 'Free';
  if (owned || isNew) el.querySelector('.cpc-thumb').insertAdjacentHTML('beforeend', `<i class="cpc-tag ${owned ? 'owned' : ''}">${owned ? 'Owned' : 'New'}</i>`);
  if (view) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cl-3d';
    b.textContent = '3D';
    b.onclick = e => { e.stopPropagation(); view3d(name, [id], view); };
    el.querySelector('.cpc-thumb').append(b);
  }
  moreMenu(el, { id, name }, pic);
  el.onclick = () => openItem(id);
  return el;
}
function renderPc() {
  const grid = $('cpc-grid');
  if (!grid) return;
  // Category tree
  const tree = [];
  const link = (k, label, cls) => {
    const a = document.createElement('a');
    a.className = `cpc-cat ${cls}${pcCat === k && !pcQuery ? ' on' : ''}`;
    a.textContent = label;
    a.onclick = () => { pcCat = k; pcAll = false; pcQuery = ''; $('cpc-q').value = ''; renderPc(); };
    return a;
  };
  tree.push(link('all', 'View All Items', 'top'));
  for (const [k, l, ch] of CATS) {
    const kids = (k === 'accessories' ? (ch || []).filter(([ck]) => itemsOf(ck).length) : ch) || [];
    const row = document.createElement('div');
    row.className = 'cpc-parent' + (pcOpen.has(k) ? ' open' : '');
    row.append(link(k, k === 'featured' ? 'Featured' : l, 'top'));
    if (kids.length) {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'cpc-x';
      x.setAttribute('aria-label', 'Expand');
      x.onclick = () => { pcOpen.has(k) ? pcOpen.delete(k) : pcOpen.add(k); renderPc(); };
      row.append(x);
    }
    tree.push(row);
    if (kids.length && pcOpen.has(k)) {
      if (k === 'featured') tree.push(link('featured', 'All Featured Items', 'sub'));
      for (const [ck, cl] of kids) tree.push(link(ck, PC_LABELS[ck] || cl, 'sub'));
    }
  }
  $('cpc-cats').replaceChildren(...tree);
  // The dropdown by the search box: the top categories
  const sel = $('cpc-cat');
  if (!sel.options.length) {
    for (const [k, l] of [['all', 'All Categories'], ...CATS.map(([k, l]) => [k, k === 'featured' ? 'Featured' : l])]) sel.add(new Option(l, k));
    sel.onchange = () => { pcCat = sel.value; pcAll = false; renderPc(); };
  }
  const top = CATS.find(([k, , ch]) => k === pcCat || (ch || []).some(([ck]) => ck === pcCat))?.[0] || 'all';
  sel.value = top;
  // The items
  const q = pcQuery.toLowerCase();
  let shown = itemsOf(pcCat).filter(i => !q || i.name.toLowerCase().includes(q));
  if (q) shown.sort((a, b) => a.name.toLowerCase().startsWith(q) ? (b.name.toLowerCase().startsWith(q) ? 0 : -1) : b.name.toLowerCase().startsWith(q) ? 1 : 0);
  $('cpc-title').textContent = pcTitle(pcCat);
  const featured = pcCat === 'featured' && !q;
  const more = featured && !pcAll && shown.length > PC_FIRST;
  if (more) shown = shown.slice(0, PC_FIRST);
  grid.replaceChildren(...shown.map((it, i) => pcCard(it, featured && i < 5)));
  grid.classList.toggle('featured', featured);
  if (!shown.length) grid.innerHTML = '<p class="cpc-empty">No items found.</p>';
  $('cpc-more').hidden = !more;
}
$('cpc-more').onclick = () => { pcAll = true; renderPc(); };
$('cpc-search').onsubmit = e => { e.preventDefault(); pcQuery = $('cpc-q').value.trim(); pcCat = $('cpc-cat').value; $('cpc-q').blur(); renderPc(); };

// ---------- Item details (#/catalog/item/<id>), like the 2018 website's item page: the picture with 3D,
// name and By, Price / Type / Description, Buy (or Get, or Edit Avatar once owned), then Recommended Items ----------
let viewing = null;
const openItem = id => { location.hash = `#/catalog/item/${encodeURIComponent(id)}`; };
function kindOf(item) {
  const { id } = item;
  if (id.startsWith('bundle:')) return 'Bundle';
  if (id.startsWith('animpack:')) return 'Avatar Animations';
  if (FACES.some(f => f.id === id)) return 'Body Part | Face';
  if (items.heads.includes(item)) return 'Body Part | Head';
  if (items.tshirts.includes(item)) return 'Clothing | T-Shirt';
  if (items.shirts.includes(item)) return 'Clothing | Shirt';
  if (items.pants.includes(item)) return 'Clothing | Pants';
  if (item.type === 'Gear') return 'Gear';
  return item.type ? `Accessory | ${item.type.replace(' Accessory', '')}` : 'Accessory';
}
const groupOf = item => Object.values(items).find(list => list.includes(item)) || [];
function renderItem() {
  const box = $('cat-item');
  if (!viewing || !box) return;
  const face = FACES.find(f => f.id === viewing);
  const item = itemsOf('all').find(i => i.id === viewing) || (face && { id: face.id, name: face.name, img: face.img });
  if (!item) { box.innerHTML = '<p class="ci-missing">Loading…</p>'; return; }
  const { id, name, img, view } = item;
  const owned = (getSession()?.inventory || []).includes(id);
  const price = priceOf(id);
  const by = item.creator === 'Roblox' ? 'Korone' : item.creator || 'Korone';
  const desc = item.description || '';
  box.innerHTML = `
    <div class="ci-card">
      <div class="ci-pic"><span class="ci-thumb shimmer"><img alt=""></span></div>
      <div class="ci-info">
        <h1></h1>
        <div class="ci-by">By <a></a>${owned ? '<span class="ci-owned">Item Owned</span>' : ''}</div>
        ${owned ? '<p class="ci-note">This item is available in your inventory.</p>' : ''}
        <dl>
          <dt>Price</dt><dd class="ci-price">${price ? robuxTag(price) : 'Free'}</dd>
          <dt>Type</dt><dd class="ci-type"></dd>
          ${desc ? '<dt>Description</dt><dd class="ci-desc"></dd>' : ''}
        </dl>
        <button type="button" class="ci-buy"></button>
      </div>
    </div>
    <h2 class="ci-rec-head">Recommended Items</h2>
    <div class="ci-rec"></div>`;
  const pic = box.querySelector('.ci-thumb img');
  pic.onload = () => pic.parentNode.classList.remove('shimmer');
  Promise.resolve(img).then(src => { pic.src = src; });
  box.querySelector('h1').textContent = name;
  const byA = box.querySelector('.ci-by a');
  byA.textContent = by;
  if (item.creator) byA.dataset.href = `#/users/${encodeURIComponent(item.creator)}/profile`;
  box.querySelector('.ci-type').textContent = kindOf(item);
  if (desc) box.querySelector('.ci-desc').textContent = desc;
  moreMenu(box.querySelector('.ci-info'), { id, name }, pic);
  if (view) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cl-3d';
    b.textContent = '3D';
    b.onclick = () => view3d(name, [id], view);
    box.querySelector('.ci-thumb').append(b);
  }
  const buy = box.querySelector('.ci-buy');
  buy.className = `ci-buy btn ${owned ? 'gray' : 'green'}`;
  buy.textContent = owned ? 'Edit Avatar' : price ? 'Buy' : 'Get';
  buy.onclick = async () => {
    if (owned) { location.hash = '#/avatar'; return; }
    buy.disabled = true;
    buy.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
    await purchase({ id, name, price });
    showCatalog(viewing);
  };
  // Recommended: others of the same kind first, then anything else
  const same = groupOf(item).filter(i => i !== item);
  const rec = [...same, ...itemsOf('featured').filter(i => i !== item && !same.includes(i))].slice(0, 7);
  box.querySelector('.ci-rec').replaceChildren(...rec.map(r => {
    const a = document.createElement('a');
    a.className = 'ci-rec-card';
    a.innerHTML = '<span class="ci-rec-thumb"><img loading="lazy" alt=""></span><span class="ci-rec-name"></span><span class="ci-rec-by">By <b></b></span><span class="ci-rec-price"></span>';
    Promise.resolve(r.img).then(src => { a.querySelector('img').src = src; });
    a.querySelector('.ci-rec-name').textContent = r.name;
    a.querySelector('.ci-rec-by b').textContent = r.creator === 'Roblox' ? 'Korone' : r.creator || 'Korone';
    const p = priceOf(r.id);
    a.querySelector('.ci-rec-price').innerHTML = p ? robuxTag(p) : 'Free';
    a.onclick = () => openItem(r.id);
    return a;
  }));
  box.querySelector('.ci-rec-head').hidden = !rec.length;
}

// PC / tablet grids, then the app list
function render() {
  $('catalog-bundles').replaceChildren(...items.bundles.map(card));
  $('catalog-accessories').replaceChildren(...items.accessories.map(card));
  $('catalog-animations').replaceChildren(...items.animations.map(card));
  $('catalog-tshirts').replaceChildren(...items.tshirts.map(card));
  $('catalog-tshirts-head').hidden = !items.tshirts.length;
  $('catalog-heads').replaceChildren(...items.heads.map(card));
  $('catalog-shirts').replaceChildren(...items.shirts.map(card));
  $('catalog-pants').replaceChildren(...items.pants.map(card));
  $('catalog-grid').replaceChildren(...items.faces.map(card));
  $('catalog-accessories-head').hidden = !items.accessories.length;
  $('catalog-heads-head').hidden = !items.heads.length;
  $('catalog-animations-head').hidden = !items.animations.length;
  $('catalog-pants-head').hidden = !items.pants.length;
  renderList();
  renderPc();
  renderItem();
}

export function showCatalog(itemId = null) {
  viewing = itemId;
  $('page-catalog').classList.toggle('item-view', !!itemId);
  $('cat-item').hidden = !itemId;
  if (itemId) scrollTo(0, 0);
  items.faces = FACES.filter(f => !f.owned).map(f => ({ id: f.id, name: f.name, img: f.img }));
  render();
  loadPrices(true).then(render); // prices the admin changed
  // Shirts and pants people uploaded, newest first, at the price their maker set
  api('/api/shirts').then(r => {
    const list = (r.shirts || []).map(s => {
      const id = `${s.kind}:${s.id}`;
      setPrice(id, s.price);
      return { id, kind: s.kind, name: s.name, title: `By ${s.creator}`, creator: s.creator, img: (s.kind === 'pants' ? pantsThumb : shirtThumb)(s.id), created: s.created_at || 0,
        isNew: Date.now() - (s.created_at || 0) < WEEK, view: s.kind === 'pants' ? 'legs' : 'body' };
    });
    uploadedClothes = { shirts: list.filter(s => s.kind !== 'pants'), pants: list.filter(s => s.kind === 'pants') };
    items.shirts = [...robloxClothes.shirts, ...uploadedClothes.shirts];
    items.pants = [...robloxClothes.pants, ...uploadedClothes.pants];
    render();
  }).catch(() => {});
  loadCatalog().then(({ bundles, assets, singles = [], animPacks = [], clothing = [] }) => {
    // Roblox clothing: shirts and pants show on the mannequin like uploaded ones, T-shirts as their picture
    const robloxItem = id => {
      const a = assets[id], kind = a.clothing, rid = id.split(':')[1];
      return { id, kind, name: a.name, title: 'By Korone', img: kind === 'tshirt' ? a.thumb : (kind === 'pants' ? pantsThumb : shirtThumb)(rid),
        view: kind === 'pants' ? 'legs' : 'body' };
    };
    const rc = clothing.filter(id => assets[id]).map(robloxItem);
    items.tshirts = rc.filter(x => x.kind === 'tshirt');
    robloxClothes = { shirts: rc.filter(x => x.kind === 'shirt'), pants: rc.filter(x => x.kind === 'pants') };
    items.shirts = [...robloxClothes.shirts, ...uploadedClothes.shirts];
    items.pants = [...robloxClothes.pants, ...uploadedClothes.pants];
    items.animations = animPacks.map(p => ({ id: `animpack:${p.id}`, name: p.name, img: p.thumb, title: 'Idle, Walk, Run, Jump, Fall, Climb and Swim (R15)', description: 'Idle, Walk, Run, Jump, Fall, Climb and Swim (R15)' }));
    items.bundles = bundles.map(b => {
      if (b.custom) setPrice(`bundle:${b.id}`, b.price);
      return { id: `bundle:${b.id}`, name: b.name, img: bundleThumb(b), title: b.description, description: b.description, created: b.created_at || 0 };
    });
    // Built-in accessories and gear sold one at a time, then the ones admins made
    const single = id => ({ id, name: assets[id].name, img: assetThumb(id), title: assets[id].type, type: assets[id].type, view: /Hat|Hair|Face|Head/.test(assets[id].type) ? 'head' : 'body' });
    items.heads = singles.filter(id => assets[id]?.type === 'Head').map(single);
    items.accessories = [...singles.filter(id => assets[id] && assets[id].type !== 'Head').map(single),
      ...Object.entries(assets).filter(([id, a]) => id.startsWith('acc:') && !a.gift).map(([id, a]) => {
        setPrice(id, a.price);
        return { id, name: a.name, img: a.thumb || 'ic-hat.png', title: a.type, type: a.type, created: a.created_at || 0, view: /Hat|Hair|Face/.test(a.type) ? 'head' : 'body' };
      })];
    render();
  }).catch(() => {});
}
