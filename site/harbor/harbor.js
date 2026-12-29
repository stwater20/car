const routes = [...document.querySelectorAll('[data-route]')];
const launch = document.querySelector('#next');
function updateDispatch() {
  let records;
  try { records = JSON.parse(localStorage.getItem('park.harbor')); } catch { return; }
  let stars = 0, next = null;
  for (const route of routes) {
    const result = records?.[route.dataset.route];
    const done = Number.isInteger(result?.stars) && result.stars >= 1 && result.stars <= 3;
    if (!done && !next) next = route;
    if (done) stars += result.stars;
    const time = Number.isFinite(result?.best) ? '　最佳 ' + result.best.toFixed(1) + ' 秒' : '';
    route.querySelector('footer span').textContent = done ? '★'.repeat(result.stars) + time : '尚未送達';
  }
  const score = document.querySelector('#score');
  score.textContent = '★ ' + stars + ' / 9';
  score.hidden = false;
  launch.href = next ? next.querySelector('a').href : '#routes';
  launch.textContent = next ? (stars ? '繼續送貨' : '第一趟出車') : '查看成績';
}
window.addEventListener('pageshow', updateDispatch);
window.addEventListener('storage', updateDispatch);
