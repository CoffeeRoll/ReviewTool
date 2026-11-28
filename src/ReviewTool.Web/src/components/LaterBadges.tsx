import { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../lib/session';
import type { LaterChange } from '../lib/types';

interface Range {
  start: number;
  end: number;
  oldLine: number;
}

interface LaterGroup {
  commitSha: string;
  number: number;
  subject: string;
  ranges: Range[];
  lines: number;
}

/** Groups later changes by the commit that makes them, then into runs of consecutive lines. */
export function groupLaterChanges(changes: LaterChange[], commits: { sha: string; subject: string }[]): LaterGroup[] {
  const byCommit = new Map<string, LaterChange[]>();
  for (const c of changes) byCommit.set(c.commitSha, [...(byCommit.get(c.commitSha) ?? []), c]);
  const groups: LaterGroup[] = [];
  for (const [sha, list] of byCommit) {
    const sorted = [...list].sort((a, b) => a.line - b.line);
    const ranges: Range[] = [];
    for (const c of sorted) {
      const last = ranges[ranges.length - 1];
      if (last && c.line === last.end + 1) last.end = c.line;
      else ranges.push({ start: c.line, end: c.line, oldLine: c.oldLine });
    }
    const index = commits.findIndex((c) => c.sha === sha);
    groups.push({ commitSha: sha, number: index + 1, subject: commits[index]?.subject ?? '', ranges, lines: sorted.length });
  }
  return groups.sort((a, b) => a.number - b.number);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const span = (r: Range) => (r.start === r.end ? `line ${r.start}` : `lines ${r.start}–${r.end}`);

/**
 * File-header badges for lines that later commits change. Lines this commit added are marked ↻ in the
 * gutter, so that badge jumps to the first one. Lines it didn't touch may not be in the diff at all, so
 * their badge lists where they are and links to the commit that changes them.
 */
export function LaterBadges({ commitKey, path, changes }: { commitKey: string; path: string; changes: LaterChange[] }) {
  const { review, jumpTo } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const added = useMemo(() => changes.filter((c) => c.added), [changes]);
  const other = useMemo(() => changes.filter((c) => !c.added), [changes]);
  const groups = useMemo(() => groupLaterChanges(other, review.commits.filter((c) => !c.outdated)), [other, review.commits]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  const firstAdded = added.length ? Math.min(...added.map((c) => c.line)) : null;

  return (
    <>
      {firstAdded != null && (
        <button
          className="pill later-pill"
          title={`Lines this commit adds that a later commit changes again — marked ↻ in the gutter.\nClick to go to the first one (line ${firstAdded}).`}
          onClick={(e) => {
            e.stopPropagation();
            jumpTo({ commitKey, path, side: 'New', line: firstAdded });
          }}
        >
          ↻ {plural(added.length, 'line')} change later
        </button>
      )}
      {other.length > 0 && (
        <span className="later-other" ref={ref} onClick={(e) => e.stopPropagation()}>
          <button
            className={`pill later-pill other ${open ? 'active' : ''}`}
            aria-expanded={open}
            title="Lines this commit doesn't change, elsewhere in the file, that a later commit does. Click for where."
            onClick={() => setOpen((o) => !o)}
          >
            ↻ {plural(other.length, firstAdded != null ? 'other line' : 'untouched line')} change later ▾
          </button>
          {open && (
            <div className="menu-pop later-pop" role="dialog" aria-label="Untouched lines that change later">
              <p className="muted">
                This commit doesn't change these lines, but a later commit does. Where they show up as context in this diff,
                they're marked with a dashed ↻.
              </p>
              {groups.map((g) => (
                <div key={g.commitSha} className="later-pop-group">
                  <div className="later-pop-commit">
                    <strong>Commit {g.number}</strong> <span className="muted">· {g.subject}</span>
                    <span className="spacer" />
                    <span className="muted">{plural(g.lines, 'line')}</span>
                  </div>
                  {g.ranges.map((r) => (
                    <button
                      key={r.start}
                      className="later-pop-range"
                      title={`Open commit ${g.number} at this code (← Back returns here)`}
                      onClick={() => {
                        setOpen(false);
                        jumpTo({ commitKey: g.commitSha, path, side: 'Old', line: r.oldLine }, { commitKey, path, line: null });
                      }}
                    >
                      <span>{span(r)}</span>
                      <span className="later-pop-go">commit {g.number} →</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </span>
      )}
    </>
  );
}
