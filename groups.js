// Groups: your groups down the left (website) or as a list (app), search every group, make one
// (R$ 100, with an emblem), and a group's page: emblem, owner, members, rank, the shout, description,
// members and the wall. The website lays it out like roblox.com/my/groups; the app like the 2018 app.
import { api, getSession, setSession, pageLink } from './session.js';
import { avatarImage } from './js/avatar.js';
import { syncRobux, robuxTag } from './robux.js';
import { isApp } from './platform.js';
import { adLinkTo } from './ads.js';

const $ = id => document.getElementById(id);
const GROUP_COST = 100;
const EMBLEM = 150; // emblems are saved as 150x150 PNGs

const when = t => {
  const d = new Date(t);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} | ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const headshot = look => {
  const box = el('span', 'gr-head'), img = el('img');
  img.alt = '';
  box.append(img);
  avatarImage('headshot', 96, look?.bodyColors || null, look?.avatarType || 'R6', look || {}).then(u => { img.src = u; }).catch(() => {});
  return box;
};
const setBalance = n => { if (typeof n === 'number') { setSession({ ...getSession(), robux: n }); syncRobux(); } };

let mine = [], seq = 0;

async function loadMine() {
  const r = await api('/api/groups?mine=1').catch(() => ({}));
  if (r.groups) mine = r.groups;
  const list = $('gr-mine');
  list.replaceChildren(...mine.map(g => {
    const a = el('a', 'gr-mine-item');
    a.dataset.href = `#/groups/${g.id}`;
    a.dataset.group = g.id;
    const img = el('img');
    img.src = g.emblem || '';
    img.alt = '';
    a.append(img, el('span', null, g.name));
    return a;
  }));
  markMine();
  return mine;
}
const markMine = () => $('gr-mine').querySelectorAll('[data-group]').forEach(a => a.classList.toggle('on', a.dataset.group === String(current)));

let current = null;

// path: '' (the list / search), 'create', or a group id
export async function showGroups(path) {
  const mySeq = ++seq;
  current = /^\d+$/.test(path) ? +path : null;
  $('gr-controls').hidden = true;
  const body = $('gr-body');
  const loadedMine = loadMine();
  if (path === 'create') return showCreate(body);
  if (current) return showGroup(current, mySeq);
  // Website: open your first group, like My Groups; otherwise the list of groups to join
  const list = await loadedMine;
  if (mySeq !== seq) return;
  if (!isApp() && list.length) { location.replace(`#/groups/${list[0].id}`); return; }
  showList(body, mySeq);
}

// ---------- The list: your groups (app), then search results / the biggest groups ----------
function groupRow(g) {
  const a = el('a', 'gr-row');
  a.dataset.href = `#/groups/${g.id}`;
  const img = el('img');
  img.src = g.emblem || '';
  img.alt = '';
  const info = el('div', 'gr-row-info');
  info.append(el('b', null, g.name), el('span', null, `${g.members.toLocaleString()} Member${g.members === 1 ? '' : 's'}`));
  a.append(img, info);
  return a;
}
let query = '';
async function showList(body, mySeq) {
  body.innerHTML = '';
  if (isApp() && mine.length) {
    body.append(el('h2', 'gr-sec-title', 'My Groups'));
    const rows = el('div', 'gr-rows');
    rows.append(...mine.map(groupRow));
    body.append(rows);
  }
  const title = el('h2', 'gr-sec-title', query ? `Results for "${query}"` : 'Groups');
  const rows = el('div', 'gr-rows');
  rows.append(el('p', 'gr-empty', 'Loading…'));
  body.append(title, rows);
  const r = await api(`/api/groups?q=${encodeURIComponent(query)}`).catch(() => ({}));
  if (mySeq !== seq) return;
  if (!r.groups) { rows.replaceChildren(el('p', 'gr-empty', "Couldn't load groups.")); return; }
  if (!r.groups.length) rows.replaceChildren(el('p', 'gr-empty', query ? 'No groups found.' : 'No groups yet. Be the first to create one!'));
  else rows.replaceChildren(...r.groups.map(groupRow));
}
$('gr-search').onsubmit = e => {
  e.preventDefault();
  query = $('gr-search-input').value.trim();
  $('gr-search-input').blur();
  current = null;
  markMine();
  $('gr-controls').hidden = true;
  if (location.hash !== '#/groups') history.pushState(null, '', '#/groups');
  showList($('gr-body'), ++seq);
};

