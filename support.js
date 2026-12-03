// Korone Support (help center): the "How to Report Rule Violations" article and Contact Us.
// Its own page over everything (signed in or out), with the blue bar and the footer; the footer's
// dropdown switches between the PC website, phone app, tablet app and Xbox app.
import { api, getSession } from './session.js';
import { platform, PLATFORMS, LABELS, isApp } from './platform.js';
import { esc } from './robux.js';

const $ = id => document.getElementById(id);
const IMG = 'img/support/';

const SECTION = ['Safety Features: Chat, Privacy & Filtering', 'Account Restrictions', 'How to Report Rule Violations',
  'How to Block Another User', 'Xbox One App: Reporting Another Player', 'How Can I Tell Who is an Admin or Korone Staff Member?', 'Account PIN FAQs'];
const RELATED = ['How to Block Another User', 'Safety Features: Chat, Privacy & Filtering', 'Account Restrictions', 'Korone Terms of Use',
  'How to Install and Play Korone Using Browser'];
export const DEVICES = ['PC', 'Mac', 'Chromebook', 'iPhone', 'iPad', 'Android Phone', 'Android Tablet', 'Amazon Device', 'Xbox'];
export const CATEGORIES = ["Account Hacked or Can't Log in", 'Billing & Payments', 'Bug Report', 'Chat & Age Settings', 'DevEx', 'DMCA',
  'Exploit Report', 'Game Card', 'How To', 'Ideas & Suggestions', 'Moderation', 'Korone Toys', 'Robux', 'User Safety Concern',
  'Contests & Events', 'Technical Support'];

const fig = (src, alt = '') => `<figure><img src="${IMG}${src}" alt="${alt}" loading="lazy"></figure>`;

