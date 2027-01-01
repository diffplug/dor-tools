import { escapeHtml } from '@dor-tools/scaffold/shared';

/** The `<head>` every viewer page opens with, titled `title` (escaped here),
 * with `head` (markup, not escaped) after the title. */
export function pageHead(title: string, head: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title>${head}</head>`;
}
