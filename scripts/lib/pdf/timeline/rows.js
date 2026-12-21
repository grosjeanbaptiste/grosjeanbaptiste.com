// Packs one lane's bars into rows by what each occupies on paper: the bar and
// its label together. A label is written inside its bar when it fits, after it
// otherwise — or before it, when after would run past the end of the track.

const { cut } = require('./cut');
const { unitsOnPaper } = require('./units');

const GAP = 1; // mm kept clear between two neighbours on a row
const PAD = 1.2; // mm between a label and the edge of its bar

function labelOf(x0, x1, width, trackEnd) {
  if (width + 2 * PAD <= x1 - x0) return { place: 'inside', x: x0 + PAD, from: x0, to: x1 };
  if (x1 + PAD + width <= trackEnd)
    return { place: 'right', x: x1 + PAD, from: x0, to: x1 + PAD + width };
  return { place: 'left', x: x0 - PAD, from: x0 - PAD - width, to: x1 };
}

// The label in full, when the bar is wide enough to hold it: nothing is pushed
// along by a label inside its bar, so it is not cut there.
function whole(bar, x0, x1, scale) {
  if (!bar.full) return undefined;
  const written = { ...bar, ...bar.full };
  return scale.labelWidth(written) + 2 * PAD <= x1 - x0 ? written : undefined;
}

// A label with room on neither side of its bar would run off the start of the
// track, into the lane's title: its rest is cut to the wider side.
function shortened(bar, x0, x1, scale) {
  const { from } = labelOf(x0, x1, scale.labelWidth(bar), scale.trackEnd);
  if (from >= 0 || !bar.rest) return bar;
  const room = Math.max(x0 - PAD, scale.trackEnd - x1 - PAD);
  const rest = cut(bar.rest, room, (text) => scale.labelWidth({ ...bar, rest: text }));
  // A rest with no room for even its beginning is left whole: the sheet then
  // sees a label that does not fit, and goes to its next plan (./page.js).
  return rest ? { ...bar, rest } : bar;
}

// scale.x maps a month to mm; a bar covers its whole last month, hence end + 1.
function packLane(bars, scale) {
  const rowEnds = [];
  return bars
    .map((bar) => {
      const x0 = scale.x(bar.start);
      const x1 = scale.x(bar.end + 1);
      const worded = whole(bar, x0, x1, scale) ?? shortened(bar, x0, x1, scale);
      const label = labelOf(x0, x1, scale.labelWidth(worded), scale.trackEnd);
      return { ...worded, x0, x1, label };
    })
    .sort((a, b) => a.label.from - b.label.from)
    .map((bar) => {
      let row = rowEnds.findIndex((end) => end + GAP <= bar.label.from);
      if (row === -1) row = rowEnds.length;
      rowEnds[row] = bar.label.to;
      return { ...bar, row };
    });
}

// A lane of groups — an entry with what it carried under it. Each group is a
// block: the entry on its first row, what it carried packed on the rows below,
// as wide as its bars and their labels together. Blocks are then stacked: a
// group takes the first rows free over its whole width. Gives the bars with
// their row and depth, the rows used, and an outline per group that carried
// something.
// A degree's blocks, on the one row under it: each labelled inside its
// segment, with the programme's name when it fits and the year alone otherwise.
function bandsOnPaper(bands, scale) {
  const placed = bands.map((band) => ({
    ...band,
    x0: scale.x(band.start),
    x1: scale.x(band.end + 1),
  }));
  return placed.map((band) => {
    const { x0, x1 } = band;
    const fits = (b) => scale.labelWidth(b) + 2 * PAD <= x1 - x0;
    const worded = fits(band) ? band : { ...band, rest: '' };
    const inside = { place: 'inside', x: x0 + PAD, from: x0, to: x1 };
    if (fits(worded)) return { ...worded, row: 0, label: inside };
    // Too narrow even for its year: written after it when the next segment,
    // or the end of the track, leaves room — a bare stub says nothing.
    const next = Math.min(scale.trackEnd, ...placed.filter((b) => b.x0 >= x1).map((b) => b.x0));
    const to = x1 + PAD + scale.labelWidth(worded);
    return to + GAP <= next
      ? { ...worded, row: 0, label: { place: 'right', x: x1 + PAD, from: x0, to } }
      : { ...worded, strong: '', row: 0, label: inside };
  });
}

