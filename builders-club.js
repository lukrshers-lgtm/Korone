// Builders Club (MorePageSettings BuildersClub row, HomeHeaderUserInfo logos, PlayerlistModule icons,
// launchBuildersClubUpsell): your membership, the lifetime Classic / Turbo / Outrageous plans paid with credits,
// and the BC / TBC / OBC badges next to your name.
import { getSession } from './session.js';
import { BC_PLANS, joinBuildersClub, robuxTag, bcPrice, claimPending } from './robux.js';

const $ = id => document.getElementById(id);
const planOf = level => BC_PLANS.find(p => p.level === level) || null;
const membership = () => {
  const m = getSession()?.membership;
  return m && m.level && m.expiresAt > Date.now() ? m : { level: 0, expiresAt: null };
};

// Logos: 48x24 with the name (PC / tablet), 24x24 before it on the phone, 16px in the nav
export function syncBadges() {
  const plan = planOf(membership().level);
  const set = (id, src) => {
    const el = $(id);
    if (!el) return;
    el.hidden = !plan;
    if (plan) { el.src = src(plan); el.alt = plan.full; el.title = plan.full; }
  };
  set('hello-bc', p => `img/bc/${p.icon}.png`);
  set('hello-bc-small', p => `img/bc/${p.icon}-small.png`);
  set('nav-bc', p => `img/bc/icon_${p.icon.toUpperCase()}-16.png`);
}

// A tip posted while this page was closed: show the new membership when it arrives
document.addEventListener('credits:claimed', e => { if (e.detail.kind === 'bc' && !$('page-bc').hidden) showBuildersClub(false); });

export function showBuildersClub(claim = true) {
  syncBadges();
  if (claim) claimPending().then(r => { if (r.claimed?.length) showBuildersClub(false); });
  const m = membership(), current = planOf(m.level);

  const status = $('bc-status');
  status.classList.toggle('join', !current);
  status.innerHTML = current
    ? `<img src="img/bc/${current.icon}.png" alt=""><div><b>${current.full}</b><span>Lifetime · ${robuxTag(current.daily)} a day</span></div>`
    : '<button type="button" class="bcx-join"><img src="img/bc/join-bc.png" alt="Join Builders Club"></button><div><b>Builders Club</b><span>Join to get Robux every day and a badge next to your name.</span></div>';
  status.querySelector('.bcx-join')?.addEventListener('click', () => $('bc-table').querySelector('.bcx-buy')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));

  // Upgrade page layout: tier circles, the comparison, green price buttons, then the checkmark rows
  const TIERS = ['classic', 'turbo', 'outrageous'];
  const no = '<span class="bcx-no">No</span>';
  const check = '<img class="bcx-check" src="img/bc/check.png" alt="Yes">';
  const row = (label, free, cells, cls = '') => `<tr class="${cls}"><th>${label}</th><td>${free}</td>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  const head = `<tr class="bcx-head"><th></th><th><span>Free</span><img src="img/bc/tier-free.png" alt=""></th>` +
    BC_PLANS.map((p, i) => `<th><span>${p.name}</span><img src="img/bc/tier-${TIERS[i]}.png" alt=""></th>`).join('') + '</tr>';
  const buy = `<tr class="bcx-buy"><th></th><td></td>${BC_PLANS.map(p => `<td><div class="bcx-term">Lifetime</div><button class="btn-bcg" type="button" data-level="${p.level}"></button></td>`).join('')}</tr>`;
  $('bc-table').innerHTML = head +
    row('Daily Robux', no, BC_PLANS.map((p, i) => `<span class="${i ? 'bcx-pos' : ''}">${robuxTag(p.daily)}</span>`)) +
    row('Robux in 30 days', '<span class="bcx-no">0</span>', BC_PLANS.map(p => robuxTag(p.daily * 30))) +
    row('Badge', no, BC_PLANS.map(p => `<img src="img/bc/icon_${p.icon.toUpperCase()}-16.png" alt="${p.full}">`), 'bcx-last') +
    buy +
    row('Robux Every Day', no, BC_PLANS.map(() => check), 'bcx-checks') +
    row('Badge on Your Name', no, BC_PLANS.map(() => check), 'bcx-checks') +
    row('Never Expires', no, BC_PLANS.map(() => check), 'bcx-checks');

  for (const b of $('bc-table').querySelectorAll('.bcx-buy button')) {
    const plan = planOf(Number(b.dataset.level));
    b.textContent = plan.level === m.level ? 'Owned' : plan.level < m.level ? 'Included' : bcPrice(plan);
    b.disabled = plan.level <= m.level;
    b.onclick = async () => { if (await joinBuildersClub(plan)) showBuildersClub(false); };
  }
}
