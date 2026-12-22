import {describe, expect, it} from 'vitest';
import {editTitleBySpeech} from '@/lib/agent/title-edit';

const HEARD = 'Incrementation of prior app';

describe('editTitleBySpeech', () => {
  it.each([
    // Words
    [HEARD, 'change incrementation to implementation', 'Implementation of prior app'],
    [HEARD, 'Replace prior with Priora.', 'Incrementation of Priora app'],
    [HEARD, 'it should be implementation not incrementation', 'Implementation of prior app'],
    [HEARD, 'implementation instead of incrementation', 'Implementation of prior app'],
    [HEARD, 'prior should be Priora', 'Incrementation of Priora app'],
    ['Talk to Ram', 'change talk to Ram to talk to Sam', 'Talk to Sam'],
    ['Call the bank on Monday', 'change Monday to Friday', 'Call the bank on Friday'],
    ['Call the bank', 'add tomorrow at the end', 'Call the bank tomorrow'],
    ['Call the bank', 'add urgent at the beginning', 'Urgent Call the bank'],
    ['Call the bank', 'add new before bank', 'Call the new bank'],
    ['Call the bank', 'add about the loan', 'Call the bank about the loan'],
    ['Call the old bank', 'remove old', 'Call the bank'],
    ['Call the bank today', 'delete the last word', 'Call the bank'],
    // Letters
    [HEARD, 'add the letter a to prior', 'Incrementation of Priora app'],
    [HEARD, 'add an a at the end of prior', 'Incrementation of Priora app'],
    [HEARD, 'prior is missing an a', 'Incrementation of Priora app'],
    [HEARD, 'spell prior as P R I O R A', 'Incrementation of Priora app'],
    [HEARD, 'change prior to P-R-I-O-R-A', 'Incrementation of Priora app'],
    ['Send the invoce', 'add the letter i after o in invoce', 'Send the invoice'],
    ['Review tasks', 'remove the s from tasks', 'Review task'],
    ['Pay the rent', 'add a question mark at the end', 'Pay the rent?'],
  ])('%s + "%s"', (title, spoken, expected) => {
    expect(editTitleBySpeech(title, spoken)).toEqual({
      kind: 'edited',
      title: expected,
    });
  });

  it('finds a word that was misheard while asking for the fix', () => {
    expect(editTitleBySpeech(HEARD, 'change Priora to Priora')).toEqual({
      kind: 'edited',
      title: 'Incrementation of Priora app',
    });
  });

  it('works on a Hindi title', () => {
    expect(
      editTitleBySpeech('बैंक को फोन करना', 'change फोन to ईमेल'),
    ).toEqual({kind: 'edited', title: 'बैंक को ईमेल करना'});
  });

  it('says so when the words to fix are not in the title', () => {
    expect(editTitleBySpeech(HEARD, 'change banana to apple')).toEqual({
      kind: 'not-found',
      target: 'banana',
    });
    expect(editTitleBySpeech(HEARD, 'remove old files')).toEqual({
      kind: 'not-found',
      target: 'old files',
    });
  });

  it.each(['implementation of Priora app', 'change the light bulb', 'fix the tap'])(
    'takes "%s" as a new title',
    (spoken) => {
      expect(editTitleBySpeech(HEARD, spoken).kind).toBe('new-title');
    },
  );
});
