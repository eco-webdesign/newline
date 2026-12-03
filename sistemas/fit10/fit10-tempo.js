import { chapters } from './fit10-roteiro.js';

const clamp = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => t * t * (3 - 2 * t);
const fade = (t) => ease(clamp(Math.abs(2 * t - 1) / .80));

export function makeStory(height, layout) {
  const opening = height * 2.65;
  const spreadStart = .305;
  const reassembledAt = .79;
  const orbitStop = Math.round(height * 2.37);
  const flight = height * .88;
  const tableStart = height * .14;
  let distance = opening;
  const chaptersAt = chapters.map((_, index) => {
    const start = distance;
    const arrival = start + flight;
    const overflow = Math.max(0, layout(index).overflow || 0);
    distance = arrival + tableStart + overflow + height * .37;
    return { start, arrival, overflow };
  });
  const closingStart = distance;
  const closingLength = height * 1.18;
  const length = Math.ceil(closingStart + closingLength + height * .55);
  const stops = chaptersAt.map(({ arrival }) => Math.round(arrival + height * .05));

  function read(y, staticMode) {
    if (y < opening) {
      const t = clamp(y / opening);
      const spread = ease(clamp((t - spreadStart) / .53));
      const light = .89 + .11 * ease(clamp(t / .18));
      return { phase: 'opening', from: -1, to: -1, t: 1, spread,
        roomShadow: 1 - ease(clamp((t - .22) / (spreadStart - .22))),
        alpha: light * (staticMode ? fade(spread) : 1),
        title: ease(clamp((t + .24) * 2.9)) * (1 - ease(clamp((t - .20) / .15))),
        cue: 1 - ease(clamp(t / .47)), chapter: -1, opacity: 0, offset: 0 };
    }
    const current = chaptersAt.findLastIndex(({ start }) => start <= y);
    if (y >= closingStart) {
      const t = clamp((y - closingStart) / closingLength);
      return { phase: 'closing', spread: 1 - ease(clamp((t - .13) / (reassembledAt - .13))),
        roomShadow: ease(clamp((t - reassembledAt) / (1 - reassembledAt))),
        from: chaptersAt.length - 1, to: chaptersAt.length, t: ease(t), chapter: chaptersAt.length - 1,
        alpha: staticMode ? fade(t) : 1, opacity: 1 - ease(clamp(t * 4)), offset: chaptersAt.at(-1).overflow,
        closing: ease(clamp((t - .54) / .39)) };
    }
    const { start, arrival, overflow } = chaptersAt[current];
    const t = clamp((y - start) / flight);
    const offset = Math.max(0, Math.min(y - arrival - tableStart, overflow));
    const arrived = t >= .5;
    const chapter = arrived ? current : current - 1;
    return {
      phase: 'detail', spread: 1,
      from: current - 1, to: current, t: ease(t), chapter, offset: arrived ? offset : chaptersAt[chapter]?.overflow ?? 0,
      alpha: staticMode ? fade(t) : 1 - Math.sin(Math.PI * t) * .27,
      opacity: chapter === -1 ? 0 : arrived ? ease(clamp((t - .57) / .38)) : 1 - ease(clamp(t / .37)),
    };
  }

  const closing = Math.round(closingStart + closingLength + height * .13);
  const named = { abertura: 0, orbita: orbitStop, fim: closing };
  function stepOffset(step) {
    const key = String(step);
    if (Object.hasOwn(named, key)) return named[key];
    if (/^[1-9]\d*$/.test(key)) return stops[Number(key) - 1];
  }
  return { length, stops, orbit: orbitStop, closing, read, stepOffset };
}
