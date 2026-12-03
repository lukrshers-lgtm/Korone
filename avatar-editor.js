// Avatar Editor (2018 mobile app, AvatarStarterScriptV2 + PagesInfo): the 3D room with your
// character, a category menu, page tabs and the page content. Skin Tone recolors the whole
// body and saves to your account; the game and every avatar picture use the saved colors.
import { api, getSession, setSession } from './session.js';
import { AvatarEditorView, SKIN_TONES } from './js/aeview.js';
import { FACES, SCALE_SLIDERS, cleanScales } from './js/catalog.js';
import { loadCatalog, catalogData, assetThumb, bundleThumb, prefetchAssets } from './js/appearance.js';
import { shirtThumb, pantsThumb } from './js/shirt.js';
import { platform } from './platform.js';

const $ = id => document.getElementById(id);

// PagesInfo.lua: categories and their pages
const asset = (name, display) => ({ name, display, type: 'asset' });
const anim = (name, display) => ({ name, display, type: 'animation' });
const CATEGORIES = [
  { name: 'Recent', pages: [{ name: 'Recent All', display: 'All', type: 'recent' }, { name: 'Recent Clothing', display: 'Clothing', type: 'recent' },
    { name: 'Recent Body', display: 'Body Parts', type: 'recent' }, { name: 'Recent Animation', display: 'Animations', type: 'recent' }] },
  { name: 'Clothing', pages: [asset('Hats', 'Hat'), asset('Shirts', 'Shirt'), asset('Pants', 'Pants'), asset('Hair', 'Hair'),
    asset('Face Accessories', 'Face'), asset('Neck Accessories', 'Neck'), asset('Shoulder Accessories', 'Shoulder'),
    asset('Front Accessories', 'Front'), asset('Back Accessories', 'Back'), asset('Waist Accessories', 'Waist'), asset('Gear', 'Gear'),
    asset('T-Shirts', 'T-Shirt')] },
  { name: 'Body', pages: [{ name: 'Skin Tone', display: 'Skin Tone', type: 'skin' }, { name: 'Scale', display: 'Scale', type: 'scale' },
    asset('Faces', 'Face'), asset('Heads', 'Head'), asset('Torsos', 'Torso'), asset('Right Arms', 'Right Arm'),
    asset('Left Arms', 'Left Arm'), asset('Right Legs', 'Right Leg'), asset('Left Legs', 'Left Leg')] },
  { name: 'Animations', pages: [anim('Idle Animations', 'Idle'), anim('Walk Animations', 'Walk'), anim('Run Animations', 'Run'),
    anim('Jump Animations', 'Jump'), anim('Fall Animations', 'Fall'), anim('Climb Animations', 'Climb'), anim('Swim Animations', 'Swim')] },
  { name: 'Outfits', pages: [asset('Outfits', 'Outfits')] },
];

// Tablet (LayoutInfo.isLandscape): Categories.lua adds Recent Outfits, reorders Clothing,
// and the tabs and category buttons use the shorter titleLandscape labels
const isTablet = () => platform() === 'tablet';
{
  const [recent, clothing] = CATEGORIES, by = n => clothing.pages.find(p => p.name === n);
  recent.tabletPages = [...recent.pages, { name: 'Recent Outfits', display: 'Outfits', type: 'recent' }];
  clothing.tabletPages = ['Hats', 'Hair', 'Face Accessories', 'Neck Accessories', 'Shoulder Accessories', 'Front Accessories',
    'Back Accessories', 'Waist Accessories', 'T-Shirts', 'Shirts', 'Pants', 'Gear'].map(by);
}
const pagesOf = c => (isTablet() && c.tabletPages) || c.pages;
const LANDSCAPE = { Animations: 'Animations', 'Recent Body': 'Body', Outfits: 'All', Hats: 'Hat', Shirts: 'Shirt', Faces: 'Face',
  Heads: 'Head', Torsos: 'Torso', 'Right Arms': 'Right Arms', 'Left Arms': 'Left Arms', 'Right Legs': 'Right Legs', 'Left Legs': 'Left Legs' };
const tabLabel = p => (isTablet() && LANDSCAPE[p.name]) || p.display;
const PARTS = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

let view = null, category = CATEGORIES[2], page = category.pages[0], fullView = false, saveTimer = 0, scaleTimer = 0, openDrop = null;

// 2018 app icons for the category circle and the page tabs. Dark icons turn white on the orange
// selected tab; the white-only ones (w) are darkened when not selected; Skin Tone keeps its colors (c).
const ICON = {
  Recent: 'ic-recent@2x.png', Clothing: 'ic-clothing.png', Body: 'ic-body-part@2x.png',
  Animations: 'ic-avatar-animation@2x.png', Outfits: 'w:ic-bundle-white.png',
  'Recent All': 'ic-all@2x.png', 'Recent Outfits': 'w:ic-bundle-white.png', 'Recent Clothing': 'ic-clothing.png', 'Recent Body': 'ic-body-part@2x.png', 'Recent Animation': 'ic-avatar-animation@2x.png',
  Hats: 'ic-hat.png', Shirts: 'ic-tshirt@2x.png', 'T-Shirts': 'ic-tshirt.png', Pants: 'w:ic-pants-on@2x.png', Hair: 'ic-hair.png',
  'Face Accessories': 'w:ic-face-white.png', 'Neck Accessories': 'ic-neck.png', 'Shoulder Accessories': 'ic-shoulder.png',
  'Front Accessories': 'ic-front.png', 'Back Accessories': 'ic-back.png', 'Waist Accessories': 'ic-waist@2x.png', Gear: 'ic-gear.png',
  'Skin Tone': 'c:ic-color@2x.png', Scale: 'ic-scaling.png', Faces: 'w:ic-face-white.png', Heads: 'w:ic-head-white.png',
  Torsos: 'ic-torso.png', 'Right Arms': 'ic-right-arm.png', 'Left Arms': 'ic-left-arm.png', 'Right Legs': 'ic-right-leg.png', 'Left Legs': 'ic-left-leg.png',
  'Idle Animations': 'ic-idle@2x.png', 'Walk Animations': 'ic-walk@2x.png', 'Run Animations': 'w:ic-run-on.png',
  'Jump Animations': 'ic-jump.png', 'Fall Animations': 'ic-fall@2x.png', 'Climb Animations': 'ic-climb@2x.png', 'Swim Animations': 'ic-swim.png',
};
function icon(name) {
  if (isTablet() && (name === 'Animations' || name === 'Recent Animation')) name = 'Run Animations'; // ic-run on tablets
  const [kind, file] = ICON[name].includes(':') ? ICON[name].split(':') : ['d', ICON[name]];
  // Sharp 2x icons cut from the mobile avatar editor sheet (img/ae/icons); "All" isn't on the sheet
  const src = file === 'ic-all@2x.png' ? file : `img/ae/icons/${file.replace('@2x', '')}`;
  return `<img class="ae-ic ae-ic-${kind}" src="${src}" alt="">`;
}
const chevron = '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>';