const ARTICLE = `
<h1>How to Report Rule Violations</h1>
<p>Korone has a great community made up of players and developers of many ages, and we want to create a safe and fun environment for everyone. If you ever see other users breaking the rules, we have tools in place to help you report any inappropriate behavior.</p>
<p>For information about <b>blocking</b> another user from contacting or chatting, please read the <a>Blocking A User help article</a>.</p>
<h2>Reporting violations</h2>
<p>If another user is breaking Korone rules, please use the Report Abuse feature located throughout the site to report this to our moderators. There are different ways to report abuse, based on what is being reported, but anything you see that is inappropriate can be reported.</p>
<h3>Reporting a game</h3>
<p>To report an entire game, you can use the red Report Abuse button in the lower right-hand corner of the <b>Description</b> box on the game's <b>About</b> page. You will find this <b>Report Abuse</b> button in this location both on the site and mobile app.</p>
${fig('game-about.png', 'The Report Abuse button under a game\'s description')}
<p>You will be directed to another page where you can fill out the report form, then press the green <b>Report Abuse</b> button.</p>
${fig('report-form.png', 'The report form')}
<h3>Reporting other assets</h3>
<p>If there is an item in the catalog or library (such as a shirt, game pass, or model) that is breaking the rules, these may be reported by clicking on the button that looks like three dots in the upper right hand corner of the item's information box. Press <b>Report Item</b> and then fill out the form and then press the green <b>Report Abuse</b> button. This Report Item button will be located in the same location for items both on the website and mobile app.</p>
${fig('report-item.png', 'The Report Item menu on a catalog item')}
<h3>Reporting chat</h3>
<p>To report chat made by another user on the <i>site</i>, press the gear icon in the upper-right corner of the chat window to open the Chat Details. From here, press the button next to the user name that looks like the three dots, then press <b>Report</b>. Press the red <b>Report</b> button to continue to the report form then fill it out and then press the green <b>Report Abuse</b> button.</p>
${fig('chat-web.png', 'Reporting from the website chat')}
<p>To report chat made by another user on the <i>mobile app</i>, press the gear icon in the upper-right hand corner of the screen, then select <b>Report Abuse</b>.</p>
<p>Select <b>REPORT</b> to continue to the report form. Select the appropriate option from the choices provided, fill in the comment section if needed, then press the blue <b>Submit</b> button.</p>
${fig('chat-app.png', 'Reporting from the app chat')}
<p>When reporting abuse, please be sure to report the specific Chat, Private Message, or other Content that violates Korone rules. If you just report a user from their profile page, our moderators won't be able to see what they're doing wrong if it's not visible on the profile page, and may not be able to moderate their account.</p>
<p>The Report Abuse buttons are the best way to let us know about rule-breakers and bad content. They send reports directly to our moderators and provide a way for us to keep track of repeat offenders so that further steps can be taken against their account.</p>
<h3>Reporting a user-created advertisement</h3>
<p>To report an Ad made by another user on the site, press <b>Report</b> below the right hand side of the Ad image. When the page reloads, then fill out the form and then press the green <b>Report Abuse</b> button.</p>
${fig('ad-report.png', 'The Report link under an ad')}
<h2>Reporting abuse in-game</h2>
<p>When you use the Report Abuse feature in a game to report the specific chat or other content that violates Korone rules, this will send the information directly to our moderators and allow them to see what the other user is doing wrong. The following steps will walk you through reporting another user:</p>
<ol>
  <li>Click on <b>Menu</b> button, located at the upper left of the screen. This icon looks like three lines stacked on top of each other.${fig('ingame-menu.png', 'The in-game Menu button')}</li>
  <li>Click the flag icon located next to a user's name, or click the <b>Report</b> tab at the top of the menu.${fig('ingame-players.png', 'The flag next to a player')}</li>
  <li>If not already selected, click on the <b>Which Player</b> pull-down menu, and select which user to report.${fig('ingame-report.png', 'The in-game Report tab')}</li>
  <li>Click on the <b>Type of Abuse</b> pull-down menu, to select the inappropriate action.</li>
  <li>Additional details can be written in the Short Description box.</li>
  <li>Click <b>Submit</b> to finalize.</li>
</ol>
<p>If a game itself is breaking the rules, you can also report this while playing that game. Open the Report tab as described in Step 2 above, then choose <b>Game</b> instead of <b>Player</b> to complete the report form.</p>
<p class="sup-note">Note: If you are playing on an Xbox, you may have fewer overall options when opening the Game Menu, but the Report tab will still appear for reporting abuse as described above.</p>
<h4>Additional Help</h4>
<p class="sup-links"><a>Korone Community Rules</a><a>False Reporting</a></p>
<p><a data-href="#/support/contact">Need more help? Contact support here.</a></p>
<div class="sup-vote"><p>Was this article helpful?</p><div><button type="button" data-v="1">&#10003; Yes</button><button type="button" data-v="0">&#10005; No</button></div><small></small></div>
<h4>Related articles</h4>
<p class="sup-links rel">${RELATED.map(t => `<a>${esc(t)}</a>`).join('')}</p>`;

function articlePage() {
  return `<div class="sup-card">
    <div class="sup-crumbs"><nav><a data-href="#/support">Korone Support</a><i>&gt;</i><a data-href="#/support">Parents, Safety, and Moderation</a><i>&gt;</i><a data-href="#/support">Safety</a></nav>
      <form class="sup-search"><input placeholder="Search" aria-label="Search"></form></div>
    <div class="sup-cols">
      <aside class="sup-side"><b>Articles in this section</b>${SECTION.map(t => `<a${t.startsWith('How to Report') ? ' class="on"' : ''}>${esc(t)}</a>`).join('')}</aside>
      <article class="sup-article">${ARTICLE}</article>
    </div>
  </div>`;
}

const select = (name, list) => `<div class="sup-select"><select name="${name}"><option value="">Please Select...</option>${list.map(o => `<option>${esc(o)}</option>`).join('')}</select></div>`;
function contactPage() {
  return `<h1 class="sup-h1">Contact Us</h1>
  <div class="sup-contact">
    <div class="sup-hero"><img src="${IMG}contact.png" alt=""></div>
    <form class="sup-form" novalidate>
      <h2>Contact Information</h2>
      <input name="firstName" placeholder="First Name" maxlength="40" autocomplete="given-name">
      <input name="email" type="email" placeholder="Email Address" maxlength="120" autocomplete="email">
      <small>If you are under 13 years old, please provide your parent's email address</small>
      <input name="confirmEmail" type="email" placeholder="Confirm Email Address" maxlength="120" autocomplete="off">
      <input name="username" placeholder="Username" maxlength="20" autocomplete="username" spellcheck="false">
      <h2>Issue Details</h2>
      <label>What device are you having the problem on?</label>${select('device', DEVICES)}
      <label>Type of help category</label>${select('category', CATEGORIES)}
      <label>Description of issue</label>
      <textarea name="description" maxlength="2000" placeholder="Please describe the issue that you are facing. Include any relevant information like where the issue is occurring or the error message."></textarea>
      <p class="sup-err"></p>
      <div class="sup-submit"><button type="submit" disabled>Submit</button></div>
    </form>
  </div>`;
}

