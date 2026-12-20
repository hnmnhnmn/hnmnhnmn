// Builds SVG cards in profile/dist/cards and README.md from live GitHub data.
// Run: GITHUB_TOKEN=... node profile/src/readme.mjs  (or with `gh` logged in)
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import cfg from "../config.mjs";

const token = process.env.GITHUB_TOKEN || execSync("gh auth token").toString().trim();
const gql = (query, variables) =>
  fetch("https://api.github.com/graphql", {
    method: "POST", headers: { Authorization: `bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  }).then((r) => r.json()).then((r) => { if (r.errors) throw new Error(JSON.stringify(r.errors)); return r.data; });

const { user: u } = await gql(`query($l:String!){user(login:$l){createdAt
  contributionsCollection{restrictedContributionsCount contributionCalendar{totalContributions weeks{contributionDays{contributionCount date}}}}
  repositories(first:30,ownerAffiliations:OWNER,isFork:false,orderBy:{field:PUSHED_AT,direction:DESC}){totalCount nodes{isPrivate languages(first:10){totalSize edges{size node{name color}}}}}}}`, { l: cfg.login });

// All-time contributions: one query per year since the account was created.
const since = new Date(u.createdAt).getFullYear(), now = new Date();
let allTime = 0;
for (let y = since; y <= now.getFullYear(); y++) {
  const { user } = await gql(`query($l:String!,$f:DateTime!,$t:DateTime!){user(login:$l){contributionsCollection(from:$f,to:$t){restrictedContributionsCount contributionCalendar{totalContributions}}}}`,
    { l: cfg.login, f: `${y}-01-01T00:00:00Z`, t: y === now.getFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z` });
  const c = user.contributionsCollection;
  allTime += c.contributionCalendar.totalContributions + c.restrictedContributionsCount;
}

// Featured projects: public repos only.
const projects = [];
for (const p of cfg.projects) {
  const { repository: r } = await gql(`query($o:String!,$n:String!){repository(owner:$o,name:$n){isPrivate stargazerCount url primaryLanguage{name}}}`, { o: cfg.login, n: p.repo });
  if (!r || r.isPrivate) { console.warn(`skip ${p.repo}: private or missing`); continue; }
  projects.push({ ...p, ...r, url: p.url || r.url });
}

const cc = u.contributionsCollection;
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
let run = 0, best = 0;
for (const d of days) { run = d.contributionCount ? run + 1 : 0; best = Math.max(best, run); }
const year = cc.contributionCalendar.totalContributions + cc.restrictedContributionsCount;
const active = days.filter((d) => d.contributionCount).length;
const months = Array.from({ length: 12 }, (_, i) => {
  const m = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
  const key = m.toISOString().slice(0, 7);
  return { l: "JFMAMJJASOND"[m.getMonth()], n: days.filter((d) => d.date.startsWith(key)).reduce((a, d) => a + d.contributionCount, 0) };
});
// Languages: the 30 most recently pushed repos, each repo weighted equally
// (so one big vendored repo can't dominate). If the token can't see private
// repos (e.g. the Action's default token), reuse the last saved result.
const LANG_FILE = "profile/data/languages.json";
let langs;
if (u.repositories.nodes.some((r) => r.isPrivate) || !existsSync(LANG_FILE)) {
  const L = {};
  for (const r of u.repositories.nodes) for (const e of r.languages.edges)
    (L[e.node.name] ??= { size: 0, color: e.node.color || "#888" }).size += e.size / (r.languages.totalSize || 1);
  langs = Object.entries(L).sort((a, b) => b[1].size - a[1].size).slice(0, 6);
  mkdirSync("profile/data", { recursive: true });
  writeFileSync(LANG_FILE, JSON.stringify(langs, null, 1));
} else langs = JSON.parse(readFileSync(LANG_FILE, "utf8"));
const langSum = langs.reduce((a, [, v]) => a + v.size, 0);

