'use strict';

const one = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 760px)');
const easing = 'cubic-bezier(.19, 1, .22, 1)';

function animate(element, frames, duration = 420, delay = 0) {
  if (!reduced.matches) {
    element.animate(frames, { duration, easing, delay, fill: 'backwards' });
  }
}

function setIcon(button, icon, label) {
  one('use', button).setAttribute('href', '#i-' + icon);
  button.setAttribute('aria-label', label);
  button.title = label;
}

// Navigation and reading position
const menu = one('.menu');
const nav = one('#nav');
const navLinks = all('a', nav);
const sections = navLinks.map(link => one(link.hash));
const timeline = one('.timeline');
const jobs = all('article', timeline);
const progress = one('.progress');
menu.hidden = !narrow.matches;

function closeMenu() {
  menu.setAttribute('aria-expanded', 'false');
}
menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
});
narrow.addEventListener('change', () => {
  closeMenu();
  menu.hidden = !narrow.matches;
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) closeMenu();
});
document.addEventListener('focusin', event => {
  if (!menu.contains(event.target) && !nav.contains(event.target)) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});

let currentSection = -1;
let scrollPending = false;
function updateScroll() {
  scrollPending = false;
  const height = innerHeight;
  const y = Math.max(0, scrollY);
  const length = Math.max(1, root.scrollHeight - height);
  const marker = Math.max(105, height * .32);
  const index = sections.findLastIndex(section => section.getBoundingClientRect().top <= marker);
  const bounds = timeline.getBoundingClientRect();
  const traveled = Math.min(1, Math.max(0, (height * .64 - bounds.top) / bounds.height));
  const milestones = jobs.map(job => one('time', job).getBoundingClientRect().top < height * .64);
  if (index !== currentSection) {
    navLinks.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    currentSection = index;
  }
  progress.style.setProperty('--scroll', Math.min(1, y / length));
  timeline.style.setProperty('--traveled', traveled);
  jobs.forEach((job, i) => job.classList.toggle('reached', milestones[i]));
}
function scheduleScroll() {
  if (!scrollPending) requestAnimationFrame(updateScroll);
  scrollPending = true;
}
window.addEventListener('scroll', scheduleScroll, { passive: true });
window.addEventListener('resize', scheduleScroll);
new ResizeObserver(scheduleScroll).observe(document.body);

document.addEventListener('pointerdown', event => {
  const button = event.target.closest('.pill, .round, .photos');
  if (!button || event.button !== 0 || reduced.matches) return;
  const box = button.getBoundingClientRect();
  const radius = Math.hypot(box.width, box.height);
  const drop = document.createElement('span');
  drop.className = 'ripple';
  drop.style.cssText = 'width:' + radius*2 + 'px;height:' + radius*2 + 'px;left:' +
    (event.clientX - box.left - radius) + 'px;top:' + (event.clientY - box.top - radius) + 'px';
  button.append(drop);
  setTimeout(() => drop.remove(), 650);
});

// Move the selected filter and reposition only the matching projects.
const filters = one('.filters');
const indicator = one('.selection');
const options = all('.filter');
const projects = all('.project');
const search = one('#project-search');
const empty = one('.no-matches');
const normalize = text => text.toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[-–/]/g, ' ').replace(/\s+/g, ' ');
const searchIndex = projects.map(project => normalize(
  project.dataset.category + ' ' + project.textContent + ' ' +
  all('.tags li', project).map(tag => tag.textContent).join(' ')
));

const studies = new Map(projects.map(project => {
  const study = one('.study', project);
  return ['#' + study.id, { project, study }];
}));

function moveIndicator() {
  const button = one('[aria-pressed="true"]', filters);
  indicator.style.width = button.offsetWidth + 'px';
  indicator.style.transform = 'translateX(' + button.offsetLeft + 'px)';
}

