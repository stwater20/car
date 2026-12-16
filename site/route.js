// The body extends forward from the rear axle. Reverse motion points against the tangent.
const route = document.querySelector('.route');
const driver = document.querySelector('.driver');
const panel = document.querySelector('.demo');
const play = panel.querySelector('button');
const slider = panel.querySelector('input');
const routeLength = route.getTotalLength();
const reverse = route.ownerSVGElement.dataset.reverse === '1';
const duration = 6200;
let frame = null;

function draw() {
  const distance = routeLength * slider.valueAsNumber / slider.max;
  const pos = route.getPointAtLength(distance);
  const a = route.getPointAtLength(Math.max(0, distance - 1));
  const b = route.getPointAtLength(Math.min(routeLength, distance + 1));
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + (reverse ? 180 : 0);
  driver.setAttribute('transform', 'translate(' + pos.x + ' ' + pos.y + ') rotate(' + angle + ')');
  slider.setAttribute('aria-valuetext', Math.round(slider.valueAsNumber / slider.max * 100) + '%');
}

function pause() {
  cancelAnimationFrame(frame);
  frame = null;
  play.textContent = slider.value === slider.max ? '重新播放' : '播放路線';
}

play.addEventListener('click', () => {
  if (frame !== null) return pause();
  if (slider.value === slider.max) slider.value = 0;
  const start = performance.now() - duration * slider.valueAsNumber / slider.max;
  play.textContent = '暫停播放';
  function advance(now) {
    slider.value = Math.round((now - start) * slider.max / duration);
    draw();
    if (slider.value === slider.max) pause();
    else frame = requestAnimationFrame(advance);
  }
  frame = requestAnimationFrame(advance);
});
slider.addEventListener('input', () => { pause(); draw(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
draw();
panel.hidden = false;