// Blocks taking the first rows free over their whole width, widest-first by
// where they start: each is returned with its top row, and the rows used.
function stack(blocks) {
  const rowEnds = [];
  const free = (row, block) => rowEnds[row] === undefined || rowEnds[row] + GAP <= block.from;
  const fits = (at, block) =>
    Array.from({ length: block.height }, (_, i) => at + i).every((row) => free(row, block));
  const placed = [...blocks]
    .sort((a, b) => a.from - b.from)
    .map((block) => {
      let at = 0;
      while (!fits(at, block)) at += 1;
      for (let i = 0; i < block.height; i += 1) rowEnds[at + i] = block.to;
      return { block, at };
    });
  return { placed, rows: rowEnds.length };
}

// An employer that held several roles is a block of its own, so that one
// outline can hold all its experiences (timeline-model.js does the same on
// screen). A single-role employer stays a plain block — no double frame.
function employers(blocks) {
  const work = (b) => b.top.kind === 'work';
  const roles = (name) => blocks.filter((b) => work(b) && b.top.strong === name);
  const done = new Set();
  return blocks.flatMap((block) => {
    if (!work(block) || roles(block.top.strong).length < 2) return [block];
    if (done.has(block.top.strong)) return [];
    done.add(block.top.strong);
    const members = roles(block.top.strong);
    const inner = stack(members);
    return [
      {
        members: inner.placed,
        from: Math.min(...members.map((m) => m.from)),
        to: Math.max(...members.map((m) => m.to)),
        height: inner.rows,
      },
    ];
  });
}

// Puts a block's bars at row `at`, with its outline; returns the bars drawn.
function emit(block, at, bars, outlines) {
  if (block.members) {
    const drawn = block.members.flatMap((m) => emit(m.block, at + m.at, bars, outlines));
    outlines.push({
      x0: Math.min(...drawn.map((b) => b.x0)),
      x1: Math.max(...drawn.map((b) => b.x1)),
      row: at,
      rows: block.height,
      employer: true,
    });
    return drawn;
  }
  bars.push({ ...block.top, row: at, depth: 0 });
  for (const b of block.under) bars.push({ ...b, row: at + 1 + b.row, depth: 1 });
  const drawn = [block.top, ...block.under];
  // The outline covers the bars — how long the entry lasted — not the labels
  // beside them, which the block still keeps clear of its neighbours.
  if (block.under.length)
    outlines.push({
      x0: Math.min(...drawn.map((b) => b.x0)),
      x1: Math.max(...drawn.map((b) => b.x1)),
      row: at,
      rows: block.height,
    });
  return drawn;
}

function packGroupsOnPaper(groups, scale) {
  const blocks = groups.map(({ head, children, bands = [] }) => {
    const [top] = packLane([head], scale);
    const band = bandsOnPaper(bands, scale);
    // The course units of each block, stacked under it, where the sheet has
    // room for them (`scale.units`).
    const units = scale.units ? unitsOnPaper(band, scale) : [];
    const below = (band.length ? 1 : 0) + Math.max(0, ...units.map((u) => u.row + 1));
    // What the entry carried goes below its blocks and their units.
    const under = [
      ...band.map(({ units: _taken, ...b }) => b),
      ...units.map((u) => ({ ...u, row: u.row + 1 })),
      ...packLane(children, scale).map((b) => ({ ...b, row: b.row + below })),
    ];
    const all = [top, ...under];
    return {
      top,
      under,
      from: Math.min(...all.map((b) => b.label.from)),
      to: Math.max(...all.map((b) => b.label.to)),
      height: 1 + (under.length ? Math.max(...under.map((b) => b.row)) + 1 : 0),
    };
  });
  const unit = employers(blocks);
  const { placed, rows } = stack(unit);
  const bars = [];
  const outlines = [];
  for (const { block, at } of placed) emit(block, at, bars, outlines);
  return { bars, outlines, rows };
}

module.exports = { packLane, packGroupsOnPaper };
