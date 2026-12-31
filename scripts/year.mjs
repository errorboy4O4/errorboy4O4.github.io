// Fetches the last year of GitHub contributions and writes the two places that show them:
// assets/year.json (the city with the cat on it) and the sentence in index.html. Run by .github/workflows/year.yml every night.
// GITHUB_TOKEN=... node scripts/year.mjs           writes the files
// GITHUB_TOKEN=... node scripts/year.mjs --check   only fetches and checks
import { readFile, writeFile } from 'node:fs/promises';

const LOGIN = 'errorboy4O4';
const at = (path) => new URL(`../${path}`, import.meta.url);
const stop = (why) => { console.error(`Nothing written: ${why}`); process.exit(1); };

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'year-script' },
  body: JSON.stringify({
    query: 'query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } } } }',
    variables: { login: LOGIN },
  }),
});
if (!res.ok) stop(`GitHub answered ${res.status}`);
const { data, errors } = await res.json();
if (errors || !data?.user) stop(errors?.[0]?.message ?? 'no such user');

const calendar = data.user.contributionsCollection.contributionCalendar;
const list = calendar.weeks.flatMap((w) => w.contributionDays);
const days = list.map((d) => d.contributionCount);
const total = calendar.totalContributions;
const from = list[0]?.date, to = list.at(-1)?.date;

// A bad answer must never reach the page.
if (days.length < 365 || days.length > 372) stop(`${days.length} days`);
if (new Date(from).getUTCDay() !== 0) stop(`the first day, ${from}, is not a Sunday`);
if (list.some((d, i) => Date.parse(d.date) !== Date.parse(from) + i * 864e5)) stop('a day is missing');
if (!total || days.reduce((a, b) => a + b, 0) !== total) stop('the days do not add up to the total');

const page = await readFile(at('index.html'), 'utf8');
const spot = /(on my GitHub: )[\d,]+( contributions in the last year)/g;
if (page.match(spot)?.length !== 1) stop('the sentence in index.html was not found once');

console.log(`${from} to ${to}: ${total} contributions, best day ${Math.max(...days)}`);
if (!process.argv.includes('--check')) {
  await writeFile(at('assets/year.json'), JSON.stringify({ from, to, total, days }));
  await writeFile(at('index.html'), page.replace(spot, `$1${total.toLocaleString('en')}$2`));
}
