// Admin accessory maker: import a Roblox accessory file (.rbxm / .rbxmx / .rbxl), or give a mesh and a
// texture (a Roblox asset id, or an uploaded .mesh / .obj and image). Pick its category and the attachment
// it hangs from, move / turn / resize it on a 3D R6 or R15 character, set its price and save it to the
// Catalog. Saved accessories are listed under it: change a price, edit, or delete.
import { api, getSession, setSession } from './session.js';
import { readRobloxTree } from './js/rbx/rbxm.js';
import { loadCatalog, catalogData, addAccessory, removeAccessory, ACCESSORY_TYPES } from './js/appearance.js';
import { setPrice } from './js/catalog.js';
import { createPreview } from './preview3d.js';

const $ = id => document.getElementById(id);
const DRAFT = 'acc:draft';

// Categories, the attachment each uses by default, and the others it could hang from
const CATEGORIES = {
  Hat: ['HatAttachment'], Hair: ['HairAttachment'], Face: ['FaceFrontAttachment', 'FaceCenterAttachment'],
  Neck: ['NeckAttachment'], Shoulder: ['RightShoulderAttachment', 'LeftShoulderAttachment', 'RightCollarAttachment', 'LeftCollarAttachment', 'NeckAttachment'],
  Front: ['BodyFrontAttachment'], Back: ['BodyBackAttachment'], Waist: ['WaistBackAttachment', 'WaistFrontAttachment', 'WaistCenterAttachment'],
};
const ALL_ATTACHMENTS = [...new Set(Object.values(CATEGORIES).flat())];
const categoryOf = att => Object.keys(CATEGORIES).find(c => CATEGORIES[c].includes(att)) || 'Hat';
const IDENTITY = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];

// The accessory being made
let draft = null, editing = null, preview = null, found = [];
function blank() {
  return { mesh: null, tex: null, fit: false, size: [1, 1, 1], scale: [1, 1, 1], offset: [0, 0, 0],
    attachment: ['HatAttachment', IDENTITY], adjust: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 } };
}
const err = m => { $('acc-err').textContent = m || ''; $('acc-err').className = 'hint'; };
const note = m => { $('acc-err').textContent = m || ''; $('acc-err').className = 'hint ok'; };

// Show the draft on the character (it lives in the catalog under acc:draft while you work)
function show() {
  const cat = catalogData();
  if (!cat) return;
  if (draft.mesh) cat.assets[DRAFT] = { name: $('acc-name').value || 'Accessory', type: ACCESSORY_TYPES[$('acc-cat').value], accessory: draft };
  else delete cat.assets[DRAFT];
  preview?.refresh();
}

// ---------- Move / turn / size sliders ----------
const MOVES = [
  ['pos', 0, 'Move X', -3, 3, .02], ['pos', 1, 'Move Y', -3, 3, .02], ['pos', 2, 'Move Z', -3, 3, .02],
  ['rot', 0, 'Turn X', -180, 180, 1], ['rot', 1, 'Turn Y', -180, 180, 1], ['rot', 2, 'Turn Z', -180, 180, 1],
  ['scale', null, 'Size', .1, 4, .02],
];
function buildMoves() {
  const box = $('acc-move');
  box.replaceChildren(...MOVES.map(([key, i, label, min, max, step]) => {
    const row = document.createElement('label');
    row.className = 'acc-slider';
    row.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}"><output></output>`;
    const input = row.querySelector('input'), out = row.querySelector('output');
    const get = () => (i == null ? draft.adjust.scale : draft.adjust[key][i]);
    row.sync = () => { input.value = get(); out.textContent = (+get()).toFixed(step < 1 ? 2 : 0); };
    input.oninput = () => {
      if (i == null) draft.adjust.scale = +input.value; else draft.adjust[key][i] = +input.value;
      out.textContent = (+input.value).toFixed(step < 1 ? 2 : 0);
      show();
    };
    // Double-click a slider to put it back
    input.ondblclick = () => { if (i == null) draft.adjust.scale = 1; else draft.adjust[key][i] = 0; row.sync(); show(); };
    return row;
  }));
}
const syncMoves = () => $('acc-move').querySelectorAll('.acc-slider').forEach(r => r.sync());

