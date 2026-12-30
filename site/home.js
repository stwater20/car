const $ = selector => document.querySelector(selector);
const nav = $('#navigation');
const menu = $('.menu');

function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.querySelector('use').setAttribute('href', open ? '#i-close' : '#i-menu');
}
menu.hidden = false;
menu.addEventListener('click', event => {
  const opening = !nav.classList.contains('open');
  setMenu(opening);
  if (opening && event.detail === 0) nav.querySelector('a').focus();
});
document.addEventListener('click', event => {
  if (nav.classList.contains('open') && !menu.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', event => {
  if (nav.classList.contains('open') && !event.target.closest('.top')) setMenu(false);
});

const links = [...nav.querySelectorAll('a')];
const sections = links.map(link => $(link.hash));
function setCurrent() {
  const threshold = $('.top').offsetHeight + window.innerHeight * .18;
  let current = 0;
  sections.forEach((section, index) => {
    if (section.getBoundingClientRect().top <= threshold) current = index;
  });
  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) current = links.length - 1;
  if (links[current].hasAttribute('aria-current')) return;
  links.forEach(link => link.removeAttribute('aria-current'));
  links[current].setAttribute('aria-current', 'location');
}
window.addEventListener('scroll', setCurrent, { passive: true });
window.addEventListener('resize', setCurrent);
window.addEventListener('pageshow', setCurrent);

// Controls and stages are regular sections until JS enhances them.
function setupSwitch(group, initialId) {
  const buttons = group.querySelectorAll('button');
  function select(id) {
    buttons.forEach(button => {
      const panelId = button.getAttribute('aria-controls');
      button.setAttribute('aria-pressed', String(id === panelId));
      document.getElementById(panelId).hidden = id !== panelId;
    });
  }
  buttons.forEach(button => button.addEventListener('click', () => select(button.getAttribute('aria-controls'))));
  group.hidden = false;
  select(initialId);
  return select;
}

const stageType = setupSwitch($('#levels .switch'), location.hash === '#exam' ? 'exam' : 'challenge');
const controls = $('#controls');
const dialog = $('dialog');
setupSwitch($('#controls .switch'), matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard');
if (dialog.showModal) {
  dialog.append(controls);
  $('.dismiss').hidden = false;
  $('.dismiss').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  document.querySelectorAll('a[href="#controls"]').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      dialog.showModal();
    });
  });
}

function followAnchor() {
  if (location.hash === '#exam') {
    stageType('exam');
    $('#levels').scrollIntoView();
  } else if (location.hash === '#controls' && dialog.showModal) {
    dialog.showModal();
  }
}
window.addEventListener('hashchange', followAnchor);
followAnchor();

const tips = document.querySelectorAll('.tips details');
const preview = $('.preview img');
tips.forEach(tip => tip.addEventListener('toggle', () => {
  if (!tip.open) return;
  tips.forEach(other => {
    if (other !== tip) other.open = false;
  });
  preview.src = 'assets/' + tip.dataset.image + '.jpg';
  preview.alt = tip.dataset.alt;
}));

// Read the game's existing save on every return, including back/forward cache restores.
function saved(key) {
  try { return JSON.parse(localStorage.getItem('park.' + key)); }
  catch { return null; }
}
const levels = [...document.querySelectorAll('#challenge .stages a')];
const parkingLinks = document.querySelectorAll('a[href="play/#levels"], #challenge .stages a, #start');
const drivers = document.querySelectorAll('.drivers button');
let selected = null;
function showDriver(id) {
  $('.hero').dataset.driver = id;
  drivers.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.car === id)));
  document.querySelectorAll('.visual').forEach(art => {
    art.setAttribute('aria-hidden', String(!art.classList.contains(id)));
  });
  // Only an explicit pick overrides a player's saved garage vehicle.
  parkingLinks.forEach(link => {
    link.search = ['gt','kei'].includes(selected) ? '?driver=' + selected : '';
  });
}
drivers.forEach(button => button.addEventListener('click', () => {
  selected = button.dataset.car;
  showDriver(selected);
}));
$('.drivers').hidden = false;

function refreshProgress() {
  const stars = saved('stars2');
  const counts = levels.map(link => {
    const count = stars?.[link.hash.slice(4)];
    return Number.isInteger(count) && count > 0 && count <= 3 ? count : 0;
  });
  const total = counts.reduce((sum, count) => sum + count, 0);
  const best = saved('examBest');
  $('#stars').textContent = total;
  $('.night + .mode-info p').textContent = total ? '已收集 ' + total + ' / 36 顆星' : '12 個關卡';
  $('.school + .mode-info p').textContent = Number.isInteger(best) ? '最佳成績 ' + best + ' 分' : '8 項場考';
  const next = counts.indexOf(0);
  $('#start').href = next === -1 ? 'play/#levels' : levels[next].href;
  $('#start span').textContent = !total ? '開始遊戲' : next === -1 ? '選擇關卡' : '繼續挑戰';
  const harbor = saved('harbor');
  const routes = ['pier', 'crossing', 'berth'];
  const delivered = routes.filter(id => harbor?.[id]?.stars > 0);
  const unfinished = routes.find(id => !delivered.includes(id));
  $('#dispatch').href = unfinished ? 'play/#port-' + unfinished : 'harbor/#routes';
  $('#dispatch span').textContent = !unfinished ? '查看成績' : delivered.length ? '繼續送貨' : '開始送貨';
  $('.pier + .mode-info p').textContent = delivered.length ? '已送達 ' + delivered.length + ' / 3 趟' : '3 趟發財車送貨任務';
  const regular = saved('veh') === 'kei' ? 'kei' : 'gt';
  const tour = saved('tour');
  const stops = ['taitung','taipei','tainan','chiayi'];
  const remaining = stops.filter(id => !(tour?.[id]?.stars > 0));
  const stamps = stops.length - remaining.length;
  $('#tourStart').href = remaining.length ? 'play/#tour-' + remaining[0] : 'tour/#routes';
  $('#tourStart span').textContent = !remaining.length ? '查看集章' : stamps ? '繼續環島' : '出發環島';
  $('.island + .mode-info p').textContent = stamps ? '已蓋章 ' + stamps + ' / 4 站' : '4 站解鎖車款與車色';
  let active = 'tour';
  if (!stamps || !remaining.length) {
    if (delivered.length && unfinished) active = 'harbor';
    else if (total) active = regular;
  }
  showDriver(selected || active);
}
refreshProgress();
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    selected = null;
    refreshProgress();
  }
});
window.addEventListener('storage', refreshProgress);

const scenery = $('.scenery');
const motion = $('.motion');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let animate = !reduce.matches;
let visible = true;
function syncMotion() {
  scenery.classList.toggle('moving', animate && visible && !document.hidden && !dialog.open);
  motion.setAttribute('aria-label', animate ? '暫停插畫動畫' : '播放插畫動畫');
  motion.querySelector('use').setAttribute('href', animate ? '#i-pause' : '#i-play');
}
motion.hidden = false;
motion.addEventListener('click', () => { animate = !animate; syncMotion(); });
reduce.addEventListener('change', () => { animate = !reduce.matches; syncMotion(); });
document.addEventListener('visibilitychange', syncMotion);
new MutationObserver(syncMotion).observe(dialog, {attributes: true, attributeFilter: ['open']});
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  syncMotion();
}).observe($('.hero'));
syncMotion();
