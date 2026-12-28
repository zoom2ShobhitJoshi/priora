import {describe, expect, it} from 'vitest';
import {eventIdFor, movedInCalendar, planCalendar} from './plan';

const now = new Date('2026-12-24T06:00:00Z');
const later = new Date('2026-12-25T04:00:00Z');
const evenLater = new Date('2026-12-26T04:00:00Z');
const task = {
  id: 't1',
  title: 'Pay rent',
  status: 'TODO',
  reminderAt: later,
  updatedAt: new Date('2026-12-24T05:00:00Z'),
};
const link = {
  taskId: 't1',
  title: 'Pay rent',
  reminderAt: later,
  sent: true,
  eventDeleted: false,
  refusedAt: null,
};

describe('planCalendar', () => {
  it('adds a new reminder and leaves a matching one alone', () => {
    expect(planCalendar([task], [], now)).toEqual([
      {kind: 'save', taskId: 't1', title: 'Pay rent', reminderAt: later},
    ]);
    expect(planCalendar([task], [link], now)).toEqual([]);
  });

  it('updates a renamed or rescheduled task', () => {
    const renamed = {...task, title: 'Pay the rent'};
    const moved = {...task, reminderAt: evenLater};
    expect(planCalendar([renamed], [link], now)).toMatchObject([
      {kind: 'save', title: 'Pay the rent'},
    ]);
    expect(planCalendar([moved], [link], now)).toMatchObject([
      {kind: 'save', reminderAt: evenLater},
    ]);
  });

  it('removes the event of a finished, cleared or deleted task', () => {
    const remove = [{kind: 'remove', taskId: 't1'}];
    expect(
      planCalendar([{...task, status: 'COMPLETED'}], [link], now),
    ).toEqual(remove);
    expect(planCalendar([{...task, reminderAt: null}], [link], now)).toEqual(
      remove,
    );
    expect(planCalendar([], [link], now)).toEqual(remove);
  });

  it('sends again what Google never confirmed', () => {
    expect(planCalendar([task], [{...link, sent: false}], now)).toHaveLength(1);
  });

  it('brings back a deleted event only with a new time', () => {
    const deleted = {...link, eventDeleted: true};
    const renamed = {...task, title: 'Pay the rent'};
    const moved = {...task, reminderAt: evenLater};
    expect(planCalendar([renamed], [deleted], now)).toEqual([]);
    expect(planCalendar([moved], [deleted], now)).toHaveLength(1);
    expect(planCalendar([], [deleted], now)).toHaveLength(1);
  });

  it('leaves a refused change for an hour, or until the task changes', () => {
    const refused = {
      ...link,
      sent: false,
      refusedAt: new Date('2026-12-24T05:30:00Z'),
    };
    const hourLater = new Date('2026-12-24T06:31:00Z');
    const edited = {...task, updatedAt: new Date('2026-12-24T05:45:00Z')};
    expect(planCalendar([task], [refused], now)).toEqual([]);
    expect(planCalendar([task], [refused], hourLater)).toHaveLength(1);
    expect(planCalendar([edited], [refused], now)).toHaveLength(1);
  });

  it('does not add a reminder that already passed', () => {
    const past = {...task, reminderAt: new Date('2026-12-23T04:00:00Z')};
    expect(planCalendar([past], [], now)).toEqual([]);
  });
});

describe('movedInCalendar', () => {
  it('takes the time of an event moved in the calendar', () => {
    expect(movedInCalendar(task, link, evenLater)).toEqual(evenLater);
    expect(movedInCalendar(task, link, later)).toBeNull();
    expect(movedInCalendar(task, link, null)).toBeNull();
  });

  it('ignores the event while a change is unconfirmed', () => {
    expect(movedInCalendar(task, {...link, sent: false}, evenLater)).toBeNull();
  });

  it('lets a newer change in Priora win', () => {
    const changed = {...task, reminderAt: new Date('2026-12-27T04:00:00Z')};
    expect(movedInCalendar(changed, link, evenLater)).toBeNull();
  });
});

describe('eventIdFor', () => {
  it('is stable and uses only characters Google accepts', () => {
    expect(eventIdFor('t1')).toBe(eventIdFor('t1'));
    expect(eventIdFor('t1')).not.toBe(eventIdFor('t2'));
    expect(eventIdFor('t1')).toMatch(/^[a-v0-9]{5,1024}$/);
  });
});