// ---------- Create a group ----------
function showCreate(body) {
  body.innerHTML = `<form class="gr-create" id="gr-create">
    <h1 class="gr-create-title">Create a Group</h1>
    <label class="gr-field"><span>Name</span><input id="grc-name" maxlength="50" autocomplete="off" spellcheck="false"></label>
    <label class="gr-field"><span>Description</span><textarea id="grc-desc" maxlength="1000" rows="5"></textarea></label>
    <div class="gr-field"><span>Emblem</span>
      <label class="gr-emblem-pick"><img id="grc-emblem" alt="" hidden><i>Choose Image</i><input type="file" id="grc-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
    </div>
    <div class="hint form-err" id="grc-err"></div>
    <button class="btn green gr-buy" type="submit">Purchase · ${robuxTag(GROUP_COST)}</button>
  </form>`;
  let blob = null;
  const errBox = $('grc-err');
  $('grc-file').onchange = async () => {
    const file = $('grc-file').files[0];
    $('grc-file').value = '';
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      // Center-crop to a square
      const s = Math.min(bmp.width, bmp.height);
      const c = Object.assign(document.createElement('canvas'), { width: EMBLEM, height: EMBLEM });
      c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, EMBLEM, EMBLEM);
      blob = await new Promise(r => c.toBlob(r, 'image/png'));
      $('grc-emblem').src = c.toDataURL();
      $('grc-emblem').hidden = false;
      errBox.textContent = '';
    } catch { errBox.textContent = "That image couldn't be opened."; }
  };
  $('gr-create').onsubmit = async e => {
    e.preventDefault();
    const name = $('grc-name').value.trim();
    if (!name) { errBox.textContent = 'Give your group a name.'; return; }
    if (!blob) { errBox.textContent = 'Choose an emblem image.'; return; }
    const btn = e.target.querySelector('.gr-buy');
    btn.disabled = true;
    const q = new URLSearchParams({ name, description: $('grc-desc').value });
    const r = await api(`/api/groups?${q}`, { method: 'POST', body: blob, headers: { 'content-type': 'image/png' } }).catch(() => ({ error: 'Something went wrong. Please try again.' }));
    btn.disabled = false;
    setBalance(r.robux);
    if (r.error) { errBox.textContent = r.error; return; }
    location.hash = `#/groups/${r.group.id}`;
  };
}

