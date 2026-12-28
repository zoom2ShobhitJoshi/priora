export const TITLE_MAX = 200;
export const NOTES_MAX = 2_000;
/** One typed or spoken sentence for Priora to understand. */
export const SENTENCE_MAX = 1_000;

/**
 * Shortens a title that is too long and keeps the whole of it in the notes, so
 * a long spoken task loses nothing.
 */
export function fitTask(rawTitle: string, rawNotes = '') {
  const title = rawTitle.trim();
  const notes = rawNotes.trim();
  if (title.length <= TITLE_MAX) {
    return {title, notes};
  }
  const cut = title.slice(0, TITLE_MAX - 1).replace(/[\uD800-\uDBFF]$/, '');
  return {
    title: `${cut.trimEnd()}…`,
    notes: notes ? `${title}\n\n${notes}` : title,
  };
}
