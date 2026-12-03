// Gift Cards (2018 /giftcards, "Where to buy Roblox Cards"): pick a country, see this month's free items
// and the store whose card gives each one; buy a card with credits and keep its code.
// Redeem Roblox Card (#/redeem): type a PIN into your gift card balance (money, not Robux — it pays for
// Robux and Builders Club at checkout); every card redeemed also gives one random item of this month.
import { api, getSession, setSession } from './session.js';
import { money, credits, esc, codeBox, wireCodes, claimPending, CREDITS_PER_DOLLAR } from './robux.js';
import { checkout, redeemCode } from './pay.js';

const $ = id => document.getElementById(id);
const MIN = 1, MAX = 250;

// ---------- Where to buy ----------
const COUNTRIES = [['us', 'United States'], ['au', 'Australia'], ['ca', 'Canada'], ['nz', 'New Zealand'], ['uk', 'United Kingdom']];
// Store logos (img/giftcards/stores); stores without one show their name
const LOGOS = { 'Walmart': 'walmart', 'GameStop': 'gamestop', 'Best Buy': 'best-buy', 'CVS': 'cvs', 'Walgreens': 'walgreens',
  "Sainsbury's": 'sainsburys', 'GAME': 'game', 'WHSmith': 'whsmith', 'Currys': 'currys', 'EB Games': 'eb-games', 'Big W': 'big-w',
  'London Drugs': 'london-drugs', '7-Eleven': '7-eleven' };
let country = 'us', prizes = null, timer = 0;

function renderCountries() {
  $('wb-countries').innerHTML = COUNTRIES.map(([id, name]) => `<li><button type="button" data-c="${id}" class="${id === country ? 'on' : ''}">` +
    `<img class="off" src="img/giftcards/flags/${id}-off.png" alt=""><img class="lit" src="img/giftcards/flags/${id}.png" alt="">${name}</button></li>`).join('');
}
$('wb-countries').onclick = e => {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  country = b.dataset.c;
  renderCountries();
  renderItems();
};

function renderItems() {
  const owned = new Set(getSession()?.inventory || []);
  const rows = [];
  for (const i of prizes?.items || []) for (const [c, store, denom] of i.shops || []) if (c === country) rows.push({ i, store, denom });
  $('wb-items').innerHTML = rows.length ? rows.map(({ i, store, denom }) => {
    const logo = LOGOS[store];
    const near = `https://www.google.com/maps/search/${encodeURIComponent(store + ' near me')}`;
    return `<div class="wb-item${i.id ? '' : ' soon'}"><div class="wb-thumb"><img src="${esc(i.thumb || 'img/ae/icons/ic-hat.png')}" alt="" loading="lazy"></div>` +
      `<div class="wb-info"><b>${esc(i.name)}</b><span>${i.id && owned.has(i.id) ? 'Owned' : 'FREE with purchase'}</span>` +
      `<div class="wb-at">Buy ${/^\$\d/.test(denom) ? esc(denom) + ' ' : ''}card at:</div>` +
      `<div class="wb-store">${logo ? `<img src="img/giftcards/stores/${logo}.png" alt="${esc(store)}">` : `<i>${esc(store)}</i>`}</div>` +
      (store === 'Other stores' ? '' : `<a href="${near}" target="_blank" rel="noopener">Find a ${esc(store)} near you</a>`) + '</div></div>';
  }).join('') : '<p class="wb-none">No free items in this country this month.</p>';
}

// Countdown to the end of the month (UTC), like "30 Days 06: 15: 24"
function tick() {
  const now = new Date();
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - 1000;
  const s = Math.max(0, Math.floor((end - now) / 1000));
  const p = n => String(n).padStart(2, '0');
  $('wb-left').textContent = `${Math.floor(s / 86400)} Days ${p(Math.floor(s / 3600) % 24)}: ${p(Math.floor(s / 60) % 60)}: ${p(s % 60)}`;
  const d = new Date(end);
  $('wb-end').textContent = `(${d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${d.getUTCDate()}, ${d.getUTCFullYear()} 23:59:59 UTC)`;
  if ($('page-giftcards').hidden) { clearInterval(timer); timer = 0; }
}

