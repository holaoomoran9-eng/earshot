import type { Encounter } from '../../db/encounters';
import { buildTape, foldedRest } from '../tapeState';

const at = (h: number, m: number, day = 9) => new Date(2026, 11, day, h, m).getTime();
const enc = (ref: string, seenAt: number, extra: Partial<Encounter> = {}): Encounter => ({
  encounterRef: ref,
  track: { title: `T ${ref}`, artist: `A ${ref}` },
  seenAt,
  reactionSent: null,
  hidden: false,
  ...extra,
});

describe("Today's tape", () => {
  it('keeps only today, oldest first; side A before noon, side B from noon', () => {
    const tape = buildTape(
      [
        enc('b1', at(12, 0)),
        enc('a2', at(8, 16)),
        enc('yesterday', at(23, 50, 8)),
        enc('a1', at(7, 58)),
        enc('b2', at(13, 30)),
      ],
      at(14, 0),
    );
    expect(tape.rows.map((r) => [r.index, r.encounterRef])).toEqual([
      ['A1', 'a1'],
      ['A2', 'a2'],
      ['B1', 'b1'],
      ['B2', 'b2'],
    ]);
    expect(tape.side).toBe('B');
    expect(tape.beforeNoon).toBe(false);
    expect(tape.songsOnSide).toBe(2);
    expect(tape.minutes).toBe(90);
  });

  it('leaves out hidden catches', () => {
    const tape = buildTape([enc('a', at(8, 0)), enc('h', at(8, 5), { hidden: true })], at(9, 0));
    expect(tape.rows.map((r) => r.encounterRef)).toEqual(['a']);
  });

  it('a blank tape before noon', () => {
    const tape = buildTape([], at(9, 0));
    expect(tape).toEqual({ rows: [], side: 'A', minutes: 0, songsOnSide: 0, beforeNoon: true });
  });

  it('counts what the folded list hides, per side', () => {
    const list = [7, 8, 9, 10, 11].map((h) => enc(`a${h}`, at(h, 0)));
    const tape = buildTape([...list, enc('b', at(12, 30))], at(13, 0));
    expect(foldedRest(tape, 4)).toEqual({ a: 1, b: 1 });
    expect(foldedRest(tape, tape.rows.length)).toEqual({ a: 0, b: 0 });
  });
});