function footer() {
  const p = platform();
  return `<footer class="sup-foot"><a data-href="#/support">Korone Support</a><a data-href="#/404">Privacy Policy</a><a data-href="#/404">Terms of Use</a>
    <label class="sup-plat"><select id="sup-platform" aria-label="Version">${PLATFORMS.map(x => `<option value="${x}"${x === p ? ' selected' : ''}>${LABELS[x]}</option>`).join('')}</select></label></footer>`;
}

// contact: the Contact Us form instead of the article. onPlatform(p): switch to another version
export function showSupport(contact, onPlatform) {
  const box = $('support');
  box.hidden = false;
  document.title = contact ? 'Contact Us - Korone' : 'Korone Support';
  box.innerHTML = `<header class="sup-top">
      <button type="button" class="sup-back" aria-label="Back"><img src="img/app/ic-back.png" alt=""></button>
      <a data-href="${getSession() ? '#/home' : '#/'}" class="sup-logo" aria-label="Korone"><img src="img/logo.png" alt="Korone"></a>
      <b class="sup-apptitle">${contact ? 'Contact Us' : 'Help'}</b>
    </header>
    <main class="sup-main">${contact ? contactPage() : articlePage()}</main>${footer()}`;
  box.querySelector('.sup-back').onclick = () => { if (history.length > 1) history.back(); else location.hash = getSession() ? '#/more' : '#/'; };
  $('sup-platform').onchange = e => onPlatform(e.target.value);
  box.classList.toggle('sup-in-app', isApp());
  scrollTo(0, 0);
  if (contact) wireContact(box.querySelector('form'));
  else wireArticle(box);
}
export function hideSupport() {
  const box = $('support');
  if (box.hidden) return;
  box.hidden = true;
  box.innerHTML = '';
  document.title = 'Korone 2018';
}

function wireArticle(box) {
  const vote = box.querySelector('.sup-vote');
  const KEY = 'rbx2018.supportVote';
  const show = v => {
    const yes = 29 + (v === '1'), all = 35 + (v != null);
    vote.querySelector('small').textContent = `${yes} out of ${all} found this helpful`;
    vote.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  };
  show(localStorage.getItem(KEY));
  vote.querySelectorAll('button').forEach(b => b.onclick = () => { localStorage.setItem(KEY, b.dataset.v); show(b.dataset.v); });
  box.querySelector('.sup-search').onsubmit = e => e.preventDefault();
}

function wireContact(f) {
  const s = getSession();
  if (s) f.username.value = s.username;
  const btn = f.querySelector('button'), errBox = f.querySelector('.sup-err');
  const ready = () => ['firstName', 'email', 'confirmEmail', 'device', 'category', 'description'].every(k => f[k].value.trim());
  f.oninput = f.onchange = () => { btn.disabled = !ready(); };
  f.onsubmit = async e => {
    e.preventDefault();
    if (!ready()) return;
    btn.disabled = true;
    const data = Object.fromEntries(new FormData(f));
    const r = await api('/api/support', { method: 'POST', body: JSON.stringify(data) }).catch(() => ({ error: "Couldn't reach the server." }));
    if (r.error) {
      btn.disabled = false;
      errBox.textContent = r.error;
      f.querySelectorAll('.bad').forEach(x => x.classList.remove('bad'));
      if (r.field && f[r.field]) { f[r.field].classList.add('bad'); f[r.field].focus(); }
      return;
    }
    f.innerHTML = `<h2>Thank you for contacting Korone!</h2><p class="sup-done">We've received your message about <b>${esc(data.category)}</b> and will reply to <b>${esc(data.email)}</b> as soon as we can.</p>
      <p><a data-href="#/support">Back to Korone Support</a></p>`;
  };
}
