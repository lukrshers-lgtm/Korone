// Friends (LuaApp HomePage friends carousel / UserCarouselEntry / AddFriendsButton, and the friends page):
// friends sorted by presence (in game, online, offline, then by name), friend requests to accept or
// ignore, adding someone by username, and joining a friend's game server.
import { api, getSession } from './session.js';
import { avatarImage } from './js/avatar.js';
import { findGame } from './game-share.js';
import { openGame } from './play.js';

const $ = id => document.getElementById(id);
const CACHE_MS = 15000;
const PRESENCE_WEIGHT = { ingame: 3, online: 2, offline: 0 }; // sortFriendsByPresence
const DOTS = { ingame: 'img/friends/dot-ingame.png', online: 'img/friends/dot-online.png' };

let data = null, loadedAt = 0, loading = null;

export function loadFriends(force = false) {
  if (!force && data && Date.now() - loadedAt < CACHE_MS) return Promise.resolve(data);
  return loading ||= api('/api/friends').then(r => {
    loading = null;
    if (!r.friends) throw new Error(r.error || 'Failed');
    r.friends.sort((a, b) => (PRESENCE_WEIGHT[b.presence] - PRESENCE_WEIGHT[a.presence]) || a.username.toLowerCase().localeCompare(b.username.toLowerCase()));
    data = r; loadedAt = Date.now();
    return r;
  }, e => { loading = null; throw e; });
}

async function friendAction(username, action) {
  const r = await api('/api/friends', { method: 'POST', body: JSON.stringify({ username, action }) }).catch(() => ({ error: "Couldn't reach the server." }));
  data = null;
  return r;
}

const gameTitle = id => findGame(id)?.title || 'a game';
const playUrl = f => {
  const params = new URLSearchParams();
  if (/^p\d+$/.test(f.inGame)) params.set('place', f.inGame.slice(1));
  if (f.server) params.set('server', f.server);
  const q = params.toString();
  return `./?play=1${q ? `&${q}` : ''}`;
};
const presenceText = f => (f.presence === 'ingame' ? gameTitle(f.inGame) : f.presence === 'online' ? 'Online' : 'Offline');

// Round headshot under the 84px avatar mask, with the presence dot in the corner
// kind 'full': the PC website's square full-body thumbnail
function thumb(person, size, kind = 'headshot') {
  const t = document.createElement('div');
  t.className = 'fr-thumb' + (kind === 'full' ? ' full' : '');
  t.style.setProperty('--size', `${size}px`);
  const img = document.createElement('img');
  img.alt = '';
  const look = person.look;
  (look ? avatarImage(kind, 150, look.bodyColors, look.avatarType, look) : avatarImage(kind, 150, null, 'R6', {}))
    .then(url => { img.src = url; }).catch(() => {});
  t.append(img);
  if (DOTS[person.presence]) t.insertAdjacentHTML('beforeend', `<span class="fr-dot"><img src="${DOTS[person.presence]}" alt=""></span>`);
  return t;
}

// ---------- Contextual menu for a friend: Join Game, Chat ----------
const sheet = document.createElement('div');
sheet.className = 'fr-sheet';
sheet.hidden = true;
document.body.append(sheet);
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.hidden = true; });
addEventListener('hashchange', () => { sheet.hidden = true; });

function openMenu(f) {
  sheet.innerHTML = '<div class="fr-sheet-box"><div class="fr-sheet-head"></div><div class="fr-sheet-actions"></div></div>';
  const head = sheet.querySelector('.fr-sheet-head');
  head.append(thumb(f, 44));
  head.insertAdjacentHTML('beforeend', '<div class="fr-sheet-who"><b></b><span></span></div>');
  head.querySelector('.fr-sheet-who b').textContent = f.username;
  head.querySelector('.fr-sheet-who span').textContent = presenceText(f);
  const actions = sheet.querySelector('.fr-sheet-actions');
  const add = (label, icon, fn, cls = '') => {
    const b = document.createElement('button');
    b.className = cls;
    b.innerHTML = `<img src="${icon}" alt=""><span></span>`;
    b.querySelector('span').textContent = label;
    b.onclick = () => { sheet.hidden = true; fn(); };
    actions.append(b);
  };
  if (f.presence === 'ingame') add('Join Game', 'img/friends/dot-ingame.png', () => { openGame(playUrl(f)); }, 'join');
  add('Chat', 'img/friends/chat.png', () => { location.hash = `#/chat/${encodeURIComponent(f.username)}`; });
  const follows = (data?.following || []).some(n => n.toLowerCase() === f.username.toLowerCase());
  add(follows ? 'Unfollow' : 'Follow', 'img/friends/details.png', async () => {
    const r = await api('/api/follow', { method: 'POST', body: JSON.stringify({ username: f.username, follow: !follows }) }).catch(() => null);
    data = null;
  });
  if (f.presence === 'ingame') add('View Game', 'img/friends/details.png', () => { location.hash = `#/games/${f.inGame}`; });
  sheet.hidden = false;
}