function syncAttachments(keep) {
  const cat = $('acc-cat').value, list = [...CATEGORIES[cat], ...ALL_ATTACHMENTS.filter(a => !CATEGORIES[cat].includes(a))];
  const att = $('acc-att');
  att.replaceChildren(...list.map(a => Object.assign(document.createElement('option'), { value: a, textContent: a.replace('Attachment', '') })));
  att.value = keep && list.includes(keep) ? keep : list[0];
  if (draft.attachment[0] !== att.value) draft.attachment = [att.value, IDENTITY];
}

function reset() {
  draft = blank(); editing = null; found = [];
  $('acc-form').reset();
  $('acc-found').hidden = true;
  $('acc-cat').value = 'Hat';
  syncAttachments();
  syncMoves();
  $('acc-save').textContent = 'Save';
  err('');
  show();
}

// ---------- Files and Roblox assets ----------
async function uploadFile(file, type) {
  const res = await fetch('/api/files', { method: 'POST', body: file, headers: { 'content-type': type, 'x-app-token': getSession()?.token || '' } });
  const r = await res.json().catch(() => ({}));
  if (!r.url) throw new Error(r.error || 'Upload failed.');
  return r.url;
}
async function robloxAsset(id) {
  const r = await api('/api/accessories/roblox-asset', { method: 'POST', body: JSON.stringify({ id }) });
  if (r.error) throw new Error(r.error);
  return r;
}
const assetId = v => /(\d{3,})(?!.*\d{3,})/.exec(String(v || ''))?.[1] || '';

async function loadMeshId() {
  const id = assetId($('acc-mesh-id').value);
  if (!id) return err('Enter a Korone mesh id.');
  note('Getting the mesh from Korone…');
  try {
    const r = await robloxAsset(id);
    if (r.kind !== 'mesh') throw new Error(`Asset ${id} is an image, not a mesh.`);
    draft.mesh = r.url; note('Mesh loaded.'); show();
  } catch (e) { err(e.message); }
}
async function loadTexId() {
  const id = assetId($('acc-tex-id').value);
  if (!id) { draft.tex = null; show(); return; }
  note('Getting the texture from Korone…');
  try {
    const r = await robloxAsset(id);
    if (r.kind !== 'image') throw new Error(`Asset ${id} is a mesh, not an image.`);
    draft.tex = r.url; note('Texture loaded.'); show();
  } catch (e) { err(e.message); }
}

// ---------- Importing a Roblox file: every Accessory / Hat in it ----------
const prop = (n, ...names) => { for (const k of names) if (n.props[k] !== undefined) return n.props[k]; };
function accessoriesIn(roots) {
  const out = [];
  const walk = n => {
    if (n.className === 'Accessory' || n.className === 'Hat' || n.className === 'Accoutrement') {
      const handle = n.children.find(c => (c.props.Name ?? c.props.name) === 'Handle') || n.children.find(c => /Part$/.test(c.className));
      if (handle) {
        const mesh = handle.children.find(c => c.className === 'SpecialMesh' || c.className === 'FileMesh');
        const att = handle.children.find(c => c.className === 'Attachment');
        const size = prop(handle, 'size', 'Size')?.v3 || [1, 1, 1];
        const a = {
          name: prop(n, 'Name') || 'Accessory',
          meshId: assetId(mesh ? prop(mesh, 'MeshId', 'MeshID') : prop(handle, 'MeshId', 'MeshID', 'MeshContent')),
          texId: assetId(mesh ? prop(mesh, 'TextureId', 'TextureID') : prop(handle, 'TextureID', 'TextureId', 'TextureContent')),
          fit: !mesh, size,
          scale: mesh ? prop(mesh, 'Scale')?.v3 || [1, 1, 1] : [1, 1, 1],
          offset: mesh ? prop(mesh, 'Offset')?.v3 || [0, 0, 0] : [0, 0, 0],
        };
        // A new-style Accessory: the Handle's Attachment names the character attachment it matches.
        // An old Hat: its AttachmentPoint is where the Handle sits under the hat attachment.
        if (att) a.attachment = [prop(att, 'Name') || 'HatAttachment', prop(att, 'CFrame')?.cf || IDENTITY];
        else a.attachment = ['HatAttachment', prop(n, 'AttachmentPoint')?.cf || IDENTITY];
        out.push(a);
      }
    }
    n.children.forEach(walk);
  };
  roots.forEach(walk);
  return out;
}