// ---------- Buying a card ----------
function syncWallet() {
  document.querySelectorAll('[data-wallet]').forEach(el => { el.textContent = money(getSession()?.wallet || 0); });
}
function syncAmount() {
  const d = Number($('gc-amount').value);
  const ok = Number.isInteger(d) && d >= MIN && d <= MAX;
  $('gc-face').textContent = ok ? money(d * 100) : '$—';
  $('gc-eq').innerHTML = ok ? `<img src="img/credits-small.png" alt="">${credits(d * CREDITS_PER_DOLLAR)}` : `Enter a whole amount from $${MIN} to $${MAX}`;
  $('gc-buy').disabled = !ok;
}
async function loadCards() {
  const r = await api('/api/giftcards').catch(() => ({}));
  if (typeof r.wallet === 'number') { setSession({ ...getSession(), wallet: r.wallet }); syncWallet(); }
  const list = $('gc-list');
  const cards = r.cards || [];
  $('gc-mine').hidden = !cards.length;
  list.innerHTML = cards.map(c => `<div class="gc-row${c.redeemed ? ' used' : ''}"><b>${money(c.cents)}</b>` +
    (c.redeemed ? `<code>${esc(c.code)}</code><span class="gc-used">Redeemed${c.redeemedBy === 'you' ? ' by you' : ''}</span>` : codeBox(c.code)) + '</div>').join('');
  wireCodes(list);
}
$('gc-amount').oninput = syncAmount;
$('gc-buy').onclick = async () => {
  await checkout({ kind: 'gift', dollars: Number($('gc-amount').value) });
  loadCards();
};
document.addEventListener('credits:claimed', e => { if (e.detail.kind === 'gift' && !$('page-giftcards').hidden) loadCards(); });

// ---------- This month's items (both pages) ----------
async function loadPrizes() {
  const r = await api('/api/giftcards/prizes').catch(() => null);
  prizes = r?.items ? r : null;
  renderItems();
  const box = $('gc-prizes');
  if (!prizes) { box.hidden = true; return; }
  const owned = new Set(getSession()?.inventory || []);
  $('gc-month').textContent = r.month;
  $('gc-prize-list').innerHTML = r.items.map(i => `<li class="${i.id ? '' : 'soon'}${i.id && owned.has(i.id) ? ' got' : ''}" title="${i.id ? (owned.has(i.id) ? 'You have this' : '') : 'Coming soon'}">` +
    `<img src="${esc(i.thumb || 'img/ae/icons/ic-hat.png')}" alt="">${esc(i.name)}</li>`).join('');
  box.hidden = false;
}

// ---------- Redeem ----------
async function redeem() {
  const code = $('gc-code').value.trim();
  if (!code) return;
  $('gc-redeem').disabled = true;
  const r = await redeemCode(code);
  $('gc-redeem').disabled = false;
  const msg = $('gc-msg');
  msg.className = 'gc-msg ' + (r.error ? 'neg' : 'pos');
  msg.textContent = r.error || `Added ${money(r.cents)} to your gift card balance!` + (r.prize ? ` You also got ${r.prize.name}!` : '');
  if (r.prize) loadPrizes();
  if (!r.error) { $('gc-code').value = ''; syncWallet(); }
}
$('gc-redeem').onclick = redeem;
$('gc-code').onkeydown = e => { if (e.key === 'Enter') redeem(); };
// "Redeem Card" on the Builders Club page: land on the PIN box
document.querySelector('#page-bc [data-redeem]')?.addEventListener('click', () => setTimeout(() => $('gc-code').focus(), 50));

export function showGiftCards() {
  renderCountries();
  loadPrizes();
  tick();
  if (!timer) timer = setInterval(tick, 1000);
  syncAmount();
  syncWallet();
  claimPending().then(loadCards);
}

export function showRedeem() {
  loadPrizes();
  syncWallet();
  $('gc-msg').textContent = '';
}
