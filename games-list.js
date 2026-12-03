// GamesList (AppPage.GamesList, "See All" on a sort): a 38px GamesDropDownList of the GamesSeeAll sorts,
// 12px gap, the sort name as a SourceSansLight section header, 14px gap, then the GameGrid of that sort.
// Picking another sort in the dropdown navigates sideways (replaces this page instead of stacking).
const $ = id => document.getElementById(id);

let ctx = null, open = false;
export function initGamesList(c) { ctx = c; } // { sorts, gamesIn(sortId), card(game) }

const chevron = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';

export function showGamesList(sortId) {
  const { sorts, gamesIn, card } = ctx;
  const sort = sorts.find(s => s.id === sortId) || sorts[0];
  open = false;
  const page = $('page-gameslist');
  page.innerHTML = `<div class="gl-top"><div class="dropdown"><button class="dd-btn" aria-haspopup="listbox"><span></span>${chevron}</button>` +
    `<div class="dd-list" role="listbox" hidden></div></div><h2 class="gl-title"></h2></div><div class="game-grid"></div>`;
  page.querySelector('.dd-btn span').textContent = sort.title;
  page.querySelector('.gl-title').textContent = sort.title;

  // DropDownList: every GamesSeeAll sort (plus the selected one), the selected one checked
  const list = page.querySelector('.dd-list'), btn = page.querySelector('.dd-btn');
  for (const s of sorts) {
    const o = document.createElement('button');
    o.role = 'option';
    o.className = s === sort ? 'on' : '';
    o.textContent = s.title;
    o.onclick = e => {
      e.stopPropagation();
      list.hidden = true;
      if (s !== sort) location.replace(`#/games/sort/${s.id}`); // NavigateSideways
    };
    list.append(o);
  }
  btn.onclick = e => {
    e.stopPropagation();
    open = list.hidden;
    list.hidden = !open;
    btn.classList.toggle('open', open);
  };

  const games = gamesIn(sort.id), grid = page.querySelector('.game-grid');
  if (games.length) grid.append(...games.map(card));
  else grid.outerHTML = '<p class="no-results">No games found.</p>';
}

addEventListener('click', () => {
  if (!open) return;
  open = false;
  const page = $('page-gameslist');
  page.querySelector('.dd-list')?.setAttribute('hidden', '');
  page.querySelector('.dd-btn')?.classList.remove('open');
});