function filterProjects(button) {
  const query = normalize(search.value.trim());
  // Treat tool names such as "STEP 7" as a phrase before trying separate words.
  const words = searchIndex.some(text => text.includes(query)) ? [query] : query.split(' ');
  const category = button.dataset.filter;
  const before = projects.map(p => p.hidden ? null : p.getBoundingClientRect());
  options.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
  moveIndicator();
  projects.forEach((project, i) => {
    project.getAnimations().forEach(animation => animation.cancel());
    const matchesCategory = category === 'all' || project.dataset.category.split(' ').includes(category);
    project.hidden = !matchesCategory || !words.every(word => searchIndex[i].includes(word));
  });
  const visible = projects.filter(project => !project.hidden);
  empty.hidden = visible.length > 0;
  one('#count').textContent = visible.length === 1 ? '1 project' : visible.length + ' projects';
  visible.forEach((project, i) => {
    const old = before[projects.indexOf(project)];
    const box = project.getBoundingClientRect();
    const nearby = old && Math.abs(old.y - box.y) < innerHeight * .65;
    const start = nearby
      ? { transform: 'translate(' + (old.x-box.x) + 'px,' + (old.y-box.y) + 'px)' }
      : { transform: 'scale(.97)', clipPath: 'inset(0 0 28% round 20px)', opacity: 0 };
    animate(project, [start, { transform: 'none', clipPath: 'inset(0 round 0)', opacity: 1 }], 400, nearby ? 0 : Math.min(i, 5) * 28);
  });
}
filters.hidden = false;
one('.search').hidden = false;
search.addEventListener('input', () => filterProjects(one('[aria-pressed="true"]', filters)));
one('button', empty).addEventListener('click', () => {
  search.value = '';
  filterProjects(options[0]);
  search.focus({preventScroll: true});
});
options.forEach(button => button.addEventListener('click', () => filterProjects(button)));
new ResizeObserver(moveIndicator).observe(filters);
document.fonts.ready.then(() => {
  moveIndicator();
  requestAnimationFrame(() => filters.classList.add('ready'));
});

// Full-size photos, with the same controls in the index and project reader.
const mailDialog = one('.mail-dialog');
const lightbox = one('.lightbox');
const photo = one('.photo img');
const caption = one('.viewer-bar p');
let slides = [];
let slide = 0;

function changeSlide(step) {
  resetZoom();
  photo.getAnimations().forEach(animation => animation.cancel());
  slide = (slide + step + slides.length) % slides.length;
  const figure = slides[slide];
  const source = one('img', figure);
  photo.src = source.src;
  photo.alt = source.alt;
  const position = document.createElement('span');
  position.textContent = (slide + 1) + ' / ' + slides.length;
  caption.replaceChildren(one('figcaption', figure).textContent, position);
  if (step) {
    animate(photo, [{ opacity: .45, transform: 'translateX(' + (step * 35) + 'px)' }, {opacity: 1, transform: 'none'}]);
    animate(caption, [{opacity: .25}, {opacity: 1}]);
  }
}
function showGallery(study, index) {
  slides = all('.gallery figure', study);
  slide = index;
  changeSlide(0);
  lightbox.showModal();
}
one('.prev', lightbox).addEventListener('click', () => changeSlide(-1));
one('.next', lightbox).addEventListener('click', () => changeSlide(1));
// Work in the fitted image's coordinates so panning stops at its real edges.
const frame = one('.photo');
const magnify = one('.magnify');
let zoom = 1;
let panX = 0, panY = 0, maxX = 0, maxY = 0;
let drag;

