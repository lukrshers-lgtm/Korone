// Game detail More button (GameDetailMoreButton + GameDetailMoreContextualMenu) and the
// Share Game to Chat page it leads to (GameShareView / AppPage.ShareGameToChat).
import { api } from './session.js';
import { avatarImage } from './js/avatar.js';

const $ = id => document.getElementById(id);
const SCREEN_WIDTH_THRESHOLD = 600, MENU_WIDTH = 300, MENU_POP_UP_OFFSET = 15;

// The message a shared game becomes; chat.js turns it back into a game card
export const shareText = g => `Let's play ${g.title}! #/games/${g.id}`;
export const sharedGameId = body => body.match(/#\/games\/(\w+)$/)?.[1] || null;
let lookup = () => null;
export const setGameLookup = fn => { lookup = fn; };
export const findGame = id => lookup(id);
// Conversation list / stream preview of a message
export const previewText = body => {
  const g = sharedGameId(body) && findGame(sharedGameId(body));
  return g ? `Shared a game: ${g.title}` : body;
};

// ---------- More menu: Favorite (checked when favorited) and Invite Friends ----------
let menuGame = null;
export function setMenuGame(g) { menuGame = g; }

function closeMenu() {
  $('gd-menu').hidden = true;
  $('gd-more').disabled = false;
}

$('gd-more').onclick = e => {
  e.stopPropagation();
  if (!menuGame) return;
  const g = menuGame, fav = $('gd-fav').classList.contains('on');
  const box = $('gd-menu').firstElementChild;
  box.innerHTML = '';
  const item = (icon, text, checked, onclick) => {
    const b = document.createElement('button');
    b.className = 'ctx-item' + (checked ? ' on' : '');
    b.innerHTML = `<img src="${icon}" alt=""><span></span>`;
    b.querySelector('span').textContent = text;
    b.onclick = () => { closeMenu(); onclick(); };
    box.append(b);
  };
  item(fav ? 'ic-favorite-filled.png' : 'ic-star.png', 'Favorite', fav, () => $('gd-fav').click());
  item('img/more/friends.png', 'Invite Friends', false, () => { location.hash = `#/games/${g.id}/share`; });

  // Narrow screens: as wide as the page. Wider: 300px, centered on the button but kept inside the
  // page's left padding, popping up 15px above it.
  const btn = $('gd-more').getBoundingClientRect(), pad = 12, w = innerWidth;
  $('gd-menu').hidden = false;
  $('gd-more').disabled = true;
  if (w < SCREEN_WIDTH_THRESHOLD) {
    Object.assign(box.style, { left: `${pad}px`, width: `${w - pad * 2}px` });
  } else {
    const left = Math.max(pad, Math.min(w - MENU_WIDTH - pad, btn.left + btn.width / 2 - MENU_WIDTH / 2));
    Object.assign(box.style, { left: `${left}px`, width: `${MENU_WIDTH}px` });
  }
  box.style.top = `${btn.top - MENU_POP_UP_OFFSET - box.offsetHeight}px`;
};
$('gd-menu').onclick = e => { if (e.target === $('gd-menu')) closeMenu(); };
addEventListener('hashchange', closeMenu);

// ---------- Share Game to Chat: your conversations, each with a Share button ----------
let shareSeq = 0;
export async function showShare(g) {
  const mine = ++shareSeq;
  $('share-thumb').src = g.thumb;
  $('share-title').textContent = g.title;
  $('share-by').textContent = `By ${g.by}`;
  const list = $('share-list');
  list.innerHTML = '<p class="share-none">Loading…</p>';
  const r = await api('/api/chats').catch(() => null);
  if (mine !== shareSeq) return;
  list.innerHTML = '';
  if (!r?.chats?.length) {
    list.innerHTML = '<p class="share-none">No conversations yet. Start one in Chat first.</p>';
    return;
  }
  for (const c of r.chats) {
    const row = document.createElement('div');
    row.className = 'share-row';
    row.innerHTML = '<div class="headshot"><img alt=""></div><b></b><button class="btn blue">Share</button>';
    avatarImage('headshot', 96).then(u => { row.querySelector('img').src = u; }).catch(() => {});
    row.querySelector('b').textContent = c.username;
    const btn = row.querySelector('button');
    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = 'Sending…';
      const res = await api(`/api/chats/${encodeURIComponent(c.username)}`, { method: 'POST', body: JSON.stringify({ text: shareText(g) }) }).catch(() => null);
      const ok = res && !res.error;
      btn.textContent = ok ? 'Sent' : 'Share';
      btn.classList.toggle('sent', ok);
      btn.disabled = ok;
    };
    list.append(row);
  }
}
