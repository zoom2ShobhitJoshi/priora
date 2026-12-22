/** Column ids top to bottom with one card placed at an index. */
export function placeInColumn(
  columnIds: string[],
  taskId: string,
  index: number,
): string[] {
  const others = columnIds.filter((id) => id !== taskId);
  const at = Math.min(Math.max(Math.trunc(index) || 0, 0), others.length);
  return [...others.slice(0, at), taskId, ...others.slice(at)];
}

/**
 * Index a dragged card takes when dropped on another card. The dragged card
 * stays in the list, so dragging down lands below the card it was dropped on.
 */
export function dropIndex(columnIds: string[], overId: string): number {
  const index = columnIds.indexOf(overId);
  return index < 0 ? columnIds.length : index;
}