function pan(x, y) {
  panX = Math.min(maxX, Math.max(-maxX, x));
  panY = Math.min(maxY, Math.max(-maxY, y));
  photo.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')';
}
function resetZoom() {
  zoom = 1;
  maxX = maxY = 0;
  drag = null;
  pan(0, 0);
  frame.classList.remove('expanded');
  setIcon(magnify, 'zoom', 'Zoom in');
}
function toggleZoom(point) {
  if (!photo.naturalWidth) return;
  const start = photo.style.transform;
  if (zoom > 1) {
    resetZoom();
  } else {
    const box = frame.getBoundingClientRect();
    const fit = Math.min(box.width/photo.naturalWidth, box.height/photo.naturalHeight);
    zoom = Math.min(4, Math.max(2, 1/fit));
    maxX = Math.max(0, (photo.naturalWidth * fit * zoom - box.width) / 2);
    maxY = Math.max(0, (photo.naturalHeight * fit * zoom - box.height) / 2);
    const x = point ? point.clientX - box.left - box.width/2 : 0;
    const y = point ? point.clientY - box.top - box.height/2 : 0;
    pan(-x * (zoom-1), -y * (zoom-1));
    frame.classList.add('expanded');
    setIcon(magnify, 'fit', 'Zoom out');
  }
  animate(photo, [{ transform: start }, { transform: photo.style.transform }], 350);
}
magnify.addEventListener('click', () => toggleZoom());
window.addEventListener('resize', () => { if (lightbox.open) resetZoom() });
lightbox.addEventListener('keydown', event => {
  if (event.key === '+' || event.key === '=') {
    if (zoom === 1 && !event.ctrlKey && !event.metaKey) toggleZoom();
  }
  if (event.key === '-' && zoom > 1 && !event.ctrlKey && !event.metaKey) toggleZoom();
  if (!event.key.startsWith('Arrow')) return;
  event.preventDefault();
  if (zoom === 1) {
    if (event.key === 'ArrowRight') changeSlide(1);
    if (event.key === 'ArrowLeft') changeSlide(-1);
  } else {
    const dx = event.key === 'ArrowRight' ? -64 : event.key === 'ArrowLeft' ? 64 : 0;
    const dy = event.key === 'ArrowDown' ? -64 : event.key === 'ArrowUp' ? 64 : 0;
    pan(panX + dx, panY + dy);
  }
});
frame.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  frame.setPointerCapture(event.pointerId);
  drag = { x: event.clientX, y: event.clientY, panX, panY };
});
frame.addEventListener('pointermove', event => {
  if (!drag || !event.isPrimary || zoom === 1) return;
  pan(drag.panX + event.clientX - drag.x, drag.panY + event.clientY - drag.y);
});
frame.addEventListener('pointercancel', () => { drag = null });
frame.addEventListener('pointerup', event => {
  if (!drag || !event.isPrimary) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  drag = null;
  if (Math.hypot(dx, dy) < 7) toggleZoom(event);
  else if (zoom === 1 && Math.abs(dx) > Math.max(40, Math.abs(dy)*1.5)) changeSlide(dx < 0 ? 1 : -1);
});

// Move the actual study into a native dialog so links, details and slider state survive.
const reader = one('.project-dialog');
const caseBody = one('.case-body');
const demo = one('#demo');
let activeStudy;

function restoreStudy() {
  if (!activeStudy) return;
  activeStudy.study.hidden = true;
  activeStudy.project.append(activeStudy.study);
  activeStudy = null;
  stopScope();
}
function syncReader() {
  const showDemo = location.hash === '#demo';
  const target = studies.get(showDemo ? '#bench' : location.hash);
  if (lightbox.open) lightbox.close();
  if (mailDialog.open) mailDialog.close();
  if (target === activeStudy && !showDemo) return;
  if (reader.open) reader.close();
  restoreStudy();
  if (!target) return;
  activeStudy = target;
  one('#project-name').textContent = one('h3 a', target.project).textContent.trim();
  caseBody.append(target.study);
  target.study.hidden = false;
  if (showDemo) demo.open = true;
  reader.showModal();
  reader.scrollTop = 0;
  if (demo?.open && target.study.contains(demo)) drawScope();
}