const avatarType = () => (getSession()?.avatarType === 'R15' ? 'R15' : 'R6');

// AvatarTypeSwitch: R6 / R15, shown at once and saved to the account
function syncTypeSwitch() {
  for (const b of $('ae-type').children) b.classList.toggle('on', b.dataset.type === avatarType());
}
for (const b of $('ae-type').children) b.onclick = () => {
  const type = b.dataset.type;
  if (type === avatarType()) return;
  setSession({ ...getSession(), avatarType: type });
  syncTypeSwitch();
  view?.setAvatarType(type);
  view?.runParticleEmitter(); // AEParticleEffect: avatar type changed
  renderPage();
  renderScalePanel();
  api('/api/avatar', { method: 'POST', body: JSON.stringify({ avatarType: type }) }).catch(() => {});
};

function currentSkin() {
  const c = getSession()?.bodyColors;
  return c && PARTS.every(k => c[k] === c.head) ? c.head : null;
}

// TabsInfo: each category remembers the page you last had open in it
const lastPage = new Map();
const pageOf = c => (pagesOf(c).includes(lastPage.get(c)) && lastPage.get(c)) || pagesOf(c)[0];

// The category list shrinks back into the circle (the reverse of opening), then hides
function closeCats(instant = false) {
  const list = $('ae-cats');
  if (list.hidden || list.classList.contains('closing')) return;
  if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { list.hidden = true; return; }
  list.classList.add('closing');
  const done = () => { list.classList.remove('closing'); list.hidden = true; };
  list.addEventListener('animationend', e => { if (e.target === list) done(); }, { once: true });
  setTimeout(() => { if (list.classList.contains('closing')) done(); }, 400);
}

function selectPage(c, p) {
  category = c; page = p; openDrop = null;
  lastPage.set(c, p);
  closeCats();
  renderTabs(); renderPage();
  syncPreview();
}

// AEAnimationManager: an Animations page previews its kind of animation, everything else idles
function syncPreview() {
  view?.setPreview(page.type === 'animation' ? page.display.toLowerCase() : 'idle');
  view?.setCameraFocus((platform() !== 'pc' && CAMERA_FOCUS[page.name]) || null); // the app's camera; the website keeps one view
}

// AECategories CameraFocus / CameraZoomRadius / cameraVerticalChange: the camera comes in on the part
// a page dresses (Faces on the face, Pants on the legs...); every other page shows the whole body
const CAMERA_FOCUS = {
  Hats: { focus: 'headWideFocus', radius: 9.5, vertical: 0.25 },
  Hair: { focus: 'headWideFocus', radius: 7.5 },
  'Face Accessories': { focus: 'faceFocus', radius: 4.5 },
  'Neck Accessories': { focus: 'neckFocus', radius: 6.5 },
  'Shoulder Accessories': { focus: 'shoulderFocus', radius: 6.5 },
  'Front Accessories': { focus: 'armsFocus', radius: 7.5 },
  'Back Accessories': { focus: 'armsFocus', radius: 9 },
  'Waist Accessories': { focus: 'waistFocus', radius: 6.5 },
  Shirts: { focus: 'armsFocus', radius: 9, vertical: -0.7 },
  'T-Shirts': { focus: 'armsFocus', radius: 7.5 },
  Pants: { focus: 'legsFocus', radius: 9.5, vertical: -0.7 },
  Faces: { focus: 'faceFocus', radius: 5 },
  Heads: { focus: 'faceFocus', radius: 4.5 },
  Torsos: { focus: 'armsFocus', radius: 7.5 },
  'Right Arms': { focus: 'armsFocus', radius: 9, vertical: -0.7 },
  'Left Arms': { focus: 'armsFocus', radius: 9, vertical: -0.7 },
  'Right Legs': { focus: 'legsFocus', radius: 9, vertical: -0.7 },
  'Left Legs': { focus: 'legsFocus', radius: 9, vertical: -0.7 },
};

