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
