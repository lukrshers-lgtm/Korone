// Chat (ConversationHub): the conversation list beside the open conversation.
// Tapping a conversation routes to #/chat/<username>; "+" starts a chat with anyone by username.
import { api } from './session.js';
import { avatarImage } from './js/avatar.js';
import { detected, platform } from './platform.js';
import { loadingIndicator } from './loading-ui.js';
import { sharedGameId, findGame, previewText } from './game-share.js';
import { emojify } from './js/emoji.js';
import { openReport } from './report.js';
import { alertWindow, esc } from './robux.js';
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const $ = id => document.getElementById(id);
const LIST_POLL = 5000, CONVO_POLL = 2500;

let active = false, current = null, lastId = 0, listTimer = 0, convoTimer = 0, seq = 0;
// Message grouping: who sent the last bubble and when, and how the other person looks (their thumbnail)
let lastSender = null, lastAt = 0, otherLook = null, otherStatus = '';
const TIMESTAMP_GAP = 15 * 60 * 1000; // a ChatTimestamp between messages this far apart
const MAX_CHARACTER_LENGTH = 160; // ChatInputBar

function when(ts) {
  const d = new Date(ts), now = new Date();
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// Which device the person last played or browsed on
const DEVICE_ICONS = {
  pc: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1"/><path d="M9 20h6M12 16v4"/></svg>',
  mobile: '<svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></svg>',
  tablet: '<svg viewBox="0 0 24 24"><rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M11 18.5h2"/></svg>',
  console: '<svg viewBox="0 0 24 24"><path d="M7 7h10a4 4 0 0 1 4 4l1 6a2.5 2.5 0 0 1-4.4 1.8L15.5 16h-7l-2.1 2.8A2.5 2.5 0 0 1 2 17l1-6a4 4 0 0 1 4-4z"/><path d="M7.5 10v3M6 11.5h3"/></svg>',
};
const DEVICE_NAMES = { pc: 'PC', mobile: 'Mobile', tablet: 'Tablet', console: 'Xbox' };
function device(platform) {
  if (!DEVICE_ICONS[platform]) return '';
  return `<span class="device" title="On ${DEVICE_NAMES[platform]}">${DEVICE_ICONS[platform]}</span>`;
}

// Games people can be in, for "Playing ..." (same ids as the site's game list)
const GAME_TITLES = { baseplate: 'Baseplate' };

// inGame: the person is in a game right now (UserActiveGame), shown with the green in-game badge
// look: how that person looks (from the server); without one, your own avatar
const lookImage = look => (look ? avatarImage('headshot', 96, look.bodyColors, look.avatarType, look) : avatarImage('headshot', 96));
function headshot(inGame, look) {
  const h = document.createElement('div');
  h.className = 'headshot';
  const img = document.createElement('img');
  img.alt = '';
  lookImage(look).then(url => { img.src = url; }).catch(() => {});
  h.append(img);
  if (inGame) {
    const badge = document.createElement('img');
    badge.className = 'ingame';
    badge.src = 'ic-green-ingame@2x.png';
    badge.alt = '';
    badge.title = `Playing ${GAME_TITLES[inGame] || 'a game'}`;
    h.append(badge);
  }
  return h;
}

async function loadList() {
  const r = await api('/api/chats').catch(() => null);
  if (!active || !r?.chats) return;
  const list = $('convo-list');
  list.innerHTML = '';
  if (!r.chats.length) list.innerHTML = '<p class="convo-none">No conversations yet.</p>';
  for (const c of r.chats) {
    const a = document.createElement('a');
    a.className = 'convo-item' + (current && c.username.toLowerCase() === current.toLowerCase() ? ' on' : '');
    a.dataset.href = `#/chat/${encodeURIComponent(c.username)}`;
    a.append(headshot(c.inGame, c.look));
    const info = document.createElement('div');
    info.className = 'ci-info';
    info.innerHTML = `<div class="ci-top"><b></b>${device(c.platform)}<time></time></div><div class="ci-last"></div>`;
    info.querySelector('b').textContent = c.username;
    info.querySelector('time').textContent = when(c.at);
    info.querySelector('.ci-last').textContent = (c.fromMe ? 'You: ' : '') + previewText(c.last);
    a.append(info);
    list.append(a);
  }
}

// ChatTimestamp: a gray pill, the time (and the day when it isn't today)
function timestamp(ts) {
  const d = new Date(ts), today = d.toDateString() === new Date().toDateString();
  const t = document.createElement('div');
  t.className = 'chat-time';
  t.innerHTML = '<span></span>';
  t.firstChild.textContent = today ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return t;
}

function addMessages(msgs) {
  const box = $('convo-msgs');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  for (const m of msgs) {
    if (m.id <= lastId) continue;
    lastId = m.id;
    // ChatBubble: a run of messages from one person; the first has the tail (and, for them, their
    // thumbnail beside it); a timestamp starts a new run after a long gap
    const gap = !lastAt || m.at - lastAt > TIMESTAMP_GAP;
    if (gap) box.append(timestamp(m.at));
    const sender = m.fromMe ? 'me' : 'them', first = gap || sender !== lastSender;
    lastSender = sender; lastAt = m.at;
    const row = document.createElement('div');
    row.className = `msg-row ${sender}` + (first ? ' first' : '');
    if (!m.fromMe) {
      const th = document.createElement('div');
      th.className = 'msg-thumb';
      if (first) {
        const img = document.createElement('img');
        img.alt = '';
        lookImage(otherLook).then(u => { img.src = u; }).catch(() => {});
        th.append(img);
      }
      row.append(th);
    }
    const b = document.createElement('div');
    b.className = 'msg' + (m.fromMe ? ' me' : '') + (first ? ' tail' : '');
    row.append(b);
    const g = sharedGameId(m.body) && findGame(sharedGameId(m.body));
    if (g) {
      // SharedGameItem: a shared game shows as its card; tap to open the game
      b.classList.add('msg-game');
      b.innerHTML = '<a class="shared-game"><img alt=""><b></b><span>View Game</span></a>';
      b.querySelector('a').dataset.href = `#/games/${g.id}`;
      b.querySelector('img').src = g.thumb;
      b.querySelector('b').textContent = g.title;
    } else b.innerHTML = emojify(escHtml(m.body));
    b.title = new Date(m.at).toLocaleString();
    box.append(row);
  }
  if (atBottom || msgs.some(m => m.fromMe)) box.scrollTop = box.scrollHeight;
}

async function loadConvo() {
  if (!current) return;
  const mine = seq;
  const r = await api(`/api/chats/${encodeURIComponent(current)}?after=${lastId}`).catch(() => null);
  if (!active || mine !== seq || !r) return;
  if (r.error) {
    $('convo').classList.remove('open');
    $('convo-empty').textContent = r.error;
    return;
  }
  $('convo-msgs').querySelector('.loading-dots')?.remove();
  $('convo-name').textContent = r.username;
  otherLook = r.look || null;
  otherStatus = r.inGame ? `Playing ${GAME_TITLES[r.inGame] || 'a game'}` : r.platform ? `On ${DEVICE_NAMES[r.platform]}` : 'Offline';
  if (!$('convo-details').hidden) fillDetails();
  $('convo-device').innerHTML = device(r.platform) && `${device(r.platform)}${DEVICE_NAMES[r.platform]}`;
  if (r.inGame) $('convo-device').insertAdjacentHTML('beforeend',
    `<span class="in-game"><img src="gr-indicator-ingame@2x.png" alt="">Playing ${GAME_TITLES[r.inGame] || 'a game'}</span>`);
  addMessages(r.messages);
}

export function showChat(user) {
  active = true;
  syncChatInput();
  const changed = user !== current;
  current = user;
  $('page-chat').querySelector('.chat-app').classList.toggle('has-convo', !!user);
  $('convo').classList.toggle('open', !!user);
  if (changed) {
    seq++;
    lastId = 0;
    lastSender = null; lastAt = 0; otherLook = null;
    // ChatLoadingIndicator until the conversation arrives
    $('convo-msgs').replaceChildren(...(user ? [loadingIndicator()] : []));
    $('convo-name').textContent = user || '';
    $('convo-device').innerHTML = '';
    $('convo-empty').innerHTML = 'Pick a conversation, or start a new one with <b>+</b>';
    $('convo-input').value = '';
    closeDetails();
    closeAppMenu();
    otherStatus = '';
  }
  $('app-chat-gear').hidden = !user;
  clearInterval(listTimer); clearInterval(convoTimer);
  if (!$('convo-list').childElementCount) $('convo-list').replaceChildren(loadingIndicator());
  loadList();
  listTimer = setInterval(loadList, LIST_POLL);
  if (user) {
    loadConvo();
    convoTimer = setInterval(loadConvo, CONVO_POLL);
    if (detected === 'pc') $('convo-input').focus(); // no surprise keyboard on phones and tablets
  }
}

export function hideChat() {
  active = false;
  $('app-chat-gear').hidden = true;
  closeAppMenu();
  $('ru-dialog').hidden = true;
  clearInterval(listTimer); clearInterval(convoTimer);
}

// Create Chat
$('create-chat').onclick = () => {
  const f = $('new-chat');
  f.hidden = !f.hidden;
  if (!f.hidden) $('new-chat-user').focus();
};
$('new-chat').onsubmit = e => {
  e.preventDefault();
  const u = $('new-chat-user').value.trim();
  if (!u) return;
  $('new-chat-user').value = '';
  $('new-chat').hidden = true;
  location.hash = `#/chat/${encodeURIComponent(u)}`;
};

// Send
// ChatInputBar: 160 characters in the app; the send button lights up once there's text
const syncSend = () => $('convo-form').classList.toggle('ready', !!$('convo-input').value.trim());
$('convo-input').addEventListener('input', syncSend);
export function syncChatInput() {
  $('convo-input').maxLength = platform() === 'pc' ? 300 : MAX_CHARACTER_LENGTH;
  syncSend();
}
syncChatInput();
$('convo-form').onsubmit = async e => {
  e.preventDefault();
  const input = $('convo-input'), text = input.value.trim();
  if (!text || !current) return;
  input.value = '';
  syncSend();
  const r = await api(`/api/chats/${encodeURIComponent(current)}`, { method: 'POST', body: JSON.stringify({ text }) }).catch(() => null);
  if (!r || r.error) { input.value = text; return; }
  loadConvo();
  loadList();
};

// ---------- Chat Details (website): Members, "..." -> View Profile / Report -> Continue to report? ----------
function fillDetails() {
  $('cd-name').textContent = current || '';
  $('cd-status').textContent = otherStatus || 'Offline';
  lookImage(otherLook).then(u => { $('cd-thumb').src = u; }).catch(() => {});
}
function closeDetails() {
  $('convo-details').hidden = true;
  $('cd-menu').hidden = true;
  $('cd-confirm').hidden = true;
  $('convo-details-btn').classList.remove('on');
}
$('convo-details-btn').onclick = () => {
  if (!$('convo-details').hidden) { closeDetails(); return; }
  fillDetails();
  $('cd-add').querySelector('span').textContent = 'Add Friends';
  $('cd-add').disabled = false;
  $('convo-details').hidden = false;
  $('convo-details-btn').classList.add('on');
};
$('convo-details').querySelector('.cd-back').onclick = closeDetails;
$('cd-more').onclick = e => { e.stopPropagation(); $('cd-menu').hidden = !$('cd-menu').hidden; };
$('convo-details').addEventListener('click', e => { if (!e.target.closest('#cd-menu, #cd-more')) $('cd-menu').hidden = true; });
const viewProfile = () => { if (current) location.hash = `#/users/${encodeURIComponent(current)}/profile`; };
const reportUser = () => { if (current) openReport({ kind: 'user', target: current, from: 'chat' }); };
async function addFriend() {
  if (!current) return null;
  const r = await api('/api/friends', { method: 'POST', body: JSON.stringify({ username: current, action: 'add' }) }).catch(() => null);
  return r && !r.error ? (r.status === 'friends' ? `You are now friends with ${current}!` : `Friend request sent to ${current}.`) : r?.error || "Couldn't send a friend request.";
}
$('cd-add').onclick = async () => {
  const b = $('cd-add');
  b.disabled = true;
  b.querySelector('span').textContent = await addFriend();
};
$('cd-profile').onclick = viewProfile;
$('cd-report').onclick = () => { $('cd-menu').hidden = true; $('cd-confirm').hidden = false; };
$('cd-cancel').onclick = () => { $('cd-confirm').hidden = true; };
$('cd-go').onclick = reportUser;

// ---------- App: the gear in the title bar -> Add Friends / View Profile / Report Abuse -> Report User? ----------
function closeAppMenu() { $('app-chat-menu').hidden = true; }
$('app-chat-gear').onclick = e => { e.stopPropagation(); $('app-chat-menu').hidden = !$('app-chat-menu').hidden; };
addEventListener('click', e => { if (!e.target.closest('#app-chat-menu, #app-chat-gear')) closeAppMenu(); });
$('app-chat-menu').onclick = async e => {
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (!a) return;
  closeAppMenu();
  if (a === 'profile') viewProfile();
  if (a === 'report') $('ru-dialog').hidden = false;
  if (a === 'add') alertWindow({ title: 'Add Friends', html: esc(await addFriend()), confirm: 'OK', cancel: false });
};
$('ru-cancel').onclick = () => { $('ru-dialog').hidden = true; };
$('ru-dialog').onclick = e => { if (e.target.id === 'ru-dialog') $('ru-dialog').hidden = true; };
$('ru-ok').onclick = () => { $('ru-dialog').hidden = true; reportUser(); };
