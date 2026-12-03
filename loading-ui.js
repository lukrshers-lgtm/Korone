// LuaApp loading widgets: the sliding blue LoadingBar, the chat's three-dot LoadingIndicator,
// and LoadingStateWrapper (loading -> loaded, or failed with a Retry button).

// Runs fn(t) every frame while el is on the page (t in seconds)
function animate(el, fn) {
  const start = performance.now();
  const step = now => {
    if (!el.isConnected) { if (now - start > 1000) return; } // not attached yet: give it a moment
    else fn((now - start) / 1000);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// LoadingBar: a 4px pill that swings 40px either side of center, stretching up to 15px wider mid-swing
const BAR_MAX_SIZE = 15, BAR_MAX_AMPLITUDE = 40, BAR_DIAMETER = 4, BAR_PERIOD = 1.25;
export function loadingBar() {
  const wrap = document.createElement('div');
  wrap.className = 'loading-bar';
  const bar = document.createElement('i');
  wrap.append(bar);
  const period = 2 * Math.PI / BAR_PERIOD;
  animate(wrap, t => {
    const width = BAR_MAX_SIZE / 2 * (1 - Math.cos(2 * t * period));
    const x = BAR_MAX_AMPLITUDE * Math.cos(t * period);
    bar.style.width = `${BAR_DIAMETER + width}px`;
    bar.style.transform = `translateX(${x - width / 2 - BAR_DIAMETER / 2}px)`;
  });
  return wrap;
}

// LoadingIndicator: three gray dots; each in turn grows to full height and turns blue
const DOT_COUNT = 3, DOT_SCALE = 0.7, SPEED = 1.75;
const GRAY3 = [184, 184, 184], BLUE = [0, 162, 255];
const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k))})`;
export function loadingIndicator() {
  const wrap = document.createElement('div');
  wrap.className = 'loading-dots';
  const dots = Array.from({ length: DOT_COUNT }, () => wrap.appendChild(document.createElement('i')));
  animate(wrap, t => {
    const d = (t * SPEED) % DOT_COUNT;
    dots.forEach((dot, i) => {
      const curve = d >= i && d <= i + 1 ? Math.sin(Math.PI * (d % 1)) : 0;
      dot.style.height = `${(DOT_SCALE + (1 - DOT_SCALE) * curve) * 100}%`;
      dot.style.background = mix(GRAY3, BLUE, curve);
    });
  });
  return wrap;
}

// RetryButton
export function retryButton(onRetry) {
  const b = document.createElement('button');
  b.className = 'retry-btn';
  b.type = 'button';
  b.textContent = 'Retry';
  b.onclick = onRetry;
  return b;
}

// LoadingStateWrapper: show the bar while load() runs, then render(result) into box.
// On failure, a Retry button runs load() again. Once loaded, it stays loaded.
export function loadingState(box, load, render) {
  let loaded = false;
  const run = () => {
    if (!loaded) box.replaceChildren(loadingBar());
    return load().then(result => { loaded = true; render(result); }, err => {
      if (loaded) return;
      console.warn(err);
      box.replaceChildren(retryButton(run));
    });
  };
  return run();
}