async function useFound(a) {
  draft = { ...blank(), fit: a.fit, size: a.size, scale: a.scale, offset: a.offset, attachment: a.attachment };
  $('acc-name').value = a.name.slice(0, 50);
  $('acc-mesh-id').value = a.meshId;
  $('acc-tex-id').value = a.texId;
  const cat = categoryOf(a.attachment[0]);
  $('acc-cat').value = cat;
  syncAttachments(a.attachment[0]);
  draft.attachment = a.attachment;
  syncMoves();
  if (!a.meshId) { err('This accessory has no mesh id; upload its mesh (.mesh or .obj).'); show(); return; }
  await loadMeshId();
  if (a.texId) await loadTexId();
}

// ---------- Saved accessories ----------
function renderList() {
  const cat = catalogData();
  const list = Object.entries(cat?.assets || {}).filter(([id, a]) => id.startsWith('acc:') && id !== DRAFT && a.custom);
  $('acc-list').replaceChildren(...list.map(([id, a]) => {
    const row = document.createElement('div');
    row.className = 'acc-item';
    row.innerHTML = '<img alt=""><div class="acc-item-info"><b></b><span></span></div>' +
      '<form class="cl-reprice"><label><img src="img/robux/green.png" alt="R$"><input type="number" min="0" max="1000000" step="1" aria-label="Price"></label><button type="submit">Save</button></form>' +
      '<button type="button" class="btn gray acc-edit">Edit</button><button type="button" class="btn gray acc-del">Delete</button>';
    row.querySelector('img').src = a.thumb || 'ic-hat.png';
    row.querySelector('b').textContent = a.name;
    row.querySelector('span').textContent = a.type;
    const form = row.querySelector('form'), input = form.querySelector('input'), save = form.querySelector('button');
    input.value = a.price || 0;
    input.oninput = () => { save.textContent = 'Save'; };
    form.onsubmit = async e => {
      e.preventDefault();
      const price = Math.floor(Number(input.value));
      const r = await api(`/api/accessories/${id.slice(4)}`, { method: 'POST', body: JSON.stringify({ price }) }).catch(() => ({ error: 'Error' }));
      if (r.error) { save.textContent = 'Error'; save.title = r.error; return; }
      a.price = r.accessory.price; setPrice(id, a.price);
      save.textContent = 'Saved';
    };
    row.querySelector('.acc-edit').onclick = () => edit(id, a);
    row.querySelector('.acc-del').onclick = async () => {
      if (!confirm(`Delete ${a.name}? Nobody will be able to buy or wear it.`)) return;
      const r = await api(`/api/accessories/${id.slice(4)}`, { method: 'DELETE' }).catch(() => ({}));
      if (r.ok) { removeAccessory(id.slice(4)); renderList(); }
    };
    return row;
  }));
}

