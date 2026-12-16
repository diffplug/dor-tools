import { CARET_LEFT, CARET_RIGHT, CLOSE } from './icons.mjs';

// Every page: a heading's # link copies the section's address as well as
// following it, and says so beside the link and to a screen reader.
const COPIED_MS = 1600;

const status = document.createElement('p');
status.className = 'visually-hidden';
status.setAttribute('aria-live', 'polite');
document.body.append(status);

const timers = new WeakMap();

document.addEventListener('click', async (event) => {
  const anchor = event.target instanceof Element && event.target.closest('a.anchor');
  // A modified click opens a tab or window; leave that to the browser.
  if (!anchor || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const copied = await copy(anchor.href, anchor);
  anchor.dataset.copied = copied ? 'Link copied' : 'Copy failed';
  status.textContent = copied ? 'Link to this section copied' : 'Could not copy the link';
  clearTimeout(timers.get(anchor));
  timers.set(anchor, setTimeout(() => delete anchor.dataset.copied, COPIED_MS));
});

async function copy(text, returnFocus) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No Clipboard API, or a frame not granted clipboard-write: fall back to a
    // selection, which a click still permits.
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.className = 'visually-hidden';
  document.body.append(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  returnFocus.focus({ preventScroll: true });
  return copied;
}

// The Packages menu: a click outside it or Escape closes it, as a menu does.
document.addEventListener('click', (event) => {
  for (const menu of document.querySelectorAll('details.menu[open]')) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const menu = document.querySelector('details.menu[open]');
  if (!menu) return;
  menu.open = false;
  menu.querySelector('summary').focus();
});
document.addEventListener('focusout', (event) => {
  const menu = event.target instanceof Element && event.target.closest('details.menu[open]');
  if (menu && event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
});
// An open menu stays inside the window.
for (const menu of document.querySelectorAll('details.menu')) {
  menu.addEventListener('toggle', () => {
    const list = menu.querySelector('ul');
    list.style.translate = '';
    if (!menu.open) return;
    const { left, right } = list.getBoundingClientRect();
    const margin = 8;
    const over = right - (document.documentElement.clientWidth - margin);
    if (over > 0) list.style.translate = `${-Math.min(over, left - margin)}px 0`;
  });
}

// Screenshot rows: previous and next buttons, shown once a row is wider than
// its box, each moving to the neighboring shot.
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
for (const row of document.querySelectorAll('.shots')) {
  const track = row.querySelector('.shots-track');
  const nav = row.querySelector('.shots-nav');
  if (!nav) continue;
  const [prev, next] = nav.querySelectorAll('button');
  const shots = [...track.querySelectorAll('.shot')];
  const update = () => {
    const max = track.scrollWidth - track.clientWidth;
    track.classList.toggle('more-before', track.scrollLeft > 1);
    track.classList.toggle('more-after', track.scrollLeft < max - 1);
    nav.hidden = max <= 1;
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= max - 1;
  };
  const go = (direction) => {
    const at = track.scrollLeft;
    const target = direction > 0
      ? shots.find((shot) => shot.offsetLeft - 2 > at + 1)
      : shots.findLast((shot) => shot.offsetLeft - 2 < at - 1);
    track.scrollTo({ left: target ? target.offsetLeft - 2 : direction > 0 ? track.scrollWidth : 0, behavior: smooth() });
  };
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  track.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(track);
  update();
}

// Clicking a screenshot opens it in a viewer that fits the window, captioned
// with its alt text. Arrow keys and the buttons step through its row; Escape,
// the close button, or a click outside the image closes it. A modified click
// still opens the file itself.
const icon = (d) => `<svg class="icon" aria-hidden="true" focusable="false" viewBox="0 0 256 256"><path fill="currentColor" d="${d}"/></svg>`;
let viewer;
function openViewer(shots, index) {
  if (!viewer) {
    viewer = document.createElement('dialog');
    viewer.className = 'viewer';
    viewer.innerHTML = `<div class="viewer-stage"><img alt=""></div>
<div class="viewer-bar"><p class="viewer-caption" aria-hidden="true"></p><div class="viewer-nav"><button type="button" class="viewer-prev" aria-label="Previous screenshot">${icon(CARET_LEFT)}</button><button type="button" class="viewer-next" aria-label="Next screenshot">${icon(CARET_RIGHT)}</button></div></div>
<button type="button" class="viewer-close" aria-label="Close">${icon(CLOSE)}</button>`;
    document.body.append(viewer);
    viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
    viewer.querySelector('.viewer-prev').addEventListener('click', () => viewer.show?.(-1));
    viewer.querySelector('.viewer-next').addEventListener('click', () => viewer.show?.(1));
    // A click on the backdrop or the space around the image closes it.
    viewer.addEventListener('click', (event) => {
      if (event.target === viewer || event.target.classList.contains('viewer-stage')) viewer.close();
    });
    viewer.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') viewer.show?.(-1);
      else if (event.key === 'ArrowRight') viewer.show?.(1);
      else return;
      event.preventDefault();
    });
  }
  const img = viewer.querySelector('.viewer-stage img');
  const caption = viewer.querySelector('.viewer-caption');
  const [prev, next] = viewer.querySelectorAll('.viewer-nav button');
  viewer.querySelector('.viewer-nav').hidden = shots.length < 2;
  let at = index;
  const show = () => {
    const shown = shots[at].querySelector('img');
    img.src = shots[at].href;
    img.alt = shown.alt;
    img.width = Number(shown.getAttribute('width'));
    img.height = Number(shown.getAttribute('height'));
    caption.textContent = shown.alt;
    prev.disabled = at === 0;
    next.disabled = at === shots.length - 1;
    // Closing leaves the row at the shot last seen.
    shots[at].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  viewer.show = (step) => {
    const to = at + step;
    if (to < 0 || to >= shots.length) return;
    at = to;
    show();
  };
  show();
  viewer.showModal();
}

document.addEventListener('click', (event) => {
  const shot = event.target instanceof Element && event.target.closest('a.shot');
  if (!shot || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const shots = [...shot.closest('.shots-track').querySelectorAll('a.shot')];
  openViewer(shots, shots.indexOf(shot));
});