// ---------- Home: "Friends (N)" carousel, Add Friends first ----------
export function renderHomeFriends() {
  const sec = $('home-friends-sec');
  if (!sec) return;
  loadFriends().then(r => {
    $('home-friends-title').textContent = `Friends (${r.friends.length})`;
    const row = $('home-friends');
    row.innerHTML = '';
    // Add Friends first (with a divider), then a card per friend - the same row with or without friends
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'fr-add-card';
    add.setAttribute('aria-label', 'Add Friends');
    add.innerHTML = '<img src="img/friends/add.png" alt="">';
    add.onclick = () => { location.hash = '#/friends'; };
    row.append(add);
    for (const f of r.friends) row.append(friendCard(f));
    sec.hidden = false;
  }).catch(() => { sec.hidden = true; });
}

function friendCard(f) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'fr-card';
  b.append(thumb(f, 84));
  // UserCarouselEntry: just the name under the headshot; presence is the dot on the picture
  b.insertAdjacentHTML('beforeend', '<b></b>');
  b.querySelector('b').textContent = f.username;
  b.title = `${f.username} - ${presenceText(f)}`;
  b.onclick = () => openMenu(f);
  return b;
}

// ---------- Friends page ----------
// 2018 /users/<id>/friends: "<name>'s Friends" (yours: My Friends), Friends / Following / Followers tabs (yours
// also Requests), a bold "Friends (N)" with the (?) tooltip, then cards three across: round avatar, name, presence.
const isPC = () => true;
let tab = 'friends', viewing = null; // viewing: another user's name, null = you
const TIPS = {
  friends: 'Friends are established when two Korone users mutually agree to friendship.',
  following: 'People whose activity you have chosen to follow.',
  followers: 'People who have chosen to follow your activity.',
};
const TITLES = { friends: 'Friends', following: 'Following', followers: 'Followers', requests: 'Friend Requests' };
$('fr-tabs').onclick = e => {
  const t = e.target.closest('[data-ftab]')?.dataset.ftab;
  if (!t || t === tab) return;
  const base = viewing ? `#/users/${encodeURIComponent(viewing)}/friends` : '#/friends';
  history.replaceState(null, '', t === 'friends' ? base : `${base}/${t}`);
  tab = t; showFriends();
};
const head = (key, n) => {
  const h = document.createElement('div');
  h.className = 'fr-head';
  h.innerHTML = `<h2></h2>${TIPS[key] ? '<span class="fr-tip" tabindex="0" aria-label="Info"><i>?</i><span class="fr-tip-box"></span></span>' : ''}`;
  h.querySelector('h2').textContent = `${TITLES[key]} (${Number(n).toLocaleString()})`;
  if (TIPS[key]) h.querySelector('.fr-tip-box').textContent = TIPS[key];
  return h;
};
const pub = name => api(`/api/users/${encodeURIComponent(name)}/friends`);
let pubCache = null;
function followList(people, key) {
  const box = $('fr-follows');
  box.replaceChildren(head(key, people.length));
  if (!people.length) return;
  const rows = document.createElement('div');
  rows.className = 'fr-rows';
  for (const p of people) rows.append(personRow(p, presenceText(p), p.presence));
  box.append(rows);
}
export function showFriends(opts) {
  if (opts) { viewing = opts.user || null; tab = opts.tab || 'friends'; }
  const me = getSession()?.username;
  if (viewing && me && viewing.toLowerCase() === me.toLowerCase()) viewing = null;
  if (viewing && tab === 'requests') tab = 'friends';
  const page = $('page-friends'), list = $('fr-list'), reqs = $('fr-requests');
  page.classList.toggle('fr-other', !!viewing);
  page.querySelector('.page-title').textContent = viewing ? `${viewing}'s Friends` : 'My Friends';
  document.querySelectorAll('#fr-tabs [data-ftab]').forEach(b => b.classList.toggle('on', b.dataset.ftab === tab));
  const follows = tab === 'following' || tab === 'followers';
  $('fr-follows').hidden = !(follows || viewing);
  list.hidden = !!viewing || tab !== 'friends';
  reqs.hidden = !!viewing || follows;
  $('fr-add').hidden = !!viewing;
  $('fr-add-msg').hidden = !!viewing;
  const who = viewing || me;
  if (follows || viewing) {
    if (pubCache?.who !== who) $('fr-follows').innerHTML = '';
    const want = tab;
    pub(who).then(r => {
      if (want !== tab || !r.friends) return;
      pubCache = { who, r };
      followList(r[tab] || [], tab);
    }).catch(() => { $('fr-follows').innerHTML = '<p class="fr-msg">Couldn\'t load this list.</p>'; });
    return;
  }
  if (!data) list.innerHTML = '';
  loadFriends(true).then(r => {
    // Friend requests
    reqs.innerHTML = '';
    if (tab === 'requests') {
      reqs.append(head('requests', r.requests.length));
      const box = document.createElement('div');
      box.className = 'fr-rows';
      for (const q of r.requests) {
        const row = personRow(q, '');
        row.querySelector('.fr-actions').append(
          button('Accept', 'btn blue', async () => { await friendAction(q.username, 'accept'); showFriends(); }),
          button('Ignore', 'btn', async () => { await friendAction(q.username, 'decline'); showFriends(); }));
        box.append(row);
      }
      if (r.requests.length) reqs.append(box);
      if (r.sent.length) reqs.insertAdjacentHTML('beforeend', `<p class="fr-sent">Requests sent: ${r.sent.map(esc).join(', ')}</p>`);
      return;
    }
    // Friends
    list.replaceChildren(head('friends', r.friends.length));
    if (!r.friends.length) return;
    const box = document.createElement('div');
    box.className = 'fr-rows';
    for (const f of r.friends) {
      const row = personRow(f, presenceText(f), f.presence);
      const actions = row.querySelector('.fr-actions');
      if (f.presence === 'ingame') actions.append(button('Join', 'btn green', () => { openGame(playUrl(f)); }));
      actions.append(iconButton('img/friends/chat.png', 'Chat', () => { location.hash = `#/chat/${encodeURIComponent(f.username)}`; }));
      actions.append(iconButton('img/friends/FriendIcon@2x.png', 'Unfriend', async () => {
        if (!confirm(`Unfriend ${f.username}?`)) return;
        await friendAction(f.username, 'remove'); showFriends();
      }));
      box.append(row);
    }
    list.append(box);
  }).catch(() => { list.innerHTML = '<p class="fr-msg">Couldn\'t load your friends.</p>'; });
}

