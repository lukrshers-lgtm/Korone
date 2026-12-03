// My Feed (2018): post a status ("What are you up to?"), see yours and your friends' newest posts
// (round headshot, blue name, the quoted status, the date), then the welcome cards: Play Games,
// Customize Your Avatar, Make Friends. The app shows it at the bottom of Home; the website has a page.
import { api } from './session.js';
import { avatarImage } from './js/avatar.js';

const ICONS = {
  games: '<svg viewBox="0 0 48 32"><rect x="2" y="2" width="44" height="28" rx="9" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M13 11v10M8 16h10" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><circle cx="32" cy="13" r="2.6" fill="currentColor"/><circle cx="37" cy="19" r="2.6" fill="currentColor"/></svg>',
  avatar: '<svg viewBox="0 0 48 48"><circle cx="17" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M6 20h22M13 20v14M21 20v8l-5 14M8 44l5-10" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M42 6L26 34l-3 8 7-5L46 9z" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/></svg>',
  friends: '<svg viewBox="0 0 48 40"><circle cx="18" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M3 37c0-8 6.5-13 15-13s15 5 15 13z" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/><path d="M29 5.5a8 8 0 0 1 0 13M37 25c5 2 8 6 8 12h-6" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>',
};

const fmt = t => {
  const d = new Date(t);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} | ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};

function post(p) {
  const el = document.createElement('div');
  el.className = 'feed-post';
  el.innerHTML = '<span class="feed-head"><img alt=""></span><div class="feed-body"><a class="feed-name"></a><p class="feed-text"></p><time></time></div>';
  const img = el.querySelector('img');
  (p.look ? avatarImage('headshot', 96, p.look.bodyColors, p.look.avatarType, p.look) : avatarImage('headshot', 96, null, 'R6', {}))
    .then(u => { img.src = u; }).catch(() => {});
  el.querySelector('.feed-name').textContent = p.username;
  el.querySelector('.feed-name').dataset.href = p.mine ? '#/home' : `#/chat/${encodeURIComponent(p.username)}`;
  el.querySelector('.feed-text').textContent = `"${p.text}"`;
  el.querySelector('time').textContent = fmt(p.at);
  return el;
}

function card(kind, title, html, extra = '') {
  const el = document.createElement('div');
  el.className = `feed-card ${kind}`;
  el.innerHTML = `<i class="feed-ic">${ICONS[kind]}</i><div><h3>${title}</h3><p>${html}</p>${extra}</div>`;
  return el;
}
const welcomeCards = () => [
  card('games', 'Play Games', 'Nearly all Korone games are built by players like you. Here are some of our favorites:',
    '<a class="feed-game" data-href="#/games"><img src="img/thumb-baseplate.jpg" alt=""></a>'),
  card('avatar', 'Customize Your Avatar', 'Visit the <a data-href="#/avatar">Avatar Page</a> to customize your avatar. Get new clothing in the <a data-href="#/catalog">catalog</a>',
    `<div class="feed-avatars">${[311, 292, 288, 276].map(id => `<img src="img/bundles/bundle-${id}.png" alt="">`).join('')}</div>`),
  card('friends', 'Make Friends', 'Meet other players in-game and send them a friend request. If you miss your opportunity you can always send a request later by <a data-href="#/friends">searching</a> for their profile.'),
];

// Fills box with the status form, the posts and the welcome cards
let lastPosts = null;
export function renderFeed(box) {
  box.innerHTML = '';
  const form = document.createElement('form');
  form.className = 'feed-form';
  form.innerHTML = '<input maxlength="254" placeholder="What are you up to?" autocomplete="off"><button class="btn blue" type="submit">Post</button><p class="feed-err" hidden></p>';
  const list = document.createElement('div');
  list.className = 'feed-list';
  const cards = document.createElement('div');
  cards.className = 'feed-cards';
  cards.append(...welcomeCards());
  box.append(form, list, cards);
  const show = r => {
    if (r.posts) { lastPosts = r.posts; list.replaceChildren(...r.posts.map(post)); }
  };
  if (lastPosts) show({ posts: lastPosts });
  form.onsubmit = async e => {
    e.preventDefault();
    const input = form.querySelector('input'), msg = form.querySelector('.feed-err');
    if (!input.value.trim()) return;
    form.querySelector('button').disabled = true;
    const r = await api('/api/feed', { method: 'POST', body: JSON.stringify({ text: input.value }) }).catch(() => ({ error: 'Something went wrong.' }));
    form.querySelector('button').disabled = false;
    msg.hidden = !r.error;
    msg.textContent = r.error || '';
    if (!r.error) { input.value = ''; input.blur(); show(r); }
  };
  api('/api/feed').then(show).catch(() => {});
}
