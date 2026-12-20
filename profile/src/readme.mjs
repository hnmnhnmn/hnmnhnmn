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

const { user: u } = await gql(`query($l:String!){user(login:$l){createdAt
  contributionsCollection{restrictedContributionsCount contributionCalendar{totalContributions weeks{contributionDays{contributionCount date}}}}
  repositories(first:100,ownerAffiliations:OWNER,isFork:false){totalCount nodes{languages(first:10){edges{size node{name color}}}}}}}`, { l: cfg.login });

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
const L = {};
for (const r of u.repositories.nodes) for (const e of r.languages.edges)
  (L[e.node.name] ??= { size: 0, color: e.node.color || "#888" }).size += e.size;
const langs = Object.entries(L).sort((a, b) => b[1].size - a[1].size).slice(0, 6);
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

// Contributions (violet)
const maxM = Math.max(1, ...months.map((m) => m.n));
cards.stats = card("s", 490, 420, C.violet, `
  ${rings(470, 40, 40, 200, 26, "#ffffff22")}
  ${mono(36, 56, `GitHub · since ${since}`, "#e9e4ff")}
  <text x="32" y="168" fill="#fff" font-size="${fmt(allTime).length > 5 ? 96 : 112}" font-weight="900" letter-spacing="-5">${fmt(allTime)}</text>
  <text x="36" y="212" fill="#fff" font-size="26" font-weight="800" letter-spacing="-0.5">contributions, all time</text>
  ${mono(36, 242, `+${fmt(year)} in the last 12 months`, "#e9e4ff", 13)}
  ${star(420, 250, 22, C.lime)}
  ${months.map((m, i) => { const x = 36 + i * 36, h = 8 + (m.n / maxM) * 92, top = m.n === maxM && m.n > 0; return `<rect x="${x}" y="${370 - h}" width="26" height="${h}" rx="6" fill="${top ? C.lime : "#ffffff55"}"/>${mono(x + 13, 396, m.l, "#e9e4ff", 11, "middle")}`; }).join("")}`);

// Streak (lime)
const pct = Math.round((active / Math.max(1, days.length)) * 100);
const R = 50, circ = 2 * Math.PI * R;
const dots = days.slice(-252).map((d, i) => `<circle cx="${40 + (i % 42) * 10}" cy="${338 + Math.floor(i / 42) * 10}" r="3" fill="${C.ink}" opacity="${d.contributionCount ? 1 : 0.18}"/>`).join("");
cards.streak = card("t", 490, 420, C.lime, `
  <path d="M300 40 q15 -12 30 0 t30 0 t30 0 t30 0 t30 0" fill="none" stroke="${C.ink}" stroke-width="3" opacity=".6"/>
  ${mono(36, 56, "Streak · last 12 months", C.ink)}
  <text x="30" y="196" fill="${C.ink}" font-size="${String(best).length > 2 ? 110 : 150}" font-weight="900" letter-spacing="-6">${best}</text>
  <text x="${String(best).length > 2 ? 230 : 210}" y="138" fill="${C.ink}" font-size="30" font-weight="800">days</text>
  <text x="${String(best).length > 2 ? 230 : 210}" y="170" fill="${C.ink}" font-size="22" font-weight="600">in a row.</text>
  <circle cx="400" cy="140" r="${R}" fill="none" stroke="${C.ink}" stroke-opacity=".15" stroke-width="12"/>
  <circle cx="400" cy="140" r="${R}" fill="none" stroke="${C.ink}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(circ * pct) / 100} ${circ}" transform="rotate(-90 400 140)"/>
  <text x="400" y="150" fill="${C.ink}" font-size="28" font-weight="900" text-anchor="middle">${pct}%</text>
  ${mono(452, 222, "Days active", C.ink, 11, "end")}
  <rect x="32" y="246" width="250" height="56" rx="28" fill="${C.ink}"/>
  <text x="157" y="283" fill="${C.lime}" font-size="26" font-weight="900" text-anchor="middle" letter-spacing="-0.5">${pct > 50 ? "Always Shipping" : "Keep Building"}</text>
  ${mono(300, 262, "Coding personality", C.ink, 10)}
  <text x="300" y="282" fill="${C.ink}" font-size="13" font-weight="600">active on ${active} of the</text>
  <text x="300" y="298" fill="${C.ink}" font-size="13" font-weight="600">last ${days.length} days</text>
  ${dots}`);

// Languages (paper)
let lx = 40;
const bar = langs.map(([, v]) => { const w = (v.size / langSum) * 920; const r = `<rect x="${lx}" y="150" width="${w}" height="40" fill="${v.color}"/>`; lx += w; return r; }).join("");
cards.languages = card("l", 1000, 300, C.ink, `
  ${mono(40, 56, "Languages · by bytes written", C.lime)}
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

// WakaTime (all time). Uses API key if present, else public username stats.
let waka = null;
try {
  const key = process.env.WAKATIME_API_KEY;
  const who = key ? "current" : cfg.wakatime;
  if (who) {
    const r = await fetch(`https://wakatime.com/api/v1/users/${who}/stats/all_time`, key ? { headers: { Authorization: `Basic ${Buffer.from(key).toString("base64")}` } } : {});
    if (r.ok) waka = (await r.json()).data;
  }
} catch {}
if (waka?.total_seconds) {
  const hrs = Math.round(waka.total_seconds / 3600);
  const top = (waka.languages || []).slice(0, 4);
  const max = Math.max(1, ...top.map((l) => l.total_seconds));
  cards.wakatime = card("w", 490, 420, C.pink, `
    ${rings(0, 420, 60, 260, 30, "#00000014")}
    ${mono(36, 56, "WakaTime · all time", C.ink)}
    <text x="30" y="168" fill="${C.ink}" font-size="${fmt(hrs).length > 5 ? 96 : 112}" font-weight="900" letter-spacing="-5">${fmt(hrs)}</text>
    <text x="36" y="210" fill="${C.ink}" font-size="26" font-weight="800">hours of coding tracked</text>
    ${top.map((l, i) => { const y = 256 + i * 40; return `<text x="36" y="${y}" fill="${C.ink}" font-size="15" font-weight="700">${esc(l.name)}</text><rect x="160" y="${y - 14}" width="240" height="16" rx="8" fill="#00000018"/><rect x="160" y="${y - 14}" width="${(l.total_seconds / max) * 240}" height="16" rx="8" fill="${C.ink}"/>${mono(452, y, `${Math.round(l.total_seconds / 3600)}h`, C.ink, 12, "end")}`; }).join("")}`);
}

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

