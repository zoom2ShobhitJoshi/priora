import {describe, expect, it} from 'vitest';
import {dropIndex, placeInColumn} from '@/lib/task-order';

const column = ['a', 'b', 'c', 'd'];

function drop(taskId: string, overId: string, ids = column) {
  return placeInColumn(ids, taskId, dropIndex(ids, overId));
}

describe('dropping a card on another card', () => {
  it('moves down past the card it lands on', () => {
    expect(drop('a', 'b')).toEqual(['b', 'a', 'c', 'd']);
    expect(drop('a', 'd')).toEqual(['b', 'c', 'd', 'a']);
  });

  it('moves up above the card it lands on', () => {
    expect(drop('d', 'b')).toEqual(['a', 'd', 'b', 'c']);
  });

  it('takes the place of the card when it comes from another column', () => {
    expect(drop('x', 'b')).toEqual(['a', 'x', 'b', 'c', 'd']);
  });
});

describe('placeInColumn', () => {
  it('clamps the index to the column', () => {
    expect(placeInColumn(column, 'x', Number.MAX_SAFE_INTEGER)).toEqual([
      'a', 'b', 'c', 'd', 'x',
    ]);
    expect(placeInColumn(column, 'c', -5)).toEqual(['c', 'a', 'b', 'd']);
    expect(placeInColumn(column, 'c', Number.NaN)).toEqual(['c', 'a', 'b', 'd']);
  });

  it('starts an empty column', () => {
    expect(placeInColumn([], 'x', 3)).toEqual(['x']);
  });
});