// Style
const C = { ink: "#0e0e10", paper: "#f5f3ee", lime: "#d4f55a", violet: "#5b2bff", pink: "#ff6fae", mute: "#9a9aa3" };
const SANS = `font-family="'Inter','Segoe UI',-apple-system,Helvetica,Arial,sans-serif"`;
const MONO = `font-family="ui-monospace,'SF Mono',Menlo,Consolas,monospace"`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = (n) => n.toLocaleString("en");
const card = (id, w, h, bg, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${SANS}><clipPath id="k${id}"><rect width="${w}" height="${h}" rx="28"/></clipPath><g clip-path="url(#k${id})"><rect width="${w}" height="${h}" fill="${bg}"/>${body}</g></svg>`;
const mono = (x, y, s, fill, size = 13, anchor = "start") => `<text x="${x}" y="${y}" ${MONO} font-size="${size}" font-weight="700" letter-spacing="2" fill="${fill}" text-anchor="${anchor}">${esc(s).toUpperCase()}</text>`;
const star = (x, y, r, fill) => `<path transform="translate(${x},${y})" fill="${fill}" d="M0 ${-r} C${r * .12} ${-r * .12} ${r * .12} ${-r * .12} ${r} 0 C${r * .12} ${r * .12} ${r * .12} ${r * .12} 0 ${r} C${-r * .12} ${r * .12} ${-r * .12} ${r * .12} ${-r} 0 C${-r * .12} ${-r * .12} ${-r * .12} ${-r * .12} 0 ${-r}Z"/>`;
const rings = (cx, cy, from, to, step, stroke) => { let s = ""; for (let r = from; r <= to; r += step) s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${stroke}" stroke-width="1.5"/>`; return s; };
const wrap = (s, n) => { const out = [""]; for (const w of s.split(" ")) (out.at(-1) + " " + w).trim().length > n ? out.push(w) : (out[out.length - 1] = (out.at(-1) + " " + w).trim()); return out; };
const [first, ...rest] = cfg.name.split(" ");
const last = rest.join(" ");

const cards = {};

// Hero
cards.hero = card("h", 1000, 480, C.ink, `
  <radialGradient id="hv" cx="0.85" cy="0.4" r="0.6"><stop offset="0" stop-color="${C.violet}" stop-opacity="0.75"/><stop offset="1" stop-color="${C.violet}" stop-opacity="0"/></radialGradient>
  <rect width="1000" height="480" fill="url(#hv)"/>
  ${rings(830, 230, 130, 250, 24, "#ffffff14")}
  <rect x="580" y="270" width="150" height="120" rx="22" fill="${C.violet}" transform="rotate(-14 655 330)"/>
  <circle cx="835" cy="230" r="135" fill="${C.lime}"><animate attributeName="r" values="135;142;135" dur="5s" repeatCount="indefinite"/></circle>
  <circle cx="1000" cy="520" r="230" fill="${C.pink}"/>
  ${star(905, 335, 34, "#fff")}
  <rect x="730" y="40" width="226" height="34" rx="17" fill="${C.lime}"/>
  <circle cx="752" cy="57" r="5" fill="${C.ink}"><animate attributeName="opacity" values="1;.2;1" dur="1.6s" repeatCount="indefinite"/></circle>
  ${mono(766, 62, "Open to collab", C.ink, 12)}
  ${mono(48, 60, `github.com/${cfg.login}`, C.lime)}
  <text x="44" y="168" fill="${C.paper}" font-size="104" font-weight="900" letter-spacing="-4">${esc(first)}</text>
  <text x="44" y="268" fill="${C.lime}" font-size="${last.length > 9 ? 88 : 104}" font-weight="900" letter-spacing="-4">${esc(last)}</text>
  <text x="48" y="320" fill="#fff" font-size="28" font-weight="800" letter-spacing="-0.5">${esc(cfg.title)}</text>
  <text x="48" y="352" fill="#c9c9cf" font-size="17">${esc(cfg.subtitle)}</text>
  ${cfg.chips.map((c, i, a) => { const x = 48 + a.slice(0, i).reduce((s, t) => s + t.length * 8.4 + 42, 0); const w = c.length * 8.4 + 30; return `<rect x="${x}" y="374" width="${w}" height="34" rx="17" fill="#26262b"/><text x="${x + w / 2}" y="396" fill="#fff" font-size="14" font-weight="700" text-anchor="middle">${esc(c)}</text>`; }).join("")}
  ${mono(48, 448, [cfg.location, cfg.website.replace(/^https?:\/\//, "")].join("  •  "), "#e6e6ea", 13)}`);