// ---------- A group's page ----------
async function showGroup(id, mySeq) {
  const body = $('gr-body');
  markMine();
  if (!body.querySelector(`[data-showing="${id}"]`)) body.innerHTML = '<p class="gr-empty">Loading…</p>';
  const r = await api(`/api/groups/${id}`).catch(() => ({}));
  if (mySeq !== seq) return;
  if (!r.group) { body.innerHTML = ''; body.append(el('p', 'gr-empty', r.error || "Couldn't load this group.")); return; }
  const g = r.group;
  const page = el('div', 'gr-page');
  page.dataset.showing = id;

  const emblem = el('img', 'gr-emblem');
  emblem.src = g.emblem || '';
  emblem.alt = '';
  const name = el('h1', 'gr-name', g.name);
  const ownerLink = () => { const a = el('a', 'gr-link', g.owner || ''); a.dataset.href = `#/chat/${encodeURIComponent(g.owner || '')}`; return a; };

  // About: the shout (owner can post a new one) and the description
  const about = el('div', 'gr-about');
  const shoutBox = el('div', 'gr-shout-wrap');
  if (g.shout) {
    const sh = el('div', 'gr-shout');
    const by = el('a', 'gr-link', g.shout.by || '');
    by.dataset.href = `#/chat/${encodeURIComponent(g.shout.by || '')}`;
    if (isApp()) {
      const txt = el('div', 'gr-shout-body');
      txt.append(by, el('p', null, g.shout.text), el('time', null, when(g.shout.at)));
      sh.append(headshot(g.shout.look), txt);
    } else {
      sh.append(el('p', 'gr-bubble', g.shout.text));
      const foot = el('div', 'gr-shout-foot');
      foot.append(by, el('time', null, when(g.shout.at)));
      sh.append(foot);
    }
    shoutBox.append(sh);
  }
  if (g.isOwner) {
    const f = el('form', 'gr-post gr-shout-form');
    f.innerHTML = '<input maxlength="255" placeholder="Enter your shout" autocomplete="off"><button class="btn blue" type="submit">Group Shout</button>';
    f.onsubmit = async e => {
      e.preventDefault();
      const text = f.querySelector('input').value;
      const res = await api(`/api/groups/${id}/shout`, { method: 'POST', body: JSON.stringify({ text }) }).catch(() => ({}));
      if (!res.error) showGroup(id, ++seq);
    };
    shoutBox.append(f);
  }
  const desc = el('p', 'gr-desc', g.description || 'No description.');

  // Members
  const members = el('div', 'gr-members');
  for (const m of r.members) {
    const a = el('a', 'gr-member');
    a.dataset.href = `#/chat/${encodeURIComponent(m.username)}`;
    a.append(headshot(m.look), el('b', null, m.username), el('span', null, m.rank));
    members.append(a);
  }

  // Wall
  const wall = el('div', 'gr-wall');
  if (g.rank) {
    const f = el('form', 'gr-post');
    f.innerHTML = '<input maxlength="500" placeholder="Say something..." autocomplete="off"><button class="btn blue" type="submit">Post</button><p class="gr-post-err" hidden></p>';
    f.onsubmit = async e => {
      e.preventDefault();
      const input = f.querySelector('input'), msg = f.querySelector('.gr-post-err');
      if (!input.value.trim()) return;
      f.querySelector('button').disabled = true;
      const res = await api(`/api/groups/${id}/wall`, { method: 'POST', body: JSON.stringify({ text: input.value }) }).catch(() => ({ error: 'Something went wrong.' }));
      f.querySelector('button').disabled = false;
      msg.hidden = !res.error;
      msg.textContent = res.error || '';
      if (!res.error) { tab = 'wall'; showGroup(id, ++seq); }
    };
    wall.append(f);
  }
  if (!r.wall.length) wall.append(el('p', 'gr-empty', 'Nobody has posted yet.'));
  for (const p of r.wall) {
    const post = el('div', 'gr-wall-post');
    const txt = el('div', 'gr-wall-body');
    const by = el('a', 'gr-link', p.username);
    by.dataset.href = `#/chat/${encodeURIComponent(p.username)}`;
    txt.append(by, el('p', null, p.text), el('time', null, when(p.at)));
    post.append(headshot(p.look), txt);
    if (p.canDelete) {
      const del = el('button', 'gr-del', 'Delete');
      del.type = 'button';
      del.onclick = async () => { await api(`/api/groups/${id}/wall/${p.id}`, { method: 'DELETE' }).catch(() => {}); tab = 'wall'; showGroup(id, ++seq); };
      post.append(del);
    }
    wall.append(post);
  }

  // Join / Leave (and Advertise on the website)
  const buttons = [];
  const act = async which => {
    const res = await api(`/api/groups/${id}/${which}`, { method: 'POST', body: '{}' }).catch(() => ({}));
    if (res.error) alert(res.error);
    loadMine();
    showGroup(id, ++seq);
  };
  if (!g.rank) { const b = el('button', 'btn green', 'Join Group'); b.onclick = () => act('join'); buttons.push(b); }
  else if (!g.isOwner) { const b = el('button', 'btn gray', 'Leave Group'); b.onclick = () => act('leave'); buttons.push(b); }
  {
    // Copy Link: a link that opens this group (the address bar shows websim's page, not the group)
    const b = el('button', 'btn gray', 'Copy Link');
    b.onclick = async () => {
      const url = pageLink(`#/groups/${id}`);
      try { await navigator.clipboard.writeText(url); b.textContent = 'Copied!'; setTimeout(() => { b.textContent = 'Copy Link'; }, 1200); }
      catch { prompt('Copy this link:', url); }
    };
    buttons.push(b);
  }
  if (g.rank && !isApp()) { const b = el('button', 'btn gray', 'Advertise Group'); b.onclick = () => { adLinkTo(`#/groups/${id}`); location.hash = '#/ads'; }; buttons.push(b); }

  // Tabs
  const tabs = isApp() ? [['about', 'About', about], ['members', 'Members', members], ['wall', 'Wall', wall]] : [['members', 'Members', members], ['wall', 'Wall', wall]];
  if (!tabs.some(t => t[0] === tab)) tab = tabs[0][0];
  const nav = el('nav', 'gr-tabs');
  const panels = el('div', 'gr-panels');
  const pick = t => {
    tab = t;
    nav.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    panels.querySelectorAll(':scope > div').forEach(p => { p.hidden = p.dataset.t !== t; });
  };
  for (const [t, label, panel] of tabs) {
    const b = el('button', null, label);
    b.type = 'button';
    b.dataset.t = t;
    b.onclick = () => pick(t);
    nav.append(b);
    panel.dataset.t = t;
    panels.append(panel);
  }

  if (isApp()) {
    // The app: name, By owner, the emblem, Rank | Members, then About / Members / Wall
    const by = el('div', 'gr-by', 'By ');
    by.append(ownerLink());
    const stats = el('div', 'gr-stats');
    stats.innerHTML = '<div><span>Rank</span><b></b></div><div><span>Members</span><b></b></div>';
    stats.querySelectorAll('b')[0].textContent = g.rank || 'Guest';
    stats.querySelectorAll('b')[1].textContent = g.members.toLocaleString();
    const head = el('div', 'gr-app-head');
    head.append(name, by, emblem, stats);
    if (buttons.length) { const row = el('div', 'gr-app-btns'); row.append(...buttons); head.append(row); }
    about.append(el('h3', 'gr-about-title', 'Shout'), shoutBox, el('h3', 'gr-about-title', 'Description'), desc);
    page.append(head, nav, panels);
  } else {
    // The website: emblem with Owned By / Members / My Rank, the name, description and shout beside it
    const left = el('div', 'gr-left');
    const meta = el('div', 'gr-meta');
    const owned = el('div', null, 'Owned By: ');
    owned.append(ownerLink());
    meta.append(owned, el('div', null, `Members: ${g.members.toLocaleString()}`));
    if (g.rank) { const rk = el('div', 'gr-rank', 'My Rank: '); rk.append(el('b', null, g.rank)); meta.append(rk); }
    left.append(emblem, meta);
    about.append(name, desc, shoutBox);
    const top = el('div', 'gr-top');
    top.append(left, about);
    page.append(top, nav, panels);
    $('gr-control-btns').replaceChildren(...buttons);
    $('gr-controls').hidden = !buttons.length;
  }
  body.replaceChildren(page);
  pick(tab);
}
let tab = null;