function renderTabs() {
  // App: category circle + a tab per page
  $('ae-cat-icon').innerHTML = icon(category.name);
  $('ae-cat').title = category.name;
  // The ring's orange arc points at the category's place in the list
  $('ae-cat').style.setProperty('--ring', `${20 + CATEGORIES.indexOf(category) * 360 / CATEGORIES.length}deg`);
  if (!pagesOf(category).includes(page)) { page = pageOf(category); renderPage(); syncPreview(); }
  const tabs = $('ae-tabs');
  tabs.innerHTML = '';
  for (const p of pagesOf(category)) {
    const b = document.createElement('button');
    b.innerHTML = `${icon(p.name)}<span></span>`;
    b.querySelector('span').textContent = tabLabel(p);
    b.className = p === page ? 'on' : '';
    b.onclick = () => selectPage(category, p);
    tabs.append(b);
  }
  tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

  // PC website: category tabs with page dropdowns
  const nav = $('ae-pc-tabs');
  nav.innerHTML = '';
  for (const c of CATEGORIES) {
    const wrap = document.createElement('div');
    wrap.className = 'ae-pc-tab' + (c === category ? ' on' : '');
    const b = document.createElement('button');
    b.textContent = c.name;
    if (c.pages.length > 1) b.insertAdjacentHTML('beforeend', chevron);
    b.onclick = e => {
      e.stopPropagation();
      if (c.pages.length === 1) return selectPage(c, c.pages[0]);
      openDrop = openDrop === c ? null : c;
      renderTabs();
    };
    wrap.append(b);
    if (openDrop === c) {
      const drop = document.createElement('div');
      drop.className = 'ae-drop';
      for (const p of c.pages) {
        const o = document.createElement('button');
        o.textContent = p.name;
        if (p === page) o.className = 'on';
        o.onclick = e => { e.stopPropagation(); selectPage(c, p); };
        drop.append(o);
      }
      wrap.append(drop);
    }
    nav.append(wrap);
  }
}
addEventListener('click', () => { if (openDrop) { openDrop = null; renderTabs(); } });

function renderPage() {
  $('ae-page-title').textContent = page.name;
  const box = $('ae-content');
  box.innerHTML = '';
  syncHats();
  checkForWarning();
  if (page.type === 'recent') {
    const shown = page;
    loadCatalog().then(() => { if (page === shown) { box.innerHTML = ''; box.append(recentGrid(page)); } }).catch(() => {});
    return;
  }
  if (page.type === 'scale' && avatarType() === 'R15') {
    box.append(scaleSliders('ae-scale-page'));
    return;
  }
  if (page.name === 'Faces') {
    box.append(faceGrid());
    return;
  }
  if (page.name === 'Shirts' || page.name === 'Pants') {
    const shown = page;
    shirtGrid(page.name === 'Pants' ? 'pants' : 'shirt').then(grid => {
      if (page !== shown || !grid) return;
      box.innerHTML = ''; box.append(grid);
    }).catch(() => {});
  }
  if ((PAGE_TYPE[page.name] && (page.type !== 'animation' || avatarType() === 'R15')) || page.name === 'Outfits') {
    const shown = page;
    loadCatalog().then(() => {
      if (page !== shown) return;
      const grid = page.name === 'Outfits' ? outfitGrid() : assetGrid(PAGE_TYPE[page.name]);
      if (grid) { box.innerHTML = ''; box.append(grid); }
      const rec = page.name !== 'Outfits' && recommendedFrame(PAGE_TYPE[page.name], !!grid);
      if (rec) box.append(rec);
    }).catch(() => {});
  }
  if (page.type === 'skin') {
    const grid = document.createElement('div');
    grid.className = 'ae-skin';
    const current = currentSkin();
    for (const [name, hex] of SKIN_TONES) {
      const b = document.createElement('button');
      b.style.background = hex;
      b.title = name;
      b.setAttribute('aria-label', name);
      if (hex === current) b.className = 'on';
      b.onclick = () => {
        grid.querySelector('.on')?.classList.remove('on');
        b.classList.add('on');
        setSkin(hex);
      };
      grid.append(b);
    }
    const adv = document.createElement('button');
    adv.className = 'ae-adv-btn';
    adv.type = 'button';
    adv.textContent = 'Advanced';
    adv.onclick = openAdvanced;
    box.append(grid, adv);
    return;
  }
  const msg = document.createElement('p');
  msg.className = 'ae-empty';
  const r15 = avatarType() === 'R15';
  msg.textContent = page.type === 'scale' ? 'Scaling only works\nfor R15 avatars'
    : page.type === 'animation' && !r15 ? 'Animations only work\nfor R15 avatars'
    : `You don't have any ${page.name}.`;
  box.append(msg);
}

// ---------- Scale (AEAvatarScales / AESetAvatarScales): R15 only ----------
const scalesNow = () => cleanScales(getSession()?.scales);
const pct = v => `${Math.round(v * 100)}%`;

// Height, Width, Head, Body Type and Proportions sliders, each showing its percentage
function scaleSliders(className, disabled = false) {
  const box = document.createElement('div');
  box.className = className;
  const s = scalesNow();
  for (const { key, name, min, max } of SCALE_SLIDERS) {
    const row = document.createElement('label');
    row.innerHTML = `<span>${name}</span><b></b><input type="range" step=".01">`;
    const input = row.querySelector('input'), out = row.querySelector('b');
    Object.assign(input, { min, max, value: s[key], disabled });
    input.dataset.scale = key;
    out.textContent = pct(s[key]);
    input.oninput = () => setScale(key, +input.value, input);
    box.append(row);
  }
  return box;
}

// PC website: the Scaling panel under the avatar (disabled for R6)
function renderScalePanel() {
  const panel = $('ae-scale');
  panel.innerHTML = '<h3>Scaling</h3>';
  panel.append(scaleSliders('ae-scale-list', avatarType() !== 'R15'));
}

// A slider moved: resize the avatar at once, keep the other set of sliders in step, save shortly after
function setScale(key, value, from) {
  const scales = cleanScales({ ...scalesNow(), [key]: value });
  setSession({ ...getSession(), scales });
  view?.setScales(scales);
  for (const input of document.querySelectorAll(`input[data-scale="${key}"]`)) {
    if (input !== from) input.value = scales[key];
    input.previousElementSibling.textContent = pct(scales[key]);
  }
  clearTimeout(scaleTimer);
  scaleTimer = setTimeout(() => api('/api/avatar', { method: 'POST', body: JSON.stringify({ scales }) }).catch(() => {}), 700);
}