function edit(id, a) {
  editing = id.slice(4);
  draft = JSON.parse(JSON.stringify({ ...blank(), ...a.accessory }));
  draft.adjust = { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1, ...draft.adjust };
  $('acc-name').value = a.name;
  $('acc-price').value = a.price || 0;
  $('acc-mesh-id').value = ''; $('acc-tex-id').value = '';
  const cat = Object.keys(ACCESSORY_TYPES).find(k => ACCESSORY_TYPES[k] === a.type) || 'Hat';
  $('acc-cat').value = cat;
  syncAttachments(draft.attachment[0]);
  draft.attachment = a.accessory.attachment;
  syncMoves();
  $('acc-save').textContent = 'Save Changes';
  note(`Editing ${a.name}.`);
  show();
  $('acc-maker').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Setup ----------
let ready = false;
export async function showAccessoryMaker() {
  await loadCatalog().catch(() => {});
  if (!ready) {
    ready = true;
    $('acc-cat').replaceChildren(...Object.keys(CATEGORIES).map(c => Object.assign(document.createElement('option'), { value: c, textContent: c })));
    draft = blank();
    buildMoves();
    syncAttachments();
    syncMoves();
    preview = createPreview($('acc-view'), () => (draft?.mesh ? [DRAFT] : []));
    preview.focus('head');

    $('acc-cat').onchange = () => {
      syncAttachments();
      const c = $('acc-cat').value;
      preview.focus(c === 'Waist' || c === 'Back' || c === 'Front' || c === 'Shoulder' ? 'body' : 'head');
      show();
    };
    $('acc-att').onchange = () => { draft.attachment = [$('acc-att').value, IDENTITY]; show(); };
    $('acc-name').oninput = show;
    $('acc-mesh-load').onclick = loadMeshId;
    $('acc-tex-load').onclick = loadTexId;
    $('acc-mesh-id').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); loadMeshId(); } };
    $('acc-tex-id').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); loadTexId(); } };
    $('acc-mesh-file').onchange = async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      note('Uploading the mesh…');
      try { draft.mesh = await uploadFile(f, 'application/octet-stream'); note('Mesh uploaded.'); show(); } catch (x) { err(x.message); }
    };
    $('acc-tex-file').onchange = async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      note('Uploading the texture…');
      try { draft.tex = await uploadFile(f, f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'); note('Texture uploaded.'); show(); } catch (x) { err(x.message); }
    };
    $('acc-file').onchange = async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      err('');
      try {
        found = accessoriesIn(await readRobloxTree(await f.arrayBuffer()));
      } catch { return err("That file couldn't be read."); }
      if (!found.length) return err('No accessories (Accessory or Hat) in that file.');
      const sel = $('acc-found');
      sel.replaceChildren(...found.map((a, i) => Object.assign(document.createElement('option'), { value: i, textContent: `${a.name}${a.meshId ? '' : ' (no mesh)'}` })));
      sel.hidden = found.length < 2;
      sel.onchange = () => useFound(found[+sel.value]);
      useFound(found[0]);
    };
    $('acc-reset').onclick = reset;
    $('acc-form').onsubmit = async e => {
      e.preventDefault();
      if (!draft.mesh) return err('Load or upload a mesh first.');
      const name = $('acc-name').value.trim();
      if (!name) return err('Give the accessory a name.');
      const price = Math.floor(Number($('acc-price').value));
      if (!(price >= 0)) return err('Enter a price.');
      const btn = $('acc-save');
      btn.disabled = true;
      note('Saving…');
      try {
        // The thumbnail: the 3D view from the front
        const png = await (await fetch(preview.snapshot(256))).blob();
        const thumb = await uploadFile(png, 'image/png').catch(() => null);
        const body = { name, category: $('acc-cat').value, price, accessory: draft, thumb };
        const r = await api(editing ? `/api/accessories/${editing}` : '/api/accessories', { method: 'POST', body: JSON.stringify(body) });
        if (r.error) throw new Error(r.error);
        addAccessory(r.accessory);
        setPrice(`acc:${r.accessory.id}`, r.accessory.price);
        if (r.inventory) setSession({ ...getSession(), inventory: r.inventory });
        reset();
        note(`Saved ${r.accessory.name} (R$ ${r.accessory.price}). It's in the Catalog now.`);
        renderList();
      } catch (x) { err(x.message || 'Something went wrong.'); }
      btn.disabled = false;
    };
  }
  renderList();
  preview?.refresh();
}
