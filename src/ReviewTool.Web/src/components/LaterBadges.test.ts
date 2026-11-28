import { describe, expect, it } from 'vitest';
import { groupLaterChanges } from './LaterBadges';

describe('groupLaterChanges', () => {
  it('groups by later commit in review order, then into runs of consecutive lines', () => {
    const commits = [
      { sha: 'a', subject: 'one' },
      { sha: 'b', subject: 'two' },
      { sha: 'c', subject: 'three' },
    ];
    const groups = groupLaterChanges(
      [
        { line: 40, commitSha: 'c', oldLine: 42, added: false },
        { line: 11, commitSha: 'b', oldLine: 11, added: false },
        { line: 10, commitSha: 'b', oldLine: 10, added: false },
        { line: 41, commitSha: 'c', oldLine: 43, added: false },
        { line: 20, commitSha: 'b', oldLine: 20, added: false },
      ],
      commits,
    );
    expect(groups).toEqual([
      { commitSha: 'b', number: 2, subject: 'two', lines: 3, ranges: [{ start: 10, end: 11, oldLine: 10 }, { start: 20, end: 20, oldLine: 20 }] },
      { commitSha: 'c', number: 3, subject: 'three', lines: 2, ranges: [{ start: 40, end: 41, oldLine: 42 }] },
    ]);
  });
});