function dismissReader() {
  if (history.state?.portfolioProject) {
    history.back();
  } else {
    history.replaceState(null, '', '#work');
    syncReader();
    one('#work').scrollIntoView({behavior: 'instant'});
  }
}
function openReader(event) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  history.pushState({portfolioProject: true}, '', event.currentTarget.hash);
  syncReader();
}
window.addEventListener('popstate', syncReader);
window.addEventListener('hashchange', syncReader);
for (const {project, study} of studies.values()) {
  study.hidden = true;
  const photos = one('.photos', project);
  photos.hidden = false;
  photos.addEventListener('click', () => showGallery(study, 0));
  all('.zoom', study).forEach((link, index) => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      showGallery(study, index);
    });
  });
}
all('.card-copy a, .related').forEach(link => {
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', openReader);
});
for (const dialog of [reader, lightbox]) {
  const dismiss = () => dialog === reader ? dismissReader() : dialog.close();
  one('.close', dialog).addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dismiss();
  });
}

// The simulator always displays 40 ms. Playback advances the phase in slow motion.
const scope = one('.scope canvas');
const ctx = scope?.getContext('2d');
const slider = one('#frequency');
const run = one('.run');
const modes = all('[data-phases]');
const colors = ['#7bf4cd', '#ffc078', '#cca7ff'];
let phases = 3;
let offset = 0;
let scopeFrame = 0;
let lastScope = 0;