// ---------- Catalog items: body parts and accessories you own, tap to wear / take off ----------
const PAGE_TYPE = {
  Hats: 'Hat', Hair: 'Hair', 'Face Accessories': 'Face Accessory', 'Neck Accessories': 'Neck Accessory',
  'Shoulder Accessories': 'Shoulder Accessory', 'Front Accessories': 'Front Accessory', 'Back Accessories': 'Back Accessory',
  'Waist Accessories': 'Waist Accessory', Heads: 'Head', Torsos: 'Torso', 'Right Arms': 'Right Arm', 'Left Arms': 'Left Arm',
  'Right Legs': 'Right Leg', 'Left Legs': 'Left Leg', Gear: 'Gear',
  'T-Shirts': 'T-Shirt',
  // Animation packs: each kind is worn on its own
  'Idle Animations': 'Idle Animation', 'Walk Animations': 'Walk Animation', 'Run Animations': 'Run Animation',
  'Jump Animations': 'Jump Animation', 'Fall Animations': 'Fall Animation', 'Climb Animations': 'Climb Animation', 'Swim Animations': 'Swim Animation',
};
const WEAR_LIMIT = { Hat: 3 };
const worn = () => getSession()?.assets || [];
const ownedIds = () => getSession()?.inventory || [];
// Free items (the classic heads) belong to everyone
const hasItem = id => ownedIds().includes(id) || !!catalogData()?.assets[id]?.free;

// opts (optional): { id, kind } - pressing and holding the card opens the asset options menu
function itemCard(name, img, on, onclick, opts) {
  const b = document.createElement('button');
  b.className = 'ae-item' + (on ? ' on' : '');
  b.innerHTML = '<img alt=""><span></span>';
  b.querySelector('img').src = img;
  b.querySelector('span').textContent = name;
  b.onclick = onclick;
  if (opts) longPress(b, () => openOptions({ name, img: b.querySelector('img').src, on, toggle: onclick, ...opts }));
  // Start downloading the moment a finger lands, before the tap finishes
  if (opts?.id) b.addEventListener('pointerdown', () => prefetchAssets([opts.id]), { passive: true });
  return b;
}

// TouchLongPress: hold still for half a second; the click that follows the release is swallowed
function longPress(el, fn) {
  let timer = 0, x = 0, y = 0, fired = false;
  const cancel = () => clearTimeout(timer);
  el.addEventListener('pointerdown', e => {
    fired = false; x = e.clientX; y = e.clientY;
    timer = setTimeout(() => { fired = true; navigator.vibrate?.(15); fn(); }, 500);
  });
  el.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 8) cancel(); });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('click', e => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
}
function getMoreCard() {
  const more = document.createElement('a');
  more.className = 'ae-item ae-get-more';
  more.dataset.href = '#/catalog';
  more.innerHTML = '<img src="ic-catalog@3x.png" alt=""><span>Get More</span>';
  return more;
}

function assetGrid(type) {
  const { assets } = catalogData();
  const free = Object.keys(assets).filter(id => assets[id].free && assets[id].type === type);
  const ids = [...ownedIds().filter(id => assets[id]?.type === type && !free.includes(id)), ...free];
  if (!ids.length) return null; // keeps "You don't have any ..."
  const grid = document.createElement('div');
  grid.className = 'ae-items';
  for (const id of ids) {
    const card = itemCard(assets[id].name, assetThumb(id), worn().includes(id), () => toggleAsset(id), { id, kind: 'asset' });
    card.querySelector('img').loading = 'lazy';
    grid.append(card);
  }
  if (!free.length) grid.append(getMoreCard());
  return grid;
}

// AERecommendedFrame: up to 4 Catalog items of this type you don't have yet, under "Recommended" with
// Shop Now; with nothing of the type owned, a Shop in Catalog button under the empty message instead
const RECOMMENDED_ITEMS = 4;
function recommendedFrame(type, owned) {
  const box = document.createElement('div');
  box.className = 'ae-rec';
  if (!owned) {
    box.innerHTML = '<a class="ae-shop" data-href="#/catalog">Shop in Catalog</a>';
    return box;
  }
  const { bundles, assets, singles = [], animPacks = [] } = catalogData();
  const have = new Set(ownedIds());
  const ids = [...singles, ...animPacks.flatMap(p => p.items)].filter(id => assets[id]?.type === type && !have.has(id));
  for (const b of bundles) {
    if (have.has(`bundle:${b.id}`)) continue;
    for (const id of b.items) if (assets[id]?.type === type && !ids.includes(id)) ids.push(id);
  }
  if (!ids.length) return null;
  box.innerHTML = '<div class="ae-rec-head"><h4>Recommended</h4><a class="ae-shop-now" data-href="#/catalog">Shop Now</a></div><div class="ae-items"></div>';
  for (const id of ids.slice(0, RECOMMENDED_ITEMS)) {
    const c = itemCard(assets[id].name, assetThumb(id), false, () => { location.hash = '#/catalog'; });
    c.classList.add('ae-rec-item');
    box.lastChild.append(c);
  }
  return box;
}

// Wear one item: it replaces the same kind of body part or accessory (up to 3 hats); tap again to take it off
function toggleAsset(id) {
  const { assets } = catalogData();
  const type = assets[id].type;
  let list = worn();
  if (list.includes(id)) list = list.filter(x => x !== id);
  else {
    addRecent(id);
    const same = list.filter(x => assets[x]?.type === type);
    const drop = same.length >= (WEAR_LIMIT[type] || 1) ? same[0] : null;
    list = [...list.filter(x => x !== drop), id];
  }
  wear(list);
}