// Languages (paper)
let lx = 40;
const bar = langs.map(([, v]) => { const w = (v.size / langSum) * 920; const r = `<rect x="${lx}" y="150" width="${w}" height="40" fill="${v.color}"/>`; lx += w; return r; }).join("");
cards.languages = card("l", 1000, 300, C.ink, `
  ${mono(40, 56, "Languages · recent repos", C.lime)}
  <text x="36" y="124" fill="${C.paper}" font-size="56" font-weight="900" letter-spacing="-2">${esc(langs[0]?.[0] || "")}<tspan fill="${C.mute}" font-size="28" font-weight="700" dx="14">${((langs[0]?.[1].size / langSum) * 100).toFixed(0)}% of my code</tspan></text>
  <clipPath id="lb"><rect x="40" y="150" width="920" height="40" rx="20"/></clipPath><g clip-path="url(#lb)">${bar}</g>
  ${langs.map(([n, v], i) => `<g transform="translate(${40 + i * 155},244)"><circle cx="7" cy="-6" r="7" fill="${v.color}"/><text x="22" fill="${C.paper}" font-size="16" font-weight="700">${esc(n)}</text>${mono(22, 22, `${((v.size / langSum) * 100).toFixed(1)}%`, C.mute, 12)}</g>`).join("")}`);

