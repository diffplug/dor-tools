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
