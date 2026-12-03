// More page (LuaApp MorePage + MorePageSettings + MoreTable / MoreList / MoreRow): sections of white
// rows, each an icon, a label and a right arrow, on a light gray page. Settings and About open their own
// lists; rows with a page in this app go there, the rest open the 404 page.
import { THEMES, ERAS, getTheme, setTheme, getEra, setEra, labelOf } from './prefs.js';
import { pickOption } from './settings-page.js';
import { getSession } from './session.js';

const WEB = 'https://www.roblox.com/';
// Roblox pages this site doesn't have (help, terms, blog, account settings...) open the 404 page
const ext = () => '#/404';

const Catalog = { text: 'Catalog', icon: 'catalog', go: '#/catalog' };
const BuildersClub = { text: 'Builders Club', icon: 'builders-club', go: '#/bc' };
const GiftCards = { text: 'Gift Cards', icon: 'gift', go: '#/giftcards' };
const Promo = { text: 'Promo Codes', icon: 'gift', go: '#/promocodes' };
const StarCreator = { text: 'Star Creator', icon: 'star', go: '#/star' };
const Profile = { text: 'Profile', icon: 'profile', get go() { const n = getSession()?.username; return n ? `#/users/${encodeURIComponent(n)}/profile` : '#/home'; } };
const Friends = { text: 'Friends', icon: 'friends', go: '#/friends' };
const Groups = { text: 'Groups', icon: 'groups', go: '#/groups' };
const Inventory = { text: 'Inventory', icon: 'inventory', go: '#/avatar' };
const Messages = { text: 'Messages', icon: 'message', go: '#/chat' };
const CreateGames = { text: 'Create Games', icon: 'create', go: '#/create' };
const Events = { text: 'Events', icon: 'events', go: ext(`${WEB}sponsored`) };
const Blog = { text: 'Blog', icon: 'blog', go: ext('https://blog.roblox.com/') };
const Settings = { text: 'Settings', icon: 'settings', go: '#/settings' };
const About = { text: 'About', icon: 'about', go: '#/more/about' };
const Help = { text: 'Help', icon: 'help', go: '#/support' };
const Admin = { text: 'Admin', go: '#/admin', admin: true };
const LogOut = { text: 'Log Out', center: true, logout: true };

const PAGES = {
  more: { title: 'More', table: [[Catalog, BuildersClub, StarCreator, GiftCards, Promo], [Profile, Friends, Groups, Inventory, Messages, CreateGames], [Events, Blog], [Settings, About, Help], [Admin], [LogOut]] },
  about: { title: 'About', table: [[
    { text: 'About Us', go: ext('https://corp.roblox.com/') },
    { text: 'Careers', go: ext('https://corp.roblox.com/careers/') },
    { text: 'Parents', go: ext('https://corp.roblox.com/parents/') },
    { text: 'Terms', go: ext(`${WEB}info/terms`) },
    { text: 'Privacy', go: ext(`${WEB}info/privacy`) },
  ]] },
  settings: { title: 'Settings', table: [[
    { text: 'Account Info', go: '#/settings/info' },
    { text: 'Security', go: '#/settings/security' },
    { text: 'Privacy', go: '#/settings/privacy' },
    { text: 'Billing', go: '#/settings/billing' },
    { text: 'Notifications', go: '#/settings/notifications' },
  ], [
    // Device settings: a row shows its value and opens the picker
    { text: 'Theme', options: THEMES, get: getTheme, set: setTheme },
    { text: 'Era', options: ERAS, get: getEra, set: setEra },
  ], [{ platform: true }, { platform: true }, { platform: true }]] },
};

const ARROW = '<svg class="more-arrow" viewBox="0 0 18 18"><path d="M6.5 3.5 12 9l-5.5 5.5"/></svg>';

function row(item, onLogout) {
  const el = document.createElement(item.go && typeof item.go === 'object' ? 'a' : 'button');
  el.className = 'more-row' + (item.center ? ' center' : '') + (item.icon ? ' has-icon' : '');
  if (item.platform) el.classList.add('switch-platform'); // labelled and wired by site.js
  if (item.icon) el.insertAdjacentHTML('beforeend', `<img src="img/more/${item.icon}.png" alt="">`);
  const label = document.createElement('span');
  label.textContent = item.text || '';
  el.append(label);
  if (item.options) {
    const v = document.createElement('em');
    v.className = 'more-value';
    v.textContent = labelOf(item.options, item.get());
    el.append(v);
    el.onclick = async () => {
      const pick = await pickOption(item.options, item.get());
      if (pick == null) return;
      item.set(pick);
      v.textContent = labelOf(item.options, item.get());
    };
  }
  if (!item.center) el.insertAdjacentHTML('beforeend', ARROW);
  if (item.go?.url) Object.assign(el, { href: item.go.url, target: '_blank', rel: 'noopener' });
  else if (item.go) el.dataset.href = item.go;
  if (item.logout) el.onclick = onLogout;
  return el;
}

// Renders a page into the More container; returns its title for the top bar
export function renderMore(box, sub, onLogout) {
  const page = PAGES[sub] || PAGES.more;
  box.innerHTML = '';
  for (const list of page.table) {
    const ul = document.createElement('div');
    ul.className = 'more-list' + (list.every(i => i.admin) ? ' admin-only' : '');
    for (const item of list) ul.append(row(item, onLogout));
    box.append(ul);
  }
  return page.title;
}