const img = (k, alt, w, href) => `<a href="${href}"><img src="profile/dist/cards/${k}.svg" width="${w}" alt="${esc(alt)}"></a>`;
const gh = `https://github.com/${cfg.login}`;
writeFileSync("README.md", `<!-- GENERATED by profile/src/readme.mjs. Edit profile/config.mjs, not README.md. -->

<div align="center">${img("hero", `${cfg.name}, ${cfg.title}`, "100%", cfg.website)}</div>

<p align="center"><img src="https://komarev.com/ghpvc/?username=${cfg.login}&label=PROFILE%20VIEWS&color=d4f55a&labelColor=0e0e10&style=flat-square" alt="Profile views"></p>

<div align="center">${img("stats", `${allTime} contributions all time`, "49%", gh)} ${img("streak", `${best}-day longest streak`, "49%", gh)}</div>

${cards.wakatime ? `<div align="center">${img("wakatime", "WakaTime coding hours", "49%", `https://wakatime.com/@${cfg.wakatime || ""}`)}</div>\n\n` : ""}<div align="center">${img("experience", "Experience", "49%", cfg.linkedin || cfg.website)} ${cards.education ? img("education", "Education", "49%", cfg.linkedin || cfg.website) : ""}</div>

${cards.skills ? `<div align="center">${img("skills", "Tech stack: " + cfg.skills.flatMap((g) => g.items).join(", "), "100%", cfg.website)}</div>\n\n` : ""}<div align="center">${img("languages", `Top language: ${langs[0]?.[0]}`, "100%", `${gh}?tab=repositories`)}</div>

<div align="center">${img("h-projects", "Featured projects", "100%", `${gh}?tab=repositories`)}</div>

<div align="center">${projects.map((p) => img(`project-${p.repo.toLowerCase()}`, `${p.name}: ${p.desc}`, "32%", p.url)).join(" ")}</div>
`);
console.log(`ok: ${Object.keys(cards).length} cards, all-time ${allTime}, ${projects.length} public projects`);
