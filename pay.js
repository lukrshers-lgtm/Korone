// Checkout window (the 3-step secure payment page): 1. what you're buying and how you pay — websim credits
// or your gift card balance; 2. the order with what it costs in credits and in money; 3. success.
// Gift cards themselves are bought here too (credits only); their code is shown only to you, here.
import { api, getSession, setSession } from './session.js';
import {
  payWithCredits, applyClaim, setClaimHook, robuxTag, credits, money, centsOf, esc, codeBox, wireCodes,
  ROBUX_CREDITS, BC_PLANS, CREDITS_PER_DOLLAR,
} from './robux.js';

const $ = id => document.getElementById(id);
const fmt = n => Number(n || 0).toLocaleString();
const wallet = () => getSession()?.wallet || 0;

function describe(p) {
  if (p.kind === 'robux') {
    const c = ROBUX_CREDITS(p.amount);
    return { name: `${fmt(p.amount)} Robux`, sub: '', icon: '<span class="pay-ic rbx"><img src="img/robux/white.png" alt=""></span>', credits: c, cents: centsOf(c), label: `Bought ${fmt(p.amount)} Robux` };
  }
  if (p.kind === 'bc') {
    const plan = BC_PLANS.find(x => x.level === p.level);
    return { name: plan.full, sub: 'Lifetime', icon: `<span class="pay-ic bc"><img src="img/bc/${plan.icon}.png" alt=""></span>`, credits: plan.credits, cents: centsOf(plan.credits), label: `Joined ${plan.full}` };
  }
  const c = p.dollars * CREDITS_PER_DOLLAR;
  return { name: `${money(p.dollars * 100)} Gift Card`, sub: '', icon: '<span class="pay-ic gift"><img src="img/more/gift.png" alt=""></span>', credits: c, cents: p.dollars * 100, label: `Bought a ${money(p.dollars * 100)} Gift Card` };
}

let state = null;

function steps(n) {
  $('pay-steps').innerHTML = [1, 2, 3].map(i => `<li class="${i === n ? 'on' : ''}">${i}</li>`).join('');
}
function itemSide(d, extra = '') {
  $('pay-item').innerHTML = `${d.icon}<div class="pay-name"><b>${esc(d.name)}</b>${d.sub ? `<span>${d.sub}</span>` : ''}` +
    `<span class="pay-cost">${money(d.cents)} <i>·</i> <img class="cr-ic" src="img/credits-small.png" alt="">${credits(d.credits)}</span></div>${extra}`;
}
const line = (a, b, cls = '') => `<div class="pay-line ${cls}"><span>${a}</span><span>${b}</span></div>`;

function close(result = false) {
  $('pay').hidden = true;
  setClaimHook(null);
  document.body.classList.remove('pay-open');
  const s = state; state = null;
  s?.resolve(result);
}

// Step 1: pick how to pay
function stepOne() {
  const { product, d } = state;
  $('pay-title').textContent = 'Secure Payment';
  steps(1);
  itemSide(d, `<div class="pay-lines">${line(esc(d.name), money(d.cents))}${line('Total Due:', money(d.cents), 'total')}</div>`);
  const giftOk = product.kind !== 'gift';
  $('pay-side').innerHTML = '<p class="pay-lead">Select payment type:</p>' +
    `<label class="pay-opt"><input type="radio" name="pay-type" value="credits"><img src="img/credits-small.png" alt=""><span>Websim Credits<small>${credits(d.credits)}</small></span></label>` +
    (giftOk ? `<label class="pay-opt"><input type="radio" name="pay-type" value="gift"><img src="img/more/gift.png" alt=""><span>Redeem Gift Card<small>Balance: ${money(wallet())}</small></span></label>` : '') +
    '<button class="btn green pay-go" type="button" disabled>Continue</button>';
  const go = $('pay-side').querySelector('.pay-go');
  $('pay-side').querySelectorAll('input').forEach(r => r.onchange = () => { go.disabled = false; });
  go.onclick = () => {
    const type = $('pay-side').querySelector('input:checked')?.value;
    if (type === 'credits') stepCredits(); else if (type === 'gift') stepGift();
  };
}

const back = () => '<button class="pay-back" type="button">&lsaquo; Back</button>';

// Step 2 with credits: the tip for that many credits, and what that's worth in money
function stepCredits() {
  const { product, d } = state;
  $('pay-title').textContent = 'Secure Credits Payment';
  steps(2);
  itemSide(d);
  $('pay-side').innerHTML = `<div class="pay-lines">${line(esc(d.name), `-${credits(d.credits)}`)}${line('Balance Due:', credits(d.credits), 'total')}</div>` +
    `<p class="pay-eq"><img src="img/credits-small.png" alt="">${credits(d.credits)} is equal to <b>${money(d.cents)}</b></p>` +
    `<button class="btn green pay-go" type="button">Submit Order</button>${back()}`;
  $('pay-side').querySelector('.pay-back').onclick = stepOne;
  const go = $('pay-side').querySelector('.pay-go');
  go.onclick = async () => {
    go.disabled = true;
    const order = product.kind === 'robux' ? { kind: 'robux', amount: product.amount } : product.kind === 'bc' ? { kind: 'bc', level: product.level } : { kind: 'gift', dollars: product.dollars };
    // When this order's tip is found, show it here instead of in an alert
    setClaimHook(c => {
      if (!state || c.kind === 'short' || c.kind === 'terminated') return false;
      if (c.kind !== product.kind) return false;
      success(c);
      return true;
    });
    const ok = await payWithCredits(order, d.label, { onWaiting: waiting });
    if (!state || state.done) return;
    if (ok) return;
    if (state.waiting) {
      // 30 minutes and still no tip: it's still checked in the background and announced when it arrives
      $('pay-side').querySelector('.pay-wait p').textContent = "We haven't received your payment yet. If you posted it, it will be added automatically as soon as it arrives.";
      return;
    }
    if (go.isConnected) go.disabled = false;
  };
}

