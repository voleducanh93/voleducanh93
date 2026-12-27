import fs from 'node:fs/promises';

const cfg = JSON.parse(await fs.readFile('profile/config.json', 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN: skipping fetch.'); process.exit(0); }

const repoFields = 'name url description isFork primaryLanguage{name} repositoryTopics(first:3){nodes{topic{name}}}';
const query = `query($login:String!){ user(login:$login){
  pullRequests{totalCount}
  issues{totalCount}
  contributionsCollection{ totalCommitContributions
    contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } }
  pinnedItems(first:4,types:REPOSITORY){nodes{... on Repository{${repoFields}}}}
  repositories(first:100,ownerAffiliations:OWNER,privacy:PUBLIC,orderBy:{field:PUSHED_AT,direction:DESC}){
    totalCount nodes{ ${repoFields} stargazerCount languages(first:10){edges{size node{name}}} } }
}}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { authorization: `bearer ${token}`, 'user-agent': 'profile-cards' },
  body: JSON.stringify({ query, variables: { login: cfg.username } }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
const u = json.data.user;

const languages = {};
let stars = 0;
for (const r of u.repositories.nodes) {
  if (r.isFork) continue;
  stars += r.stargazerCount;
  for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] ?? 0) + e.size;
}
const toProject = r => ({ name: r.name, url: r.url, description: r.description ?? '',
  language: r.primaryLanguage?.name ?? '', tags: r.repositoryTopics.nodes.map(n => n.topic.name) });
const pinned = u.pinnedItems.nodes;
const recent = u.repositories.nodes.filter(r => !r.isFork && r.name !== cfg.username);

await fs.mkdir('profile/data', { recursive: true });
await fs.writeFile('profile/data/github.json', JSON.stringify({
  commits: u.contributionsCollection.totalCommitContributions,
  prs: u.pullRequests.totalCount,
  issues: u.issues.totalCount,
  stars,
  repos: u.repositories.totalCount,
  total: u.contributionsCollection.contributionCalendar.totalContributions,
  days: u.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays)
    .map(d => ({ date: d.date, count: d.contributionCount })),
  languages,
  projects: (pinned.length ? pinned : recent).slice(0, 4).map(toProject),
}, null, 2));
console.log('Saved profile/data/github.json');