// Outfits: each bundle you own; wearing one puts on all of its items
function outfitGrid() {
  const { bundles, assets } = catalogData();
  const mine = bundles.filter(b => ownedIds().includes(`bundle:${b.id}`));
  if (!mine.length) return null;
  const grid = document.createElement('div');
  grid.className = 'ae-items';
  for (const b of mine) grid.append(itemCard(b.name, bundleThumb(b), outfitOn(b), () => toggleOutfit(b), { id: `bundle:${b.id}`, kind: 'outfit' }));
  grid.append(getMoreCard());
  return grid;
}

const outfitOn = b => b.items.every(id => worn().includes(id)) && (!b.face || (getSession()?.face || 'smile') === b.face);
// Shirts and pants aren't catalog assets: they're one of a kind each
const typeOf = (assets, id) => assets[id]?.type || (id.startsWith('pants:') ? 'Pants' : id.startsWith('shirt:') ? 'Shirt' : null);
function toggleOutfit(b) {
  const { assets } = catalogData();
  if (outfitOn(b)) return wear(worn().filter(id => !b.items.includes(id)));
  addRecent(`bundle:${b.id}`);
  if (b.face) setFace(b.face);
  let list = worn();
  for (const id of b.items) {
    const type = typeOf(assets, id), same = list.filter(x => typeOf(assets, x) === type);
    if (same.length >= (WEAR_LIMIT[type] || 1)) list = list.filter(x => x !== same[0]);
    list = [...list, id];
  }
  wear(list);
}
function toggleShirt(id) {
  const kind = id.split(':')[0];
  if (worn().includes(id)) return wear(worn().filter(x => x !== id));
  addRecent(id);
  wear([...worn().filter(x => !x.startsWith(`${kind}:`)), id]);
}

// Shirts or pants: the ones you uploaded or got from the Catalog; one at a time, tap again to take it off
async function shirtGrid(kind = 'shirt') {
  const ids = ownedIds().filter(id => id.startsWith(`${kind}:`));
  if (!ids.length) return null;
  // Uploaded ones are named by the backend; Roblox's own (shirt:r<id>) by the catalog
  const uploaded = ids.filter(id => /^\w+:\d+$/.test(id));
  const r = uploaded.length ? await api(`/api/shirts?ids=${uploaded.map(id => id.split(':')[1]).join()}`) : {};
  const names = Object.fromEntries((r.shirts || []).map(s => [`${s.kind}:${s.id}`, s.name]));
  await loadCatalog();
  for (const id of ids) if (catalogData().assets[id]) names[id] = catalogData().assets[id].name;
  const grid = document.createElement('div');
  grid.className = 'ae-items';
  for (const id of ids.filter(id => names[id]).reverse()) {
    const card = itemCard(names[id], kind === 'pants' ? 'ic-pants-on@2x.png' : 'ic-tshirt@2x.png', worn().includes(id), () => toggleShirt(id), { id, kind: 'shirt' });
    (kind === 'pants' ? pantsThumb : shirtThumb)(id.split(':')[1]).then(src => { card.querySelector('img').src = src; });
    grid.append(card);
  }
  grid.append(getMoreCard());
  return grid;
}

function wear(list) {
  const before = worn();
  if (list.length !== before.length || list.some(id => !before.includes(id))) view?.runParticleEmitter(); // equipped changed
  setSession({ ...getSession(), assets: list });
  view?.setAssets(list);
  renderPage();
  syncHats();
  api('/api/avatar', { method: 'POST', body: JSON.stringify({ assets: list }) }).catch(() => {});
}

// ---------- Faces: the default Smile plus every face you got from the Catalog ----------
function faceGrid() {
  const grid = document.createElement('div');
  grid.className = 'ae-items';
  const owned = getSession()?.inventory || [];
  const current = getSession()?.face || 'smile';
  for (const f of FACES.filter(f => f.owned || owned.includes(f.id))) {
    const b = document.createElement('button');
    b.className = 'ae-item' + (f.id === current ? ' on' : '');
    b.innerHTML = '<img alt=""><span></span>';
    b.querySelector('img').src = f.img;
    b.querySelector('span').textContent = f.name;
    b.onclick = () => {
      grid.querySelector('.on')?.classList.remove('on');
      b.classList.add('on');
      setFace(f.id);
    };
    longPress(b, () => openOptions({ id: f.id, kind: 'face', name: f.name, img: f.img, on: f.id === (getSession()?.face || 'smile'), toggle: b.onclick }));
    grid.append(b);
  }
  grid.append(getMoreCard());
  return grid;
}

function setFace(id) {
  if (id !== (getSession()?.face || 'smile')) view?.runParticleEmitter(); // the face is an equipped asset too
  addRecent(id);
  setSession({ ...getSession(), face: id });
  view?.setFace(id);
  api('/api/avatar', { method: 'POST', body: JSON.stringify({ face: id }) }).catch(() => {});
}

// Skin Tone sets every body part (like the script), shows it at once, and saves shortly after
function setSkin(hex) {
  if (hex !== currentSkin()) view?.runParticleEmitter(); // body colors changed
  const colors = Object.fromEntries(PARTS.map(k => [k, hex]));
  view?.setColors(colors);
  setSession({ ...getSession(), bodyColors: colors });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => api('/api/avatar', { method: 'POST', body: JSON.stringify({ bodyColors: colors }) }).catch(() => {}), 700);
}