// Section header
cards["h-projects"] = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="90" viewBox="0 0 1000 90" ${SANS}>${star(22, 50, 18, C.violet)}<text x="52" y="66" fill="${C.violet}" font-size="44" font-weight="900" letter-spacing="-2">Featured projects</text></svg>`;

// Projects: rotate through bold backgrounds
const PAL = [[C.violet, "#fff", C.lime], [C.lime, C.ink, C.violet], [C.ink, C.paper, C.pink], [C.pink, C.ink, C.ink]];
projects.forEach((p, i) => {
  const [bg, fg, ac] = PAL[i % PAL.length];
  cards[`project-${p.repo.toLowerCase()}`] = card(`p${i}`, 330, 300, bg, `
    ${rings(330, 0, 40, 130, 30, fg === "#fff" || fg === C.paper ? "#ffffff22" : "#00000018")}
    ${mono(26, 46, String(i + 1).padStart(2, "0") + " · " + (p.primaryLanguage?.name || "Code"), fg, 12)}
    ${wrap(p.name, 12).slice(0, 2).map((l, j) => `<text x="24" y="${112 + j * 42}" fill="${fg}" font-size="40" font-weight="900" letter-spacing="-1.5">${esc(l)}</text>`).join("")}
    ${wrap(p.desc, 36).slice(0, 3).map((l, j) => `<text x="26" y="${196 + j * 20}" fill="${fg}" opacity=".8" font-size="14">${esc(l)}</text>`).join("")}
    <circle cx="282" cy="256" r="24" fill="${ac}"/><path d="M274 264 L290 248 M279 248 H290 V259" stroke="${ac === C.ink ? C.pink : bg === C.ink ? C.ink : bg}" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${mono(26, 262, `★ ${p.stargazerCount}`, fg, 12)}`);
});

// Experience (paper) + education (ink)
const exp = cfg.experience || [];
cards.experience = card("x", 490, 140 + exp.length * 96, C.paper, `
  ${mono(36, 56, "Experience", C.violet)}
  ${star(450, 50, 16, C.violet)}
  ${exp.map((e, i) => { const y = 108 + i * 96; return `
    <circle cx="44" cy="${y}" r="8" fill="${i ? C.ink : C.violet}"/>${i < exp.length - 1 ? `<line x1="44" y1="${y + 12}" x2="44" y2="${y + 84}" stroke="${C.ink}" stroke-opacity=".2" stroke-width="2"/>` : ""}
    <text x="68" y="${y + 6}" fill="${C.ink}" font-size="22" font-weight="900" letter-spacing="-0.5">${esc(e.company)}</text>
    ${mono(454, y + 4, e.when, C.ink, 11, "end")}
    <text x="68" y="${y + 30}" fill="${C.ink}" font-size="15" font-weight="600">${esc(e.role)} · ${esc(e.where)}</text>
    <text x="68" y="${y + 52}" fill="#55555c" font-size="13">${esc(e.stack)}</text>`; }).join("")}`);
const ed = cfg.education;
if (ed) cards.education = card("e", 490, 140 + exp.length * 96, C.ink, `
  <circle cx="490" cy="0" r="150" fill="${C.violet}"/>${rings(490, 0, 170, 260, 30, "#ffffff18")}
  ${mono(36, 56, "Education", C.lime)}
  ${wrap(ed.degree, 20).map((l, i) => `<text x="34" y="${126 + i * 40}" fill="${C.paper}" font-size="36" font-weight="900" letter-spacing="-1.5">${esc(l)}</text>`).join("")}
  <text x="36" y="${146 + wrap(ed.degree, 20).length * 40}" fill="${C.lime}" font-size="16" font-weight="700">${esc(ed.school)}</text>
  ${mono(36, 172 + wrap(ed.degree, 20).length * 40, ed.when, C.mute, 12)}
  ${(ed.extra || []).map((x, i) => { const y = 140 + exp.length * 96 - 40 - (ed.extra.length - 1 - i) * 44; return `<rect x="34" y="${y - 24}" width="${x.length * 9 + 32}" height="34" rx="17" fill="#26262b"/><text x="50" y="${y - 2}" fill="#fff" font-size="14" font-weight="700">${esc(x)}</text>`; }).join("")}`);

// Skills: one row per group, chips flow left to right
if (cfg.skills?.length) {
  const CH = [C.violet, C.lime, C.pink, C.paper];
  let y = 104;
  const rows = cfg.skills.map((g, gi) => {
    let x = 210, out = `${mono(40, y + 4, g.group, C.mute, 12)}`;
    const bg = CH[gi % CH.length], fg = bg === C.violet ? "#fff" : C.ink;
    for (const it of g.items) {
      const w = it.length * 8.6 + 30;
      if (x + w > 960) { x = 210; y += 44; }
      out += `<rect x="${x}" y="${y - 20}" width="${w}" height="32" rx="16" fill="${bg}"/><text x="${x + w / 2}" y="${y + 1}" fill="${fg}" font-size="14" font-weight="700" text-anchor="middle">${esc(it)}</text>`;
      x += w + 8;
    }
    y += 52;
    return out;
  }).join("");
  cards.skills = card("k", 1000, y + 8, C.ink, `${mono(40, 56, "Tech stack · what I build with", C.lime)}${star(950, 50, 18, C.lime)}${rows}`);
}

rmSync("profile/dist/cards", { recursive: true, force: true });
mkdirSync("profile/dist/cards", { recursive: true });
for (const [k, v] of Object.entries(cards)) writeFileSync(`profile/dist/cards/${k}.svg`, v);

const ver = (k) => createHash("sha1").update(cards[k] || "").digest("hex").slice(0, 8);
const img = (k, alt, w, href) => `<a href="${href}"><img src="profile/dist/cards/${k}.svg?v=${ver(k)}" width="${w}" alt="${esc(alt)}"></a>`;
const gh = `https://github.com/${cfg.login}`;
writeFileSync("README.md", `<!-- GENERATED by profile/src/readme.mjs. Edit profile/config.mjs, not README.md. -->

<div align="center">${img("hero", `${cfg.name}, ${cfg.title}`, "100%", cfg.website)}</div>

<p align="center"><img src="https://komarev.com/ghpvc/?username=${cfg.login}&label=PROFILE%20VIEWS&color=d4f55a&labelColor=0e0e10&style=flat-square" alt="Profile views"></p>

<div align="center">${img("experience", "Experience", "49%", cfg.linkedin || cfg.website)} ${cards.education ? img("education", "Education", "49%", cfg.linkedin || cfg.website) : ""}</div>

${cards.skills ? `<div align="center">${img("skills", "Tech stack: " + cfg.skills.flatMap((g) => g.items).join(", "), "100%", cfg.website)}</div>\n\n` : ""}<div align="center">${img("languages", `Top language: ${langs[0]?.[0]}`, "100%", `${gh}?tab=repositories`)}</div>

<div align="center">${img("h-projects", "Featured projects", "100%", `${gh}?tab=repositories`)}</div>

<div align="center">${projects.map((p) => img(`project-${p.repo.toLowerCase()}`, `${p.name}: ${p.desc}`, "32%", p.url)).join(" ")}</div>
`);
console.log(`ok: ${Object.keys(cards).length} cards, all-time ${allTime}, ${projects.length} public projects`);
