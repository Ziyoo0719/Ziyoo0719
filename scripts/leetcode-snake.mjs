// Run with Node.js 22+ from any directory. Only public, aggregate day counts are requested.
import { mkdir, writeFile } from 'node:fs/promises';

const username = 'loving-bohrx0e';
const day = 86400;
const today = Math.floor((Date.now() / 1000 + 8 * 3600) / day); // Shenzhen
const first = today - 364;
const sunday = first - new Date(first * day * 1000).getUTCDay();
const columns = 53;
const step = 16;
const x = i => 34 + step * Math.floor(i / 7);
const y = i => 43 + step * (i % 7);

async function fetchDays() {
  const response = await fetch('https://leetcode.cn/graphql/noj-go/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://leetcode.cn',
      Referer: `https://leetcode.cn/u/${username}/`,
    },
    body: JSON.stringify({
      query: 'query calendar($username:String!){userCalendar(userSlug:$username){submissionCalendar}}',
      variables: { username },
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error(`LeetCode returned HTTP ${response.status}`);
  const result = await response.json();
  if (result.errors?.length) throw Error('LeetCode calendar unavailable');
  const calendar = JSON.parse(result.data.userCalendar.submissionCalendar);
  const days = new Map();
  for (const [key, count] of Object.entries(calendar)) {
    const date = Number(key) / day; // Public keys are UTC midnight Unix timestamps.
    if (!Number.isSafeInteger(date) || !Number.isSafeInteger(count) || count < 0)
      throw Error('Invalid submission calendar');
    if (date >= first && date <= today && count > 0) days.set(date - sunday, count);
  }
  if (!days.size) throw Error('Empty calendar. Keeping the previous artwork.');
  return days;
}

// Cells are numbered by week, then weekday.
function neighbors(i) {
  return [i + 7, i + 1, i - 1, i - 7].filter(j =>
    j >= 0 && j < columns * 7 && Math.abs(y(j) - y(i)) <= step);
}

// Breadth-first search for the nearest active day in the next four weeks.
// Each state includes the snake's body because it blocks the path.
function route(days) {
  const pending = new Set(days.keys());
  const starts = [4, 3, 2, 5, 1, 6, 0].map(row => [0, 7, 14, 21, 28].map(i => i + row));
  const path = starts.find(cells => cells.every(i => !days.has(i))) ?? starts[0];
  for (const cell of path) pending.delete(cell);
  while (pending.size) {
    const limit = (Math.floor(Math.min(...pending) / 7) + 4) * 7;
    const queue = [path.slice(-5)];
    const seen = new Set();
    let found = false;
    for (const trail of queue) {
      const head = trail.at(-1);
      if (head < limit && pending.has(head)) {
        for (const cell of trail.slice(5)) {
          path.push(cell);
          pending.delete(cell);
        }
        found = true;
        break;
      }
      const body = trail.slice(-4);
      const state = body.join(',');
      if (seen.has(state)) continue;
      seen.add(state);
      const straight = head + (head - trail.at(-2));
      const choices = neighbors(head).filter(i => !body.includes(i));
      choices.sort((a, b) => Number(b === straight) - Number(a === straight));
      for (const next of choices) {
        // Keep an exit open when turning in a corner.
        if (neighbors(next).every(i => body.slice(1).includes(i))) continue;
        queue.push([...trail, next]);
      }
    }
    if (!found) throw Error('Could not complete the snake route');
  }
  return path;
}

const themes = {
  light: { bg: '#f6f8fa', muted: '#526376', idle: '#e3e9ee', food: ['#ffce8b', '#ffaa60', '#f7814d', '#df5537'], snake: '#006b79' },
  dark: { bg: '#151c28', muted: '#adbacd', idle: '#293443', food: ['#995038', '#ce663e', '#f58952', '#ffbb76'], snake: '#62e2da' },
};

function draw(days, path, theme) {
  const { bg, muted, idle, food, snake } = theme;
  const length = (path.length - 1) * step;
  const duration = Math.max(10, Math.round(path.length * 0.125));
  const line = path.map((i, j) => j === 0 ? `M${x(i)} ${y(i)}`
    : x(i) === x(path[j - 1]) ? `V${y(i)}` : `H${x(i)}`).join('');
  const months = [];
  for (let i = 0; i < columns * 7; i++) {
    const date = new Date((sunday + i) * day * 1000);
    if (date.getUTCDate() === 1 && i <= today - sunday)
      months.push(`<text x="${x(i) - 6}">${date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`);
  }
  const cells = [...days].sort(([a], [b]) => a - b).map(([i, n]) =>
    `<use xlink:href="#tile" x="${x(i)}" y="${y(i)}" fill="${food[n < 3 ? 0 : n < 6 ? 1 : n < 10 ? 2 : 3]}"/>`);
  const parts = [0, 1, 2, 3, 4].map((j) => {
    const r = 5 + j * 0.65;
    return `<rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" rx="${r * 0.8}" opacity="${(j+4)/8}"/>`
      + (j === 4 ? `<g fill="${bg}"><circle cx="3" cy="-3" r="1.5"/><circle cx="3" cy="3" r="1.5"/></g>` : '');
  });
  // One shared trajectory drives both the moving segments and the eraser.
  // A complete static first frame remains in viewers without CSS motion paths.
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="900" height="160" viewBox="0 0 900 160" role="img" aria-labelledby="title">
<title id="title">LeetCode submissions over the past year</title>
<style>
@media (prefers-reduced-motion:no-preference){
@supports (offset-path:path("M0 0H1")){
.still{display:none}
.motion{display:inline;animation:reset ${duration}s linear infinite}
.part{offset-path:path("${line}");animation:glide ${duration}s linear infinite}
.trail{stroke-dasharray:${length};animation:clear ${duration}s linear infinite}
}}
@keyframes glide{0%,4%{offset-distance:var(--from)}92%,100%{offset-distance:var(--to)}}
@keyframes clear{0%,4%{stroke-dashoffset:${length - 4 * step}}92%,100%{stroke-dashoffset:0}}
@keyframes reset{0%,94%{opacity:1}98%,100%{opacity:0}}
</style>
<defs>
<rect id="tile" x="-6.5" y="-6.5" width="13" height="13" rx="3"/>
<pattern id="board" patternUnits="userSpaceOnUse" x="26" y="35" width="16" height="16">
<use xlink:href="#tile" x="8" y="8" fill="${idle}"/>
</pattern>
<mask id="visible" maskUnits="userSpaceOnUse" x="0" y="0" width="900" height="160">
<rect width="900" height="160" fill="white"/>
<g class="motion" display="none"><path class="trail" d="${line}" stroke="black" stroke-width="16" stroke-linecap="square" fill="none"/></g>
</mask>
</defs>
<rect width="900" height="160" rx="18" fill="${bg}"/>
<g font-family="system-ui,sans-serif" font-size="13" font-weight="500" fill="${muted}" transform="translate(0 24)">${months.join('')}</g>
<rect x="26" y="35" width="848" height="112" fill="url(#board)"/>
<g mask="url(#visible)">${cells.join('')}</g>
<g class="still" fill="${snake}">${parts.map((part, j) => `<g transform="translate(${x(path[j])} ${y(path[j])})">${part}</g>`).join('')}</g>
<g class="motion" display="none" fill="${snake}">${parts.map((part, j) => `<g class="part" style="--from:${j * step}px;--to:${length - (4 - j) * step}px">${part}</g>`).join('')}</g>
</svg>
`;
}

const days = await fetchDays();
const path = route(days);
const assets = new URL('../assets/', import.meta.url);
await mkdir(assets, { recursive: true });
for (const [name, theme] of Object.entries(themes)) {
  await writeFile(new URL(`leetcode-${name}.svg`, assets), draw(days, path, theme));
}
console.log(`Rendered ${days.size} active days with ${path.length - 5} steps.`);