// Skin Tone by Body Parts: pick All or one part, then a color for it
const ADV_TONES = [
  '#574a3e', '#6a432b', '#7a5e48', '#937c78', '#a99583', '#c4a873', '#d5c79d',
  '#d48b7c', '#9d4f4c', '#a05a23', '#985d3f', '#c48f69', '#e8b994', '#f4cb9c',
  '#cf7745', '#d78b4e', '#dda04e', '#f3ad3a', '#f1cf48', '#f5dd7a', '#f8e99a',
  '#2b4a2f', '#4f7b2a', '#3f7c4a', '#5a9a4c', '#6a9b57', '#889b6e', '#a5ba5c',
  '#102160', '#3253b3', '#0000ff', '#2b62a6', '#5a7aab', '#7ea0cf', '#b8d2e4',
  '#3b8d95', '#70e2cf', '#b4efe6', '#6ef7ff', '#4aa9e6', '#92bce0', '#bcdcff',
  '#6b3a85', '#8f61ab', '#a066a6', '#9b20a8', '#6236cc', '#ae86f5', '#b1a9f8',
  '#b63a2f', '#e8392a', '#e93ac5', '#ee72c4', '#f19ed8', '#e5bcc9', '#f6c9c9',
  '#5a5047', '#b99d6a', '#c2bd5a', '#a5c48e', '#7f8c64', '#7b8c85', '#75849c',
  '#6ef84a', '#d4f9d0', '#f9f84a', '#fcfcda', '#111111', '#1d2633', '#636363',
  '#a1a1a1', '#cdcdcd', '#e5e4df', '#f2f3f3', '#ffffff',
];
const PART_LABELS = [['all', 'All'], ['head', 'Head'], ['torso', 'Torso'], ['leftArm', 'Left Arm'], ['rightArm', 'Right Arm'], ['leftLeg', 'Left Leg'], ['rightLeg', 'Right Leg']];
function setPartColor(part, hex) {
  const cur = getSession()?.bodyColors || {};
  const colors = Object.fromEntries(PARTS.map(k => [k, part === 'all' || part === k ? hex : (cur[k] || hex)]));
  if (PARTS.some(k => colors[k] !== cur[k])) view?.runParticleEmitter();
  view?.setColors(colors);
  setSession({ ...getSession(), bodyColors: colors });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => api('/api/avatar', { method: 'POST', body: JSON.stringify({ bodyColors: colors }) }).catch(() => {}), 700);
}
function openAdvanced() {
  let part = 'all';
  const wrap = document.createElement('div');
  wrap.className = 'ae-adv';
  wrap.innerHTML = '<div class="ae-adv-box" role="dialog" aria-modal="true"><h3>Skin Tone by Body Parts</h3><div class="ae-adv-main">' +
    `<div class="ae-adv-parts">${PART_LABELS.map(([k, l]) => `<label><input type="radio" name="ae-adv-part" value="${k}"${k === 'all' ? ' checked' : ''}>${l}</label>`).join('')}</div>` +
    '<div class="ae-adv-grid"></div></div><button class="ae-adv-done" type="button">Done</button></div>';
  const grid = wrap.querySelector('.ae-adv-grid');
  const current = () => { const c = getSession()?.bodyColors || {}; return part === 'all' ? currentSkin() : c[part]; };
  const mark = () => { const cur = (current() || '').toLowerCase(); grid.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.hex === cur)); };
  for (const hex of ADV_TONES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.hex = hex;
    b.style.background = hex;
    b.setAttribute('aria-label', hex);
    b.onclick = () => { setPartColor(part, hex); mark(); };
    grid.append(b);
  }
  wrap.querySelectorAll('input').forEach(r => r.onchange = () => { part = r.value; mark(); });
  const close = () => { wrap.remove(); if (page.type === 'skin') renderPage(); };
  wrap.querySelector('.ae-adv-done').onclick = close;
  wrap.onclick = e => { if (e.target === wrap) close(); };
  mark();
  addEventListener('hashchange', () => wrap.remove(), { once: true });
  document.body.append(wrap);
}

// Full view (SetAvatarEditorFullView / ToggleAvatarEditorFullView): the room takes the whole
// screen and the menu slides away in 0.5s; only acts when the state actually changes
function setFullView(on) {
  if (on === fullView) return;
  fullView = on;
  $('page-avatar').classList.toggle('ae-full-view', on);
  document.body.classList.toggle('ae-fullscreen', on); // the app's top bar, tab bar and banners step aside
  $('ae-full').setAttribute('aria-label', on ? 'Exit full view' : 'Full view');
  view?.setFullView(on);
  syncShift();
  syncHats();
  checkForWarning();
}

const toggleFullView = () => setFullView(!fullView);

// Phone: room on top, menu below, so the character stays centered. Tablet (CameraCenterScreenPosition
// -0.5): the menu covers the right half (from 50% - 60px), so the character moves to the middle of the left part
function syncShift() {
  const w = $('page-avatar').clientWidth || innerWidth;
  view?.setShift(isTablet() && !fullView ? 0.5 - (0.5 * w - 60) / 2 / w : 0);
}
addEventListener('resize', () => syncShift());

export function showAvatarEditor() {
  if (!view) {
    view = new AvatarEditorView($('ae-view'), {
      // Double tap on the room toggles full view; on the phone, swipe down enters it and swipe up leaves it
      onDoubleTap: toggleFullView,
      onSwipe: dir => {
        if (!document.body.classList.contains('phone')) return;
        if (dir === 'down') setFullView(true);
        else if (dir === 'up') setFullView(false);
      },
    });
    view.ready.then(() => $('ae-view').classList.add('loaded'));
  }
  view.setColors(getSession()?.bodyColors);
  view.setScales(scalesNow());
  view.setFace(getSession()?.face);
  view.setAssets(worn());
  view.setAvatarType(avatarType());
  // Everything you own, so trying things on is instant; face pictures too
  view.ready.then(() => {
    const owned = ownedIds();
    prefetchAssets(owned.filter(id => !id.startsWith('bundle:')));
    for (const f of FACES) if (f.owned || owned.includes(f.id)) new Image().src = f.img;
  });
  syncPreview();
  renderScalePanel();
  syncTypeSwitch();
  syncShift();
  renderTabs();
  renderPage();
  view.start();
}

