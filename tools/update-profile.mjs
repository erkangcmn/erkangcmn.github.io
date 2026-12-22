// GitHub profilindeki açık bilgileri public/data/profile.json'a yazar. .github/workflows/profile.yml her gün çalıştırır.
// Elle: GITHUB_TOKEN=$(gh auth token) node tools/update-profile.mjs
import { readFile, writeFile } from "node:fs/promises";

const USER = "erkangcmn", FILE = new URL("../public/data/profile.json", import.meta.url);
const old = await readFile(FILE, "utf8").then(JSON.parse).catch(() => ({}));
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

const query = `query($u:String!){ user(login:$u){ name bio followers{totalCount}
  repositories(privacy:PUBLIC, ownerAffiliations:OWNER, isFork:false, first:20, orderBy:{field:PUSHED_AT,direction:DESC}){ totalCount nodes{ name url description homepageUrl pushedAt stargazerCount isArchived primaryLanguage{name} } }
  contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount contributionLevel } } } } } }`;
const res = await fetch("https://api.github.com/graphql", { method: "POST", headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-updater" }, body: JSON.stringify({ query, variables: { u: USER } }) });
const { data, errors } = await res.json();
if (!data?.user) throw new Error("GitHub API yanıt vermedi: " + JSON.stringify(errors || res.status));
const u = data.user, cal = u.contributionsCollection.contributionCalendar;

/** Rozetlerin API'si yok, profil sayfasından okunur. Sayfa değişir de okunamazsa eski liste korunur. */
async function badges() {
  const html = await fetch(`https://github.com/${USER}?tab=achievements`, { headers: { "User-Agent": "profile-updater" } }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  const out = new Map();
  for (const m of html.matchAll(/assets\/([a-z0-9-]+)\.png"[^>]*alt="Achievement: ([^"]+)"[^>]*>([\s\S]{0,400})/g)) {
    const slug = m[2].toLowerCase().replace(/[^a-z0-9]+/g, "-"), tier = m[3].split("<img")[0].match(/achievement-tier-label[^>]*>\s*(x\d+)/);
    if (!out.has(slug)) out.set(slug, { slug, name: m[2], img: m[1], ...(tier && { tier: tier[1] }) });
  }
  return out.size ? [...out.values()] : old.badges || [];
}

const next = {
  updatedAt: "", name: u.name || USER, bio: (u.bio || "").replace(/\s+/g, " ").trim(), followers: u.followers.totalCount, publicRepos: u.repositories.totalCount,
  repos: u.repositories.nodes.filter((r) => !r.isArchived && r.name !== USER && r.name !== `${USER}.github.io`).slice(0, 6).map((r) => ({ name: r.name, url: r.url, description: r.description || "", homepage: r.homepageUrl || "", language: r.primaryLanguage?.name || "", stars: r.stargazerCount, pushedAt: r.pushedAt })),
  contributions: { total: cal.totalContributions, days: cal.weeks.flatMap((w) => w.contributionDays).map((d) => [d.date, d.contributionCount, LEVEL[d.contributionLevel]]) },
  badges: await badges(),
};
if (JSON.stringify({ ...old, updatedAt: "" }) === JSON.stringify(next)) console.log("Değişiklik yok.");
else { next.updatedAt = new Date().toISOString(); await writeFile(FILE, JSON.stringify(next) + "\n"); console.log(`Yazıldı: ${next.contributions.total} katkı, ${next.badges.length} rozet, ${next.repos.length} depo.`); }