// Waiting for the tip to arrive: a spinner, nothing to press; it turns into the success page by itself
function waiting() {
  if (!state) return;
  state.waiting = true;
  $('pay-title').textContent = 'Processing Payment';
  $('pay-side').innerHTML = '<div class="pay-wait"><span class="pay-spin" aria-hidden="true"></span>' +
    "<h3>Waiting for your payment...</h3><p>Post the tip in websim's comment box. Your order is completed automatically as soon as it arrives.</p></div>";
}

// Step 2 with a gift card: redeem codes into the balance, then pay from it
function stepGift(msg = '') {
  const { d } = state;
  $('pay-title').textContent = 'Redeem Credit';
  steps(2);
  itemSide(d);
  const bal = wallet(), left = bal - d.cents;
  $('pay-side').innerHTML = '<p class="pay-lead">Redeem gift cards in the section below.</p>' +
    '<label class="pay-pin-l" for="pay-pin">Enter Code:</label>' +
    '<div class="pay-pin"><input id="pay-pin" maxlength="16" placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn green" type="button">Redeem</button></div>' +
    `<div class="pay-msg">${msg}</div>` +
    `<div class="pay-lines">${line('Gift Card Credit', money(bal), 'pos')}${line(esc(d.name), money(d.cents))}${line('Balance', (left < 0 ? '-' : '') + money(Math.abs(left)), 'total ' + (left < 0 ? 'neg' : 'pos'))}</div>` +
    `<button class="btn green pay-go" type="button"${left < 0 ? ' disabled' : ''}>Submit Order</button>${back()}`;
  $('pay-side').querySelector('.pay-back').onclick = stepOne;
  const pin = $('pay-pin'), rb = pin.nextElementSibling;
  const redeem = async () => {
    if (!pin.value.trim()) return;
    rb.disabled = true;
    const r = await redeemCode(pin.value);
    if (!state) return;
    stepGift(r.error ? `<span class="neg">${esc(r.error)}</span>` : `<span class="pos">Added ${money(r.cents)} to your balance.</span>`);
  };
  rb.onclick = redeem;
  pin.onkeydown = e => { if (e.key === 'Enter') redeem(); };
  const go = $('pay-side').querySelector('.pay-go');
  go.onclick = async () => {
    go.disabled = true;
    const { product } = state;
    const r = await api('/api/wallet/pay', { method: 'POST', body: JSON.stringify(product.kind === 'robux' ? { kind: 'robux', amount: product.amount } : { kind: 'bc', level: product.level }) }).catch(() => ({}));
    if (!state) return;
    if (!r.claim) return stepGift(`<span class="neg">${esc(r.error || 'Something went wrong. Please try again.')}</span>`);
    applyClaim(r);
    document.dispatchEvent(new CustomEvent('credits:claimed', { detail: r.claim }));
    success(r.claim);
  };
}

export async function redeemCode(code) {
  const r = await api('/api/giftcards/redeem', { method: 'POST', body: JSON.stringify({ code }) }).catch(() => ({}));
  if (typeof r.wallet === 'number') setSession({ ...getSession(), wallet: r.wallet, ...(r.inventory ? { inventory: r.inventory } : {}) });
  return r.error || typeof r.cents !== 'number' ? { error: r.error || 'Something went wrong. Please try again.' } : r;
}

// Step 3
function success(c) {
  setClaimHook(null);
  const { d } = state;
  $('pay-title').textContent = 'Success';
  steps(3);
  itemSide(d);
  let what = '';
  if (c.kind === 'robux') what = `<p>You got ${robuxTag(c.amount)}${c.bonus ? ` plus ${robuxTag(c.bonus)} Builders Club bonus` : ''}!</p>`;
  else if (c.kind === 'bc') what = `<p>You're now a lifetime member of <b>${esc(d.name)}</b>${c.stipend ? `. Here's your first ${robuxTag(c.stipend)}!` : '.'}</p>`;
  else what = `<p>Here's your gift card code. Copy it and share it with a friend, or redeem it yourself on the Redeem Card page.</p>${codeBox(c.code)}<small class="gc-note">Only you can see this code. It's saved on the Gift Cards page.</small>`;
  $('pay-side').innerHTML = `<h2 class="pay-thanks">Thank you for your purchase!</h2>${what}<button class="btn green pay-go" type="button">Done</button>`;
  wireCodes($('pay-side'));
  $('pay-side').querySelector('.pay-go').onclick = () => close(true);
  state.done = true;
}

// Opens the checkout for { kind: 'robux', amount } | { kind: 'bc', level } | { kind: 'gift', dollars }.
// Resolves true once it's bought.
export function checkout(product) {
  if (state) close(false);
  return new Promise(resolve => {
    state = { product, d: describe(product), resolve };
    $('pay').hidden = false;
    document.body.classList.add('pay-open');
    $('pay-x').onclick = () => close(!!state?.done);
    stepOne();
  });
}
// Leaving the screen closes it
addEventListener('hashchange', () => { if (state) close(!!state.done); });