export function hideAvatarEditor() {
  view?.stop();
  if (!optBox.hidden) closeOptions();
  closeCats(true);
  setFullView(false);
}

// App: the category circle opens the category list
// Tablet: the circle grows down into a tall white pill with a close X on top and a round
// button + label per category (CategoryMenu openTopMenu); tapping the current one just closes it
$('ae-cat').onclick = e => {
  e.stopPropagation();
  const list = $('ae-cats');
  if (!list.hidden) { closeCats(); return; }
  list.classList.remove('closing');
  list.hidden = false;
  list.innerHTML = '';
  if (isTablet()) {
    const x = document.createElement('button');
    x.className = 'ae-cats-close';
    x.setAttribute('aria-label', 'Close');
    x.innerHTML = '<img src="ic-close-gray2@3x.png" alt="">';
    x.onclick = ev => { ev.stopPropagation(); closeCats(); };
    list.append(x);
  }
  CATEGORIES.forEach((c, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<i>${icon(c.name)}</i><span></span>`;
    b.querySelector('span').textContent = isTablet() ? (LANDSCAPE[c.name] || c.name) : c.name;
    b.title = c.name;
    b.setAttribute('aria-label', c.name);
    b.style.animationDelay = `${i / 6 * 0.2}s`;
    if (c === category) b.className = 'on';
    b.onclick = ev => {
      if (c === category) { ev.stopPropagation(); closeCats(); return; }
      selectPage(c, pageOf(c));
    };
    list.append(b);
  });
};
addEventListener('click', e => { if (!e.target.closest('#ae-cats')) closeCats(); });
$('ae-full').onclick = toggleFullView;

// Fake scrollbar (AvatarEditorMain): a thin bar that shows while the items scroll,
// then fades out after 2 seconds of no scrolling
{
  const box = document.querySelector('.ae-content'), bar = document.createElement('div');
  bar.className = 'ae-scrollbar';
  box.parentNode.append(bar);
  let fadeTimer = 0;
  const update = () => {
    const h = box.clientHeight, total = box.scrollHeight;
    if (total <= h) { bar.hidden = true; return; }
    bar.hidden = false;
    const size = h / total * h;
    bar.style.height = `${size}px`;
    bar.style.top = `${box.offsetTop + (h - size) * (box.scrollTop / (total - h))}px`;
  };
  box.addEventListener('scroll', () => {
    update();
    bar.classList.add('shown');
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => bar.classList.remove('shown'), 2000);
  }, { passive: true });
}


// ---------- Recent (AERecentAssets / AEAddRecentAsset): what you put on, newest first, up to 100 ----------
const MAX_RECENT_ASSETS = 100;
const recentKey = () => `rbx2018.aeRecent.${(getSession()?.username || '').toLowerCase()}`;
const recentIds = () => { try { return JSON.parse(localStorage.getItem(recentKey())) || []; } catch { return []; } };
function addRecent(id) {
  const list = [id, ...recentIds().filter(x => x !== id)].slice(0, MAX_RECENT_ASSETS);
  localStorage.setItem(recentKey(), JSON.stringify(list));
}
const CLOTHING = new Set(['T-Shirt', 'Hat', 'Hair', 'Face Accessory', 'Neck Accessory', 'Shoulder Accessory', 'Front Accessory', 'Back Accessory', 'Waist Accessory', 'Gear']);
const BODY = new Set(['Head', 'Torso', 'Right Arm', 'Left Arm', 'Right Leg', 'Left Leg']);
// What a recent id is: an outfit, an uploaded shirt, a face or a catalog item, and which Recent tabs show it
function recentEntry(id) {
  const { assets, bundles } = catalogData();
  if (id.startsWith('bundle:')) {
    const b = bundles.find(x => `bundle:${x.id}` === id);
    return b && { group: 'outfit', name: b.name, img: bundleThumb(b), on: outfitOn(b), toggle: () => toggleOutfit(b), kind: 'outfit' };
  }
  if (id.startsWith('shirt:') || id.startsWith('pants:')) {
    const pants = id.startsWith('pants:');
    return { group: 'clothing', name: pants ? 'Pants' : 'Shirt', img: pants ? 'ic-pants-on@2x.png' : 'ic-tshirt@2x.png', shirt: id.slice(6), pants, on: worn().includes(id), toggle: () => toggleShirt(id), kind: 'shirt' };
  }
  const face = FACES.find(f => f.id === id);
  if (face) return { group: 'body', name: face.name, img: face.img, on: (getSession()?.face || 'smile') === id, toggle: () => { setFace(id); renderPage(); }, kind: 'face' };
  const a = assets[id];
  if (!a) return null;
  return { group: CLOTHING.has(a.type) ? 'clothing' : BODY.has(a.type) ? 'body' : a.anim ? 'animation' : 'other', name: a.name, img: assetThumb(id), on: worn().includes(id), toggle: () => toggleAsset(id), kind: 'asset' };
}
const RECENT_GROUP = { 'Recent Clothing': 'clothing', 'Recent Body': 'body', 'Recent Animation': 'animation', 'Recent Outfits': 'outfit' };
function recentGrid(p) {
  const want = RECENT_GROUP[p.name];
  const owned = new Set(ownedIds());
  const entries = recentIds()
    .filter(id => owned.has(id) || hasItem(id) || FACES.some(f => f.id === id && f.owned)) // AERevokeAsset: gone from the inventory, gone from Recent
    .map(id => [id, recentEntry(id)])
    .filter(([, e]) => e && (!want ? e.group !== 'outfit' : e.group === want));
  if (!entries.length) {
    const msg = document.createElement('p');
    msg.className = 'ae-empty';
    msg.textContent = "You don't have any recent items.";
    return msg;
  }
  const grid = document.createElement('div');
  grid.className = 'ae-items';
  for (const [id, e] of entries) {
    const card = itemCard(e.name, e.img, e.on, e.toggle, { id, kind: e.kind });
    if (e.shirt) (e.pants ? pantsThumb : shirtThumb)(e.shirt).then(src => { card.querySelector('img').src = src; });
    grid.append(card);
  }
  return grid;
}

// ---------- Hats column (AEHatsColumn / AEHatSlot): on the Hats page, your 3 hat slots over the room ----------
const NUMBER_OF_ALLOWED_HATS = 3;
const hatsBox = document.createElement('div');
hatsBox.className = 'ae-hats';
for (let i = 0; i < NUMBER_OF_ALLOWED_HATS; i++) {
  const slot = document.createElement('button');
  slot.className = 'ae-hat';
  slot.innerHTML = '<img class="ae-hat-pic" alt=""><img class="ae-hat-fade" src="ic-hat.png" alt="">';
  slot.onclick = () => { if (slot.dataset.id) toggleAsset(slot.dataset.id); };
  longPress(slot, () => {
    const id = slot.dataset.id, a = id && catalogData()?.assets[id];
    if (a) openOptions({ id, kind: 'asset', name: a.name, img: assetThumb(id), on: true, toggle: () => toggleAsset(id) });
  });
  hatsBox.append(slot);
}
$('ae-view').append(hatsBox);
function syncHats() {
  const show = page.name === 'Hats' && !fullView && !!catalogData();
  hatsBox.classList.toggle('shown', show);
  if (!catalogData()) return;
  const hats = worn().filter(id => catalogData().assets[id]?.type === 'Hat');
  [...hatsBox.children].forEach((slot, i) => {
    const id = hats[i] || '', had = slot.dataset.id || '';
    if (id === had) return;
    slot.dataset.id = id;
    slot.classList.toggle('filled', !!id);
    if (id) slot.querySelector(".ae-hat-pic").src = assetThumb(id);
    // A hat dropping in bounces its slot (later slots a little later); taking one off shakes it
    slot.classList.remove('drop', 'shake');
    void slot.offsetWidth;
    if (!had && !hats.length) return;
    slot.style.animationDelay = id ? `${i / (NUMBER_OF_ALLOWED_HATS - 1) * 0.25}s` : '0s';
    slot.classList.add(id ? 'drop' : 'shake');
  });
}

// ---------- Warning widget (AEWarningWidget / AECheckForWarning) ----------
// A dark pill grows from the middle of the room, its icon spinning in; hidden in full view
const warnBox = document.createElement('div');
warnBox.className = 'ae-warning';
warnBox.innerHTML = '<span class="ae-warn-icon">!</span><span class="ae-warn-text"></span>';
$('ae-view').append(warnBox);
let warning = '';
function checkForWarning() {
  const next = page.type === 'scale' && avatarType() === 'R6' ? 'Scaling only works for R15 avatars' : '';
  if (next && next !== warning) {
    warnBox.querySelector('.ae-warn-text').textContent = next;
    warnBox.classList.remove('open'); void warnBox.offsetWidth;
    warnBox.classList.add('open');
  } else if (!next) warnBox.classList.remove('open');
  warning = next;
  warnBox.classList.toggle('hidden-full', fullView);
}

// ---------- Asset options menu + details window (LongPressMenu / AEAssetOptionsMenu / AEAssetDetailsWindow) ----------
const optBox = document.createElement('div');
optBox.className = 'ae-opts';
optBox.hidden = true;
optBox.innerHTML = '<div class="ae-opts-menu"><div class="ae-opts-title"></div><button class="ae-opt-wear"></button><button class="ae-opt-details">View details</button><button class="ae-opt-cancel">Cancel</button></div>' +
  '<div class="ae-details"><img alt=""><div class="ae-details-info"><b></b><span class="ae-details-by"></span><span class="ae-details-type"></span></div><p></p><button class="ae-opt-cancel">Close</button></div>';
$('page-avatar').append(optBox);
const closeOptions = () => { optBox.hidden = true; optBox.className = 'ae-opts'; };
optBox.onclick = e => { if (e.target === optBox || e.target.classList.contains('ae-opt-cancel')) closeOptions(); };
function openOptions(o) {
  optBox.className = 'ae-opts menu';
  optBox.hidden = false;
  optBox.querySelector('.ae-opts-title').textContent = o.name;
  const wearBtn = optBox.querySelector('.ae-opt-wear');
  wearBtn.textContent = o.on ? 'Take Off' : 'Wear';
  wearBtn.onclick = () => { closeOptions(); o.toggle(); };
  // Faces can't be taken off, only swapped for another
  wearBtn.hidden = o.kind === 'face' && o.on;
  optBox.querySelector('.ae-opt-details').onclick = () => showDetails(o);
}
function showDetails(o) {
  const d = optBox.querySelector('.ae-details');
  d.querySelector('img').src = o.img;
  d.querySelector('b').textContent = o.name;
  d.querySelector('.ae-details-by').textContent = 'By Korone';
  const { assets, bundles } = catalogData() || { assets: {}, bundles: [] };
  const bundle = o.kind === 'outfit' ? bundles.find(b => `bundle:${b.id}` === o.id) : bundles.find(b => b.items.includes(o.id));
  d.querySelector('.ae-details-type').textContent = o.kind === 'outfit' ? 'Outfit' : o.kind === 'shirt' ? (o.id?.startsWith('pants:') ? 'Pants' : 'Shirt') : o.kind === 'face' ? 'Face' : assets[o.id]?.type || '';
  d.querySelector('p').textContent = bundle?.description || '';
  optBox.className = 'ae-opts details';
}