function drawScope() {
  const hz = Number(slider.value);
  ctx.clearRect(0, 0, 1120, 640);
  ctx.lineWidth = 2;
  for (let i = 0; i <= 20; i++) {
    ctx.strokeStyle = i % 5 ? '#205057' : '#42797a';
    ctx.beginPath();
    ctx.moveTo(i * 56, 0);
    ctx.lineTo(i * 56, 560);
    if (i <= 10) {
      ctx.moveTo(0, i * 56);
      ctx.lineTo(1120, i * 56);
    }
    ctx.stroke();
  }
  ctx.font = scope.clientWidth < 380 ? '46px Manrope, sans-serif' : '36px Manrope, sans-serif';
  ctx.fillStyle = '#e8f1ff';
  for (let i = 0; i <= 4; i++) {
    ctx.textAlign = i === 0 ? 'left' : i === 4 ? 'right' : 'center';
    ctx.fillText(i * 10 + ' ms', i * 280, 618);
  }
  ctx.textAlign = 'left';
  ctx.lineWidth = 7;
  for (let n = 0; n < phases; n++) {
    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = colors[n];
    for (let x = 0; x <= 1120; x += 2) {
      const y = 280 - 207 * Math.sin(2 * Math.PI * (hz * .04 * x / 1120 - n / 3 - offset));
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillText('L' + (n + 1), 12 + n * 100, 48);
  }
}
function updateScope() {
  const hz = Number(slider.value);
  one('output', demo).value = hz + ' Hz';
  slider.setAttribute('aria-valuetext', hz + ' hertz');
  one('#period').textContent = Number((1000/hz).toFixed(2)) + ' ms per cycle' +
    (phases === 3 ? ', 120° between phases' : ', single phase');
  drawScope();
}
function playScope(time) {
  if (time - lastScope >= 30) {
    offset = (offset + Math.min(time-lastScope, 60) * Number(slider.value) / 100000) % 1;
    lastScope = time;
    drawScope();
  }
  scopeFrame = requestAnimationFrame(playScope);
}
function stopScope() {
  if (!run) return;
  cancelAnimationFrame(scopeFrame);
  scopeFrame = 0;
  setIcon(run, 'play', 'Play simulated waveforms');
}
if (demo) {
  run.hidden = false;
  run.addEventListener('click', () => {
    if (scopeFrame) return stopScope();
    lastScope = performance.now();
    scopeFrame = requestAnimationFrame(playScope);
    setIcon(run, 'pause', 'Pause simulated waveforms');
  });
  slider.addEventListener('input', updateScope);
  modes.forEach(button => button.addEventListener('click', () => {
    phases = Number(button.dataset.phases);
    modes.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    updateScope();
    animate(scope, [{opacity: .38}, {opacity: 1}]);
  }));
  demo.addEventListener('toggle', () => demo.open ? updateScope() : stopScope());
  new ResizeObserver(() => { if (demo.open) drawScope() }).observe(scope);
  updateScope();
}

// Draw a moving bundle of curves and the dial's evenly spaced graduations.
function setupInstrument() {
  const instrument = one('.instrument');
  const signal = one('.signal');
  const brush = signal.getContext('2d');
  let signalColor;
  const toggle = one('.motion');
  const rotor = one('.rotor');
  const ticks = one('.ticks');
  for (let degree = 0; degree < 360; degree += 3) {
    const tick = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const major = degree % 15 === 0;
    tick.setAttribute('d', major ? 'M0-229V-244' : 'M0-233V-237');
    tick.setAttribute('stroke-width', major ? '1.3' : '1');
    tick.setAttribute('transform', 'rotate(' + degree + ')');
    ticks.append(tick);
  }
  let frame, last = 0, t = 0;
  let pointerX = 0, pointerY = 0, x = 0, y = 0;
  let visible = false;
  let paused = reduced.matches;

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    signal.width = Math.round(signal.clientWidth * ratio);
    signal.height = Math.round(signal.clientHeight * ratio);
    brush.setTransform(signal.width / 1000, 0, 0, signal.height / 300, 0, 0);
    signalColor = brush.createLinearGradient(100, 0, 940, 0);
    signalColor.addColorStop(0, '#4fd7bc');
    signalColor.addColorStop(.44, '#9cffdd');
    signalColor.addColorStop(.76, '#ffc07c');
    signalColor.addColorStop(1, '#ff9764');
    paint();
  }

  function paint() {
    brush.clearRect(0, 0, 1000, 300);
    rotor.style.transform = 'rotate(' + (-32 + t * 2.8 + x * 14) + 'deg)';
    // The two crests on either side of the portrait have opposite phases.
    const swing = Math.sin(t * .83);
    const a = 205 + 22 * swing + 25 * x;
    const b = 790 + 30 * Math.cos(t * .65) + 26 * x;
    const trough = 228 + 16 * Math.cos(t) + 22 * y;
    for (let i = 0; i < 32; i++) {
      const u = i / 31;
      const s = u - .5;
      const amplitude = 62 * Math.sin(s * 2.2 + .55 * Math.sin(t * .95));
      const left = 134 + amplitude + 25 * y;
      const right = 114 - amplitude - 14 * swing + 18 * y;
      const middle = 470 + s * 180 + x * 28;
      const bottom = trough + 26 * Math.sin(i / 13 + t * .87);
      brush.beginPath();
      brush.moveTo(-10, 173 + s * 86);
      brush.bezierCurveTo(65, 216 - 45*s, a-95, left, a, left);
      brush.bezierCurveTo(a+109, left, middle-125, bottom, middle, bottom);
      brush.bezierCurveTo(middle+136, bottom, b-115, right, b, right);
      brush.bezierCurveTo(b+110, right, 934, 204 + 38*s, 1010, 150 + 110*s);
      brush.lineWidth = 1.35;
      brush.strokeStyle = signalColor;
      brush.globalAlpha = .88 - .32*u;
      brush.stroke();
    }
  }
  function tick(time) {
    if (time - last >= 1000 / 34) {
      t += Math.min(60, time - last) * .001;
      last = time;
      x += (pointerX - x) * .115;
      y += (pointerY - y) * .115;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    if (!paused && visible && !document.hidden && !reader.open && !lightbox.open && !mailDialog.open) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function setPaused(value) {
    paused = value;
    setIcon(toggle, paused ? 'play' : 'pause', paused ? 'Play animation' : 'Pause animation');
    schedule();
  }
  instrument.addEventListener('pointermove', event => {
    if (paused || event.pointerType === 'touch') return;
    const box = instrument.getBoundingClientRect();
    pointerX = (event.clientX - box.left) / box.width * 2 - 1;
    pointerY = (event.clientY - box.top) / box.height * 2 - 1;
  });
  instrument.addEventListener('pointerleave', () => { pointerX = pointerY = 0 });
  toggle.hidden = false;
  toggle.addEventListener('click', () => setPaused(!paused));
  reduced.addEventListener('change', () => {
    setPaused(reduced.matches);
    if (reduced.matches) stopScope();
  });
  new ResizeObserver(resize).observe(instrument);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(instrument);
  const dialogState = new MutationObserver(schedule);
  for (const dialog of [reader, lightbox, mailDialog]) {
    dialogState.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', schedule);
  resize();
  setPaused(paused);
}

// Each point comes from a converged run in the two-bus PowerWorld sweep.
const loadSamples = [
  [0,1], [1,0.996974], [2,0.993895], [3,0.990762], [4,0.987573], [5,0.984327], [6,0.981022],
  [7,0.977657], [8,0.97423], [9,0.970739], [10,0.967182], [11,0.963557], [12,0.959862], [13,0.956095],
  [14,0.952252], [15,0.948331], [16,0.94433], [17,0.940245], [18,0.936073], [19,0.931811], [20,0.927454],
  [21,0.922999], [22,0.918441], [23,0.913776], [24,0.908997], [25,0.9041], [26,0.899078], [27,0.893924],
  [28,0.888632], [29,0.883191], [30,0.877595], [31,0.871831], [32,0.865889], [33,0.859756], [34,0.853417],
  [35,0.846857], [36,0.840055], [37,0.83299], [38,0.825636], [39,0.817964], [40,0.809938], [41,0.801515],
  [42,0.792642], [43,0.783254], [44,0.773267], [45,0.762572], [46,0.751023], [47,0.738412], [48,0.724431],
  [49,0.708589], [50,0.689997], [51,0.666693], [52,0.631758], [52.4,0.602993], [52.45,0.594106], [52.46,0.590813]
];
const loadSlider = one('#load');
const voltage = one('#voltage');
function readBus() {
  const [mw, pu] = loadSamples[Number(loadSlider.value)];
  voltage.value = mw + ' MW, ' + pu.toFixed(4) + ' p.u.';
  loadSlider.setAttribute('aria-valuetext', voltage.value);
}
if (loadSlider) {
  loadSlider.max = loadSamples.length - 1;
  loadSlider.addEventListener('input', readBus);
  one('.grid-test').hidden = false;
  readBus();
}

// With JavaScript disabled, the primary link opens webmail and the address uses mailto.
const address = one('.email a');
const mailAddress = one('.mail-address input');
all('.contact .primary, .email a').forEach(link => {
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    mailDialog.showModal();
    all('.mail-apps a').forEach((choice, i) => animate(choice, [
      {opacity: .25, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}
    ], 330, 60 + 40*i));
  });
});
one('.close', mailDialog).addEventListener('click', () => mailDialog.close());
mailDialog.addEventListener('click', event => {
  if (event.target === mailDialog) mailDialog.close();
});
mailAddress.addEventListener('click', () => mailAddress.select());

for (const button of all('.copy')) {
  const feedback = one('[role="status"]', button.parentElement);
  let timer;
  button.hidden = false;
  button.addEventListener('click', async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(address.textContent.trim());
      setIcon(button, 'check', 'Email address copied');
      feedback.textContent = 'Email address copied';
    } catch {
      if (mailDialog.open) {
        mailAddress.focus();
        mailAddress.select();
      } else {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(address);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      feedback.textContent = 'Address selected. Use Copy to save it.';
    }
    timer = setTimeout(() => {
      feedback.textContent = '';
      setIcon(button, 'copy', 'Copy email address');
    }, 3200);
  });
}

root.classList.add('enhanced');
moveIndicator();
updateScroll();
setupInstrument();
syncReader();
