// Builds SVG cards in profile/dist/cards and README.md from live GitHub data.
// Run: GITHUB_TOKEN=... node profile/src/readme.mjs  (or with `gh` logged in)
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";
import cfg from "../config.mjs";

const token = process.env.GITHUB_TOKEN || execSync("gh auth token").toString().trim();
const gql = (query, variables) =>
  fetch("https://api.github.com/graphql", {
    method: "POST", headers: { Authorization: `bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  }).then((r) => r.json()).then((r) => { if (r.errors) throw new Error(JSON.stringify(r.errors)); return r.data; });

const { user: u } = await gql(`query($l:String!){user(login:$l){createdAt followers{totalCount}
  contributionsCollection{restrictedContributionsCount contributionCalendar{totalContributions weeks{contributionDays{contributionCount}}}}
  repositories(first:100,ownerAffiliations:OWNER,isFork:false){totalCount nodes{stargazerCount languages(first:10){edges{size node{name color}}}}}}}`, { l: cfg.login });

// Featured projects: public repos only.
const projects = [];
for (const p of cfg.projects) {
  const { repository: r } = await gql(`query($o:String!,$n:String!){repository(owner:$o,name:$n){isPrivate stargazerCount forkCount url primaryLanguage{name color}}}`, { o: cfg.login, n: p.repo });
  if (!r || r.isPrivate) { console.warn(`skip ${p.repo}: private or missing`); continue; }
  projects.push({ ...p, ...r, url: p.url || r.url });
}

const cc = u.contributionsCollection;
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
let run = 0, best = 0;
for (const d of days) { run = d.contributionCount ? run + 1 : 0; best = Math.max(best, run); }
const total = cc.contributionCalendar.totalContributions + cc.restrictedContributionsCount;
const stars = u.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0);
const L = {};
for (const r of u.repositories.nodes) for (const e of r.languages.edges)
  (L[e.node.name] ??= { size: 0, color: e.node.color || "#888" }).size += e.size;
const langs = Object.entries(L).sort((a, b) => b[1].size - a[1].size).slice(0, 6);
const langSum = langs.reduce((a, [, v]) => a + v.size, 0);
const years = new Date().getFullYear() - new Date(u.createdAt).getFullYear();

// Theme
const T = {
  dark: { bg: "#0b0f19", fg: "#f1f5f9", mute: "#94a3b8", line: "#1e293b", glow: 0.35 },
  light: { bg: "#ffffff", fg: "#0f172a", mute: "#64748b", line: "#e2e8f0", glow: 0.18 },
};
const A1 = "#8b5cf6", A2 = "#06b6d4";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const F = `font-family="'Segoe UI',-apple-system,Inter,Helvetica,Arial,sans-serif"`;
const defs = (id) => `<defs><linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${A1}"/><stop offset="1" stop-color="${A2}"/></linearGradient></defs>`;
const svg = (id, w, h, t, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${F}>${defs(id)}<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="16" fill="${t.bg}" stroke="${t.line}" stroke-width="1.5"/>${body}</svg>`;
const label = (t, x, y, s) => `<text x="${x}" y="${y}" fill="${t.mute}" font-size="12" font-weight="600" letter-spacing="2.5">${s}</text>`;
const wrap = (s, n) => { const out = [""]; for (const w of s.split(" ")) (out.at(-1) + " " + w).trim().length > n ? out.push(w) : (out[out.length - 1] = (out.at(-1) + " " + w).trim()); return out; };

const cards = {};
for (const [mode, t] of Object.entries(T)) {
  // Hero
  cards[`hero-${mode}`] = svg("h", 1000, 260, t, `
    <clipPath id="hc"><rect x="1" y="1" width="998" height="258" rx="16"/></clipPath>
    <g clip-path="url(#hc)">
      <circle cx="880" cy="40" r="170" fill="${A1}" opacity="${t.glow}"><animate attributeName="cy" values="40;70;40" dur="8s" repeatCount="indefinite"/></circle>
      <circle cx="980" cy="230" r="140" fill="${A2}" opacity="${t.glow}"><animate attributeName="cx" values="980;940;980" dur="9s" repeatCount="indefinite"/></circle>
    </g>
    <rect x="56" y="58" width="6" height="140" rx="3" fill="url(#gh)"/>
    <text x="86" y="86" fill="${t.mute}" font-size="16" font-weight="500">Xin chào 👋, I'm</text>
    <text x="84" y="146" fill="${t.fg}" font-size="54" font-weight="800" letter-spacing="-1">${esc(cfg.name)}</text>
    <text x="86" y="188" fill="url(#gh)" font-size="22" font-weight="700">${esc(cfg.title)}</text>
    <text x="86" y="222" fill="${t.mute}" font-size="14">📍 ${esc(cfg.location)}   ·   🌐 ${esc(cfg.website.replace(/^https?:\/\//, ""))}   ·   “${esc(cfg.tagline)}”</text>`);

  // Stats
  const S = [["Contributions", total, "this year"], ["Repositories", u.repositories.totalCount, "owned"], ["Best streak", best, "days"], ["Years on GitHub", years, `since ${new Date(u.createdAt).getFullYear()}`]];
  cards[`stats-${mode}`] = svg("s", 1000, 150, t, S.map(([l, v, sub], i) => {
    const x = 40 + i * 240;
    return `${i ? `<line x1="${x - 20}" y1="36" x2="${x - 20}" y2="114" stroke="${t.line}" stroke-width="1.5"/>` : ""}
      <text x="${x}" y="50" fill="${t.mute}" font-size="13" font-weight="600">${l}</text>
      <text x="${x}" y="96" fill="url(#gs)" font-size="40" font-weight="800">${v.toLocaleString("en")}</text>
      <text x="${x}" y="120" fill="${t.mute}" font-size="12">${sub}</text>`;
  }).join(""));

  // Languages
  let x = 40;
  const bar = langs.map(([, v]) => { const w = (v.size / langSum) * 920; const r = `<rect x="${x}" y="62" width="${w}" height="14" fill="${v.color}"/>`; x += w; return r; }).join("");
  const legend = langs.map(([n, v], i) => `<g transform="translate(${40 + (i % 3) * 310},${112 + Math.floor(i / 3) * 30})"><rect y="-11" width="12" height="12" rx="3" fill="${v.color}"/><text x="22" fill="${t.fg}" font-size="15" font-weight="600">${esc(n)}</text><text x="270" fill="${t.mute}" font-size="14" text-anchor="end">${((v.size / langSum) * 100).toFixed(1)}%</text></g>`).join("");
  cards[`languages-${mode}`] = svg("l", 1000, 180, t, `${label(t, 40, 42, "MOST USED LANGUAGES")}<clipPath id="lc"><rect x="40" y="62" width="920" height="14" rx="7"/></clipPath><g clip-path="url(#lc)">${bar}</g>${legend}`);

  // Section header
  cards[`h-projects-${mode}`] = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="56" viewBox="0 0 1000 56" ${F}>${defs("p")}<rect x="0" y="22" width="40" height="4" rx="2" fill="url(#gp)"/><text x="54" y="31" fill="${t.fg}" font-size="20" font-weight="800">Featured projects</text></svg>`;

  // Projects
  for (const p of projects) {
    const c = p.primaryLanguage?.color || A1;
    cards[`project-${p.repo.toLowerCase()}-${mode}`] = svg("c", 330, 170, t, `
      <rect x="1" y="1" width="328" height="5" rx="2.5" fill="url(#gc)"/>
      <path transform="translate(22,26) scale(1.1)" fill="${t.mute}" d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.71 1.71.75.75 0 0 1-1.07 1.05A2.5 2.5 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.71A2.5 2.5 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.09a.25.25 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z"/>
      <text x="48" y="40" fill="${t.fg}" font-size="17" font-weight="700">${esc(p.name)}</text>
      <text x="306" y="40" fill="${t.mute}" font-size="16" text-anchor="end">↗</text>
      ${wrap(p.desc, 38).slice(0, 3).map((l, i) => `<text x="22" y="${74 + i * 20}" fill="${t.mute}" font-size="13">${esc(l)}</text>`).join("")}
      <circle cx="28" cy="144" r="5" fill="${c}"/><text x="40" y="148" fill="${t.mute}" font-size="12">${esc(p.primaryLanguage?.name || "Code")}</text>
      <text x="306" y="148" fill="${t.mute}" font-size="12" text-anchor="end">★ ${p.stargazerCount}   ⑂ ${p.forkCount}</text>`);
  }
}

rmSync("profile/dist/cards", { recursive: true, force: true });
mkdirSync("profile/dist/cards", { recursive: true });
for (const [k, v] of Object.entries(cards)) writeFileSync(`profile/dist/cards/${k}.svg`, v);

const pic = (k, alt, w, href) => `<a href="${href}"><picture><source media="(prefers-color-scheme: dark)" srcset="profile/dist/cards/${k}-dark.svg"><img src="profile/dist/cards/${k}-light.svg" width="${w}" alt="${esc(alt)}"></picture></a>`;
const gh = `https://github.com/${cfg.login}`;
writeFileSync("README.md", `<!-- GENERATED by profile/src/readme.mjs. Edit profile/config.mjs, not README.md. -->

<div align="center">
${pic("hero", `${cfg.name}, ${cfg.title}`, "100%", cfg.website)}

<img src="https://komarev.com/ghpvc/?username=${cfg.login}&label=PROFILE%20VIEWS&color=8b5cf6&labelColor=0b0f19&style=flat-square" alt="Profile views">

${pic("stats", `${total} contributions this year`, "100%", gh)}
${pic("languages", `Top language: ${langs[0]?.[0]}`, "100%", `${gh}?tab=repositories`)}
${pic("h-projects", "Featured projects", "100%", `${gh}?tab=repositories`)}
${projects.map((p) => pic(`project-${p.repo.toLowerCase()}`, `${p.name}: ${p.desc}`, "33%", p.url)).join("")}
</div>
`);
console.log(`ok: ${Object.keys(cards).length} cards, ${projects.length} public projects`);
