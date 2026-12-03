// Corner notifications (NotificationScript2): a dark frame with an image, a bold title and a line of text,
// stacked up to 3 in the bottom right and sliding in from the right for 5 seconds. Friend requests add
// Accept / Decline buttons under the text (and stay up longer).
const MAX_NOTIFICATIONS = 3, DEFAULT_NOTIFICATION_DURATION = 5000, BUTTON_DURATION = 12000;

let box = null;
// image: a URL, or a promise of one (a headshot being drawn); round: show the image in a circle
export function notify({ title, text, image, round = false, buttons = null, duration }) {
  if (!box) {
    box = document.createElement('div');
    box.id = 'notifications';
    document.body.append(box);
  }
  const n = document.createElement('div');
  n.className = 'notif' + (buttons ? ' has-buttons' : '');
  n.innerHTML = `<div class="notif-main">${image ? `<img class="${round ? 'round' : ''}" alt="">` : ''}<div class="notif-text"><b></b><span></span></div></div>`;
  n.querySelector('b').textContent = title;
  n.querySelector('span').textContent = text;
  if (image) Promise.resolve(image).then(src => { n.querySelector('img').src = src; }).catch(() => {});
  let timer = 0;
  const close = () => {
    clearTimeout(timer);
    n.classList.remove('in');
    setTimeout(() => n.remove(), 350);
  };
  if (buttons) {
    const row = document.createElement('div');
    row.className = 'notif-buttons';
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = b.label;
      btn.onclick = () => { close(); b.onClick?.(); };
      row.append(btn);
    }
    n.append(row);
  }
  box.append(n);
  while (box.children.length > MAX_NOTIFICATIONS) box.firstChild.remove();
  requestAnimationFrame(() => requestAnimationFrame(() => n.classList.add('in')));
  timer = setTimeout(close, duration || (buttons ? BUTTON_DURATION : DEFAULT_NOTIFICATION_DURATION));
  return close;
}
