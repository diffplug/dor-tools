/** A numbered list of choices: an unmodified digit presses the button in
 * `choices` it numbers, 1 the first, as the `<kbd>` on each shows, and Enter
 * presses the focused one. Bind it only where the list owns focus, so a digit
 * typed anywhere else stays text. */
export function chooseByNumber(event: KeyboardEvent, choices: Element): void {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const buttons = [...choices.querySelectorAll('button')];
  const choice = /^[1-9]$/.test(event.key) ? buttons[Number(event.key) - 1]
    : event.key === 'Enter' ? buttons.find(button => button === choices.ownerDocument.activeElement)
    : undefined;
  if (!choice) return;
  event.preventDefault(); event.stopPropagation();
  pressUntilRelease(choice, event.code);
}

/** Pressed like a key on Dormouse's own dialogs: `button` sinks while the key
 * with `code` is down and is clicked when it comes up, so the choice shows
 * before it acts. Holding repeats nothing; Escape or the window losing focus
 * drops the press; any other key commits it first. A key with no code (a
 * virtual keyboard's) clicks at once. */
function pressUntilRelease(button: HTMLButtonElement, code: string): void {
  if (button.disabled) return;
  if (!code) return button.click();
  const view = button.ownerDocument.defaultView!;
  const release = (act: boolean) => {
    view.removeEventListener('keydown', onKeyDown, true);
    view.removeEventListener('keyup', onKeyUp, true);
    view.removeEventListener('blur', onBlur);
    button.removeAttribute('data-key-pressed');
    if (act && button.isConnected && !button.disabled) button.click();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code !== code && event.key !== 'Escape') return release(true);
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.key === 'Escape') release(false);
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.code !== code) return;
    event.stopPropagation();
    release(true);
  };
  const onBlur = () => release(false);
  view.addEventListener('keydown', onKeyDown, true);
  view.addEventListener('keyup', onKeyUp, true);
  view.addEventListener('blur', onBlur);
  button.setAttribute('data-key-pressed', '');
}
