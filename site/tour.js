// Both guides remain readable without local storage.
function read(key) {
  try { return JSON.parse(localStorage.getItem('park.' + key)) || {}; }
  catch { return {}; }
}
const stops = [...document.querySelectorAll('[data-stop]')];
const fleet = [...document.querySelectorAll('.fleet article')];
const order = document.querySelector('#order');
if (order) {
  order.parentElement.hidden = false;
  order.addEventListener('change', () => {
    const cards = [...fleet];
    if (order.value) cards.sort((a,b) => a.dataset[order.value] - b.dataset[order.value]);
    document.querySelector('.fleet').append(...cards);
  });
}
function refresh() {
  const tour = read('tour');
  const collected = id => Number.isInteger(tour[id]?.stars) && tour[id].stars > 0 && tour[id].stars <= 3;
  if (stops.length) {
    let count = 0, total = 0;
    for (const stop of stops) {
      const id = stop.id, done = collected(id);
      const link = document.querySelector('[data-stamp="' + id + '"]');
      link.classList.toggle('earned',done);
      link.querySelector('span').textContent = done ? '已蓋章' : '未蓋章';
      const time = tour[id]?.best;
      stop.querySelector('.record span').textContent = done && Number.isFinite(time)
        ? '　' + '★'.repeat(tour[id].stars) + ' 最佳 ' + time.toFixed(1) + ' 秒' : '';
      if (done) { count++; total += tour[id].stars; }
    }
    document.querySelector('#count').textContent = count + ' / 4 站　★ ' + total + ' / 12';
    const next = stops.find(el=>!collected(el.id));
    const depart = document.querySelector('#depart');
    depart.href = next ? next.querySelector('.go').href : '../play/#garage';
    depart.textContent = !next ? '進車庫換色' : count ? '繼續環島' : '出發環島';
  }
  if (fleet.length) {
    const stars = Object.values(read('stars2')).reduce((sum,n) => sum + (Number.isInteger(n) && n>0 && n<=3 ? n : 0),0);
    let owned = 0;
    for (const card of fleet) {
      const reward = card.dataset.reward, go = card.querySelector('.go');
      const unlocked = reward ? collected(reward) : stars >= Number(card.dataset.need);
      if (!go.dataset.original) {
        go.dataset.original = go.href;
        go.dataset.text = go.textContent;
      }
      if (unlocked) owned++;
      go.textContent = unlocked ? '進車庫選用' : go.dataset.text;
      go.href = unlocked ? '../play/?driver=' + card.id + '#garage' : go.dataset.original;
    }
    document.querySelector('#owned').textContent = '已解鎖 ' + owned + ' / ' + fleet.length;
  }
}
window.addEventListener('pageshow',refresh);
window.addEventListener('storage',refresh);
