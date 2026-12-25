/** Set when this page is a frame inside someone else's: only the dish shows, and nothing is remembered. */
export const embedded = new URLSearchParams(globalThis.location?.search ?? '').has('embed');

/** Height of the strip under the dish, in pixels. */
const BAR = 48;
const escape = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Height a dish with flying instructions needs in a narrow column, so that they fit below it. */
const FLYING = 430;

/** HTML that shows a dish inside another page, as wide as its column. */
export function embedCode(page: string, hash: string, title: string, width: number, height: number, flying = false): string {
  return `<iframe src="${escape(`${page}?embed#${hash}`)}" title="${escape(`${title}, from Small Rules`)}" style="display: block; width: 100%; aspect-ratio: ${width} / ${height + BAR};${flying ? ` min-height: ${FLYING}px;` : ''} border: 0; border-radius: 12px" loading="lazy" allow="fullscreen"></iframe>`;
}
