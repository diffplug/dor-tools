/** A numbered list of choices: an unmodified digit clicks the button in
 * `choices` it numbers, 1 the first, as the `<kbd>` on each shows. Bind it
 * only where the list owns focus, so a digit typed anywhere else stays text. */
export function chooseByNumber(event: KeyboardEvent, choices: Element): void {
  if (event.altKey || event.ctrlKey || event.metaKey || !/^[1-9]$/.test(event.key)) return;
  const choice = choices.querySelectorAll('button')[Number(event.key) - 1];
  if (!choice) return;
  event.preventDefault(); event.stopPropagation();
  choice.click();
}