function personRow(p, sub, presence = '') {
  const row = document.createElement('div');
  row.className = 'fr-row';
  const pic = thumb({ look: p.look === undefined ? null : p.look }, 92, 'full');
  pic.classList.add('fr-round');
  row.append(pic);
  row.insertAdjacentHTML('beforeend', '<div class="fr-info"><b></b><span class="fr-sub"></span></div><div class="fr-actions"></div>');
  row.querySelector('b').textContent = p.username;
  const subEl = row.querySelector('.fr-sub');
  subEl.textContent = sub;
  if (presence) subEl.classList.add(presence);
  // The card opens their profile (buttons on it do their own thing)
  row.onclick = e => { if (!e.target.closest('.fr-actions')) location.hash = `#/users/${encodeURIComponent(p.username)}/profile`; };
  return row;
}
function button(label, cls, fn) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.textContent = label; b.onclick = fn;
  return b;
}
function iconButton(src, label, fn) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'fr-icon-btn'; b.title = label; b.setAttribute('aria-label', label);
  b.innerHTML = `<img src="${src}" alt="">`;
  b.onclick = fn;
  return b;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Add a friend by username (FriendSearchBox)
const form = $('fr-add');
if (form) form.onsubmit = async e => {
  e.preventDefault();
  const input = $('fr-add-input'), msg = $('fr-add-msg');
  const name = input.value.trim();
  if (!name) return;
  msg.className = 'hint';
  msg.textContent = 'Sending...';
  const r = await friendAction(name, 'add');
  if (r.error) { msg.className = 'hint'; msg.textContent = r.error; return; }
  msg.className = 'hint ok';
  msg.textContent = r.status === 'friends' ? `You are now friends with ${r.username || name}!` : `Friend request sent to ${r.username || name}.`;
  input.value = '';
  showFriends();
};

// Something arrived (a request, a new friend) or was answered from a notification: refresh what's shown
export function friendsChanged() {
  data = null;
  pubCache = null;
  if (!document.getElementById('page-friends')?.hidden) showFriends();
  if (!document.getElementById('page-home')?.hidden) renderHomeFriends();
}
