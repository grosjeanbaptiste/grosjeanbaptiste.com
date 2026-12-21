// The upright timeline's groups: each an entry with what it carried, in tracks,
// and the columns that groups sharing no time have in common.
const { BAR, GAP, MIN_BAR, PAD } = require('./upright-metrics');

// The bars of one group — an experience, a degree or a competition and what it
// carried: the head, a degree's years, the projects.
const barsOfGroup = ({ head, children, bands = [] }) => [
  { ...head, depth: 0, labelled: true },
  ...bands.map((b) => ({ ...b, depth: 1, labelled: false })),
  ...children.map((c) => ({ ...c, depth: 1, labelled: true })),
];
const barsOf = (lane) => lane.groups.flatMap(barsOfGroup);

// The first track whose last bar ended above this one's top, the newest first.
function inTracks(bars) {
  const ends = [];
  return bars
    .toSorted((a, b) => b.y0 - a.y0 || a.depth - b.depth)
    .map((bar) => {
      let track = ends.findIndex((bottom) => bar.y0 <= bottom - GAP);
      if (track < 0) track = ends.length;
      ends[track] = bar.y1;
      return { ...bar, track };
    });
}

const EMPLOYER_PAD = 0.7;

// An employer with several experiences is one unit that one solid outline
// holds, its experiences side by side; a single-role employer needs no outer
// frame of its own.
function inUnits(placed) {
  const units = [];
  for (const group of placed) {
    const name = group.kind === 'work' ? group.employer : undefined;
    const unit = name && units.find((u) => u.employer === name);
    if (unit) unit.members.push(group);
    else units.push({ employer: name, members: [group] });
  }
  return units.map((u) => {
    const many = u.members.length > 1;
    const pad = many ? EMPLOYER_PAD : 0;
    return {
      ...u,
      many,
      pad,
      top: Math.max(...u.members.map((m) => m.top)),
      bottom: Math.min(...u.members.map((m) => m.bottom)),
      width: u.members.reduce((sum, m) => sum + m.width, 0) + 2 * pad,
    };
  });
}

// Units that share no time share a column; returns each column's left edge.
function columnOffsets(units) {
  const columns = [];
  for (const unit of units.toSorted((a, b) => b.top - a.top)) {
    let at = columns.findIndex((c) => unit.top <= c.bottom - GAP);
    if (at < 0) at = columns.push({ width: 0 }) - 1;
    Object.assign(columns[at], {
      bottom: unit.bottom,
      width: Math.max(columns[at].width, unit.width),
    });
    unit.column = at;
  }
  let x = 0;
  const offsets = columns.map((c) => {
    const at = x;
    x += c.width;
    return at;
  });
  return { offsets, width: x };
}

function placeGroup(group, left, pitch, k) {
  for (const bar of group.bars) bar.dx = left + PAD + bar.track * pitch;
  group.x0 = left;
  group.x1 = left + group.width;
  if (!group.family) return;
  group.family.x0 = left + PAD + group.family.first * pitch - 0.3;
  group.family.x1 = left + PAD + (group.family.last + 1) * pitch - GAP * k + 0.3;
}

// Places the groups in columns, an employer's experiences together in one unit.
function inColumns(placed, pitch, k) {
  const units = inUnits(placed);
  const { offsets, width } = columnOffsets(units);
  const outlines = [];
  for (const unit of units) {
    const edge = offsets[unit.column];
    let left = edge + unit.pad;
    if (unit.many)
      outlines.push({
        bars: [],
        employer: true,
        x0: edge,
        x1: edge + unit.width,
        top: unit.top,
        bottom: unit.bottom,
      });
    for (const group of unit.members) {
      placeGroup(group, left, pitch, k);
      left += group.width;
    }
  }
  return { width, outlines };
}

// A group keeps its head in its first track and what it carried in the tracks
// beside it; it is outlined when it carried something. Groups that do not meet
// in time share a column of the lane.
function inGroups(groups, yOf, k) {
  const pitch = (BAR + GAP) * k;
  const placed = groups.map((group) => {
    const bars = barsOfGroup(group).map((b) => {
      const y0 = yOf(b.end + 1);
      return { ...b, y0, y1: Math.min(y0 - MIN_BAR, yOf(b.start)) };
    });
    const [head, ...carried] = bars;
    // A family of small projects (OpenActe) stands as one bar with its parts in
    // tracks of their own beside it, outlined together.
    const named = (bar) => bar.full?.strong ?? bar.strong;
    const family = carried.find((bar) => carried.some((c) => c.partOf === named(bar)));
    const parts = family ? carried.filter((c) => c.partOf === named(family)) : [];
    const others = carried.filter((c) => c !== family && !parts.includes(c));
    const beside = inTracks(others).map((b) => ({ ...b, track: b.track + 1 }));
    const first = 1 + Math.max(0, ...beside.map((c) => c.track));
    const members = family
      ? [
          { ...family, track: first, umbrella: true },
          ...inTracks(parts).map((b) => ({ ...b, track: first + 1 + b.track })),
        ]
      : [];
    const inside = [...beside, ...members];
    const all = [{ ...head, track: 0 }, ...inside];
    return {
      bars: all,
      family: family && {
        first,
        last: Math.max(...members.map((m) => m.track)),
        top: Math.max(...members.map((m) => m.y0)),
        bottom: Math.min(...members.map((m) => m.y1)),
      },
      kind: group.head.kind,
      employer: group.head.strong,
      outlined: carried.length > 0,
      top: Math.max(...all.map((b) => b.y0)),
      bottom: Math.min(...all.map((b) => b.y1)),
      width: (1 + Math.max(0, ...inside.map((b) => b.track))) * pitch + 2 * PAD,
    };
  });
  const { width: x, outlines } = inColumns(placed, pitch, k);
  placed.push(...outlines);
  return { groups: placed, width: x };
}

module.exports = { barsOf, inGroups };
