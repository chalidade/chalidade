// Draws the profile cards in README.md as SVG files.
//
//   node scripts/build.mjs --out dist/cards            # live data (needs GITHUB_TOKEN)
//   node scripts/build.mjs --out dist/cards --sample   # offline, data/sample.json
//
// Every card is one self-contained SVG: Geist is embedded as base64 so the text
// renders inside GitHub's <img> proxy, where no external font can load. Text
// widths come from fonts/widths.json (advance widths read out of the font),
// because SVG has no line wrapping of its own.

import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const OUT = args[args.indexOf('--out') + 1] || 'dist/cards'
const SAMPLE = args.includes('--sample')
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const read = (p) => fs.readFileSync(path.join(root, p))
const P = JSON.parse(read('data/profile.json'))
const WIDTHS = JSON.parse(read('fonts/widths.json'))
const FONT_SANS = read('fonts/geist-latin.woff2').toString('base64')
const FONT_MONO = read('fonts/geist-mono-latin.woff2').toString('base64')
const AVATAR = read('avatar.jpg').toString('base64')
const COVATOM = read('covatom.png').toString('base64')

// ---------- palette ----------
const C = {
  navy: '#0E1A33',
  navy2: '#16264A',
  blue: '#1677FF',
  blue2: '#0B5FD6',
  lime: '#C6F432',
  lime2: '#A9D91C',
  paper: '#F4F2EC',
  paper2: '#E9E6DD',
  ink: '#111111',
  mute: '#6B6F7B',
  white: '#FFFFFF',
}

// ---------- text measurement ----------
const nearest = (w) => [400, 500, 600, 700, 800].reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a))
function tw(str, size, weight = 400, mono = false, ls = 0) {
  const tbl = WIDTHS[mono ? 'mono' : 'sans'][nearest(weight)]
  let w = 0
  for (const ch of String(str)) w += tbl[ch] ?? tbl['n']
  return w * size + ls * Math.max(0, String(str).length - 1)
}
function fit(str, size, weight, maxW, mono = false, ls = 0) {
  str = String(str)
  if (tw(str, size, weight, mono, ls) <= maxW) return str
  let s = str
  while (s.length > 1 && tw(s + '…', size, weight, mono, ls) > maxW) s = s.slice(0, -1)
  return s.replace(/[\s,.;:·-]+$/, '') + '…'
}
function wrap(str, size, weight, maxW, maxLines = 2, mono = false) {
  const words = String(str).split(/\s+/)
  const lines = []
  let cur = ''
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w
    if (tw(next, size, weight, mono) <= maxW || !cur) cur = next
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    kept[maxLines - 1] = fit(kept[maxLines - 1] + ' ' + lines.slice(maxLines).join(' '), size, weight, maxW, mono)
    return kept
  }
  return lines
}

// ---------- svg primitives ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
function text(x, y, str, o = {}) {
  const { size = 16, weight = 400, fill = C.ink, mono = false, anchor = 'start', ls = 0, upper = false, op = 1 } = o
  const s = upper ? String(str).toUpperCase() : String(str)
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}"${mono ? ' class="m"' : ''}${
    anchor !== 'start' ? ` text-anchor="${anchor}"` : ''
  }${ls ? ` letter-spacing="${ls}"` : ''}${op !== 1 ? ` opacity="${op}"` : ''}>${esc(s)}</text>`
}
// small mono label, uppercase, letter-spaced
const label = (x, y, str, fill, o = {}) => text(x, y, str, { size: 11, weight: 500, fill, mono: true, upper: true, ls: 1.4, ...o })
function pill(x, y, str, { fill = 'none', stroke = C.white, color = C.white, size = 13, weight = 500, padX = 12, h = 28, op = 1 } = {}) {
  const w = tw(str, size, weight) + padX * 2
  return `<g opacity="${op}"><rect x="${x}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-opacity="${
    stroke === 'none' ? 0 : 0.35
  }"/>${text(x + padX, y + h / 2 + size * 0.36, str, { size, weight, fill: color })}</g>`
}
const pillW = (str, size = 13, weight = 500, padX = 12) => tw(str, size, weight) + padX * 2
// the "open" arrow in a circle, top right of linked cards
function arrow(x, y, { ring = C.ink, color = C.ink, r = 14 } = {}) {
  return `<g><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${ring}" stroke-opacity="0.25"/><path d="M${x - 4} ${y + 4} L${x + 4} ${y - 4} M${x - 2} ${y - 4} H${x + 4} V${y + 2}" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`
}
// faint concentric rings as the one decoration a card may carry
function rings(cx, cy, color, n = 4, r0 = 60, step = 36, op = 0.14) {
  let s = ''
  for (let i = 0; i < n; i++) s += `<circle cx="${cx}" cy="${cy}" r="${r0 + i * step}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="1.5"/>`
  return s
}
function card(name, w, h, bg, inner, { radius = 22, stroke } = {}) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(name)}">
<style>@font-face{font-family:'Geist';font-weight:100 900;src:url(data:font/woff2;base64,${FONT_SANS}) format('woff2')}@font-face{font-family:'Geist Mono';font-weight:100 900;src:url(data:font/woff2;base64,${FONT_MONO}) format('woff2')}text{font-family:'Geist',ui-sans-serif,system-ui,sans-serif}.m{font-family:'Geist Mono',ui-monospace,monospace}</style>
<defs><clipPath id="c"><rect width="${w}" height="${h}" rx="${radius}"/></clipPath></defs>
<rect width="${w}" height="${h}" rx="${radius}" fill="${bg}"${stroke ? ` stroke="${stroke}"` : ''}/>
<g clip-path="url(#c)">${inner}</g>
</svg>`
  fs.writeFileSync(path.join(OUT, name + '.svg'), svg)
}
const fmt = (n) => Number(n).toLocaleString('en-US')
const dshort = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()

// ---------- data ----------
async function gh(url, opts = {}) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  const r = await fetch(url, { ...opts, headers: { 'user-agent': 'chalidade-profile', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(opts.headers || {}) } })
  if (!r.ok) throw new Error(`${url} → ${r.status} ${await r.text()}`)
  return r
}
const gql = async (query, variables) => (await (await gh('https://api.github.com/graphql', { method: 'POST', body: JSON.stringify({ query, variables }) })).json()).data
const raw = async (repo, file) => (await gh(`https://raw.githubusercontent.com/${repo}/main/${file}`)).text()
const json = async (url) => (await gh(url)).json()

async function fetchLive() {
  const login = P.login
  const now = new Date()
  const from = new Date(now.getTime() - 365 * 864e5)
  const Q = `query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){
    followers{totalCount}
    contributionsCollection(from:$from,to:$to){
      totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions
      contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } }
    repositories(first:100,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false,orderBy:{field:PUSHED_AT,direction:DESC}){
      nodes{ name description url pushedAt stargazerCount isArchived primaryLanguage{name color}
        languages(first:10,orderBy:{field:SIZE,direction:DESC}){ edges{ size node{name color} } } } } } }`
  const d = (await gql(Q, { login, from: from.toISOString(), to: now.toISOString() })).user
  // all-time contributions, one year at a time (the calendar only spans a year)
  let allTime = 0
  for (let y = 2016; y <= now.getFullYear(); y++) {
    const a = new Date(Date.UTC(y, 0, 1)), b = y === now.getFullYear() ? now : new Date(Date.UTC(y, 11, 31, 23, 59, 59))
    const r = await gql(`query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){contributionCalendar{totalContributions}}}}`, {
      login, from: a.toISOString(), to: b.toISOString(),
    })
    allTime += r.user.contributionsCollection.contributionCalendar.totalContributions
  }
  const days = d.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays)
  // only repos that say what they are; data/profile.json can hide more
  const hide = new Set(P.hideRepos || [])
  const repos = d.repositories.nodes.filter((r) => r.name !== login && !r.isArchived && r.description && !hide.has(r.name))

  // toowl: count the registry's tools the way the site does, from ALL_TOOLS only
  const reg = await raw(P.toowl.repo, P.toowl.registry)
  const seg = reg.slice(reg.indexOf('const ALL_TOOLS: Tool[] = ['), reg.indexOf('const VARIANTS'))
  const tools = (seg.match(/^\s*slug: '/gm) || []).length
  const guides = (await json(`https://api.github.com/repos/${P.toowl.repo}/contents/${P.toowl.guidesDir}`)).filter((e) => e.type === 'dir').length
  const toolPrs = (await json(`https://api.github.com/search/issues?q=repo:${P.toowl.repo}+is:pr+is:merged&per_page=1`)).total_count

  // devlog: newest three entries by file name (YYYY-MM-DD-slug.md)
  const entries = (await json(`https://api.github.com/repos/${P.devlog.repo}/contents/${P.devlog.dir}`))
    .filter((e) => e.type === 'file' && /^\d{4}-\d{2}-\d{2}-.*\.md$/.test(e.name))
    .sort((a, b) => (a.name < b.name ? 1 : -1))
    .slice(0, 3)
  const writing = []
  for (const e of entries) {
    const md = await raw(P.devlog.repo, `${P.devlog.dir}/${e.name}`)
    const title = (md.match(/^#\s+(.+)$/m) || [, e.name])[1].trim()
    writing.push({ date: e.name.slice(0, 10), title, url: e.html_url })
  }

  // skill icons, inlined so the stack card is one file
  const stack = []
  for (const row of P.stack) {
    try {
      stack.push({ label: row.label, svg: await (await fetch(`https://skillicons.dev/icons?i=${row.icons}&perline=12`)).text(), n: row.icons.split(',').length })
    } catch {
      stack.push({ label: row.label, svg: null, n: row.icons.split(',').length, names: row.icons })
    }
  }

  return {
    generated: now.toISOString(),
    followers: d.followers.totalCount,
    lastYear: {
      total: d.contributionsCollection.contributionCalendar.totalContributions,
      commits: d.contributionsCollection.totalCommitContributions,
      prs: d.contributionsCollection.totalPullRequestContributions,
      reviews: d.contributionsCollection.totalPullRequestReviewContributions,
    },
    allTime,
    days,
    repos,
    toowl: { tools, guides, prs: toolPrs },
    writing,
    stack,
  }
}

function sampleData() {
  const now = new Date()
  const days = []
  for (let i = 364; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 864e5)
    days.push({ date: d.toISOString().slice(0, 10), contributionCount: i < 64 ? 3 + ((i * 7) % 9) : i < 120 && i % 3 ? 1 + (i % 4) : 0 })
  }
  const mk = (name, description, pushedAt, stargazerCount, lang, color, langs) => ({
    name, description, url: `https://github.com/chalidade/${name}`, pushedAt, stargazerCount, primaryLanguage: { name: lang, color }, languages: { edges: langs.map(([n, c, s]) => ({ size: s, node: { name: n, color: c } })) },
  })
  return {
    generated: now.toISOString(), followers: 4,
    lastYear: { total: 3407, commits: 702, prs: 284, reviews: 12 }, allTime: 3407, days,
    repos: [
      mk('tools', 'toowl: 320 free tools that run 100% in your browser.', '2026-12-18T10:00:00Z', 5, 'TypeScript', '#3178c6', [['TypeScript', '#3178c6', 2_400_000], ['CSS', '#563d7c', 90_000]]),
      mk('vigenco', 'HTML-to-video engine for product films.', '2026-12-18T08:00:00Z', 1, 'JavaScript', '#f1e05a', [['JavaScript', '#f1e05a', 300_000]]),
      mk('devlog', 'Public engineering log.', '2026-12-01T08:00:00Z', 2, null, null, []),
      mk('chalidade.github.io', 'Portfolio.', '2026-12-01T06:00:00Z', 0, 'HTML', '#e34c26', [['HTML', '#e34c26', 40_000], ['JavaScript', '#f1e05a', 12_000]]),
      mk('weeknoo', 'A website workspace.', '2026-11-21T06:00:00Z', 0, 'TypeScript', '#3178c6', [['TypeScript', '#3178c6', 500_000]]),
      mk('kitaberkembang', 'Store builder on WordPress Multisite.', '2026-11-13T06:00:00Z', 0, 'PHP', '#4F5D95', [['PHP', '#4F5D95', 700_000], ['JavaScript', '#f1e05a', 90_000]]),
    ],
    toowl: { tools: 320, guides: 75, prs: 201 },
    writing: [
      { date: '2026-12-01', title: 'toowl Is on WordPress.org', url: 'https://github.com/chalidade/devlog' },
      { date: '2026-12-01', title: 'toowl on the App Store', url: 'https://github.com/chalidade/devlog' },
      { date: '2026-11-28', title: 'On-device AI tools in toowl: vocal remover, transcription, upscaling', url: 'https://github.com/chalidade/devlog' },
    ],
    stack: P.stack.map((r) => ({ label: r.label, svg: null, n: r.icons.split(',').length, names: r.icons })),
  }
}

// ---------- derived numbers ----------
function streakOf(days) {
  // count back from today, allowing today to be empty so far
  let i = days.length - 1
  if (days[i].contributionCount === 0) i--
  let n = 0
  for (; i >= 0 && days[i].contributionCount > 0; i--) n++
  let best = 0, cur = 0
  for (const d of days) { cur = d.contributionCount > 0 ? cur + 1 : 0; best = Math.max(best, cur) }
  const active = days.filter((d) => d.contributionCount > 0).length
  return { current: n, best, active, pct: Math.round((active / days.length) * 100) }
}
function languagesOf(repos) {
  const cutoff = Date.now() - 365 * 864e5
  const sum = {}
  for (const r of repos) {
    if (new Date(r.pushedAt).getTime() < cutoff) continue
    for (const e of r.languages.edges) {
      const n = e.node.name
      sum[n] = sum[n] || { name: n, color: e.node.color || '#999', size: 0 }
      sum[n].size += e.size
    }
  }
  const all = Object.values(sum).sort((a, b) => b.size - a.size)
  const total = all.reduce((a, b) => a + b.size, 0) || 1
  const top = all.slice(0, 6).map((l) => ({ ...l, pct: (l.size / total) * 100 }))
  const rest = 100 - top.reduce((a, l) => a + l.pct, 0)
  if (rest > 0.5) top.push({ name: 'Other', color: '#C9C6BE', pct: rest })
  return top
}

// ---------- cards ----------
// a row of big number + small label, each column as wide as its content
function statRow(cols, y, fill, add) {
  let x = 28
  for (const [n, l] of cols) {
    add(text(x - 1, y, n, { size: 28, weight: 800, fill, ls: -1 }))
    add(text(x, y + 18, l, { size: 9.5, weight: 500, fill, mono: true, upper: true, ls: 0.8, op: 0.65 }))
    x += Math.max(tw(n, 28, 800, false, -1), tw(String(l).toUpperCase(), 9.5, 500, true, 0.8)) + 26
  }
}
function heroCard() {
  const w = 840, h = 352
  let s = ''
  s += rings(760, 60, C.lime, 5, 70, 40, 0.12)
  s += `<circle cx="690" cy="214" r="150" fill="${C.navy2}"/>`
  // avatar in a lime ring
  s += `<defs><clipPath id="av"><circle cx="690" cy="214" r="92"/></clipPath></defs>`
  s += `<circle cx="690" cy="214" r="100" fill="none" stroke="${C.lime}" stroke-width="3"/>`
  s += `<image href="data:image/jpeg;base64,${AVATAR}" x="598" y="122" width="184" height="184" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
  s += label(40, 46, `github.com/${P.login}`, C.lime)
  s += text(38, 118, P.name[0], { size: 64, weight: 800, fill: C.white, ls: -2.5 })
  s += text(38, 182, P.name[1], { size: 64, weight: 800, fill: C.lime, ls: -2.5 })
  s += text(40, 222, P.title, { size: 24, weight: 600, fill: C.white })
  s += text(40, 250, fit(P.tagline, 15, 400, 500), { size: 15, weight: 400, fill: C.white, op: 0.7 })
  let x = 40
  for (const r of P.roles) { s += pill(x, 268, r, { fill: 'rgba(255,255,255,0.08)', stroke: C.white, color: C.white, size: 13 }); x += pillW(r) + 8 }
  s += text(40, 316, `${P.location} · ${P.site} · ${P.email}`, { size: 12, weight: 400, fill: C.white, mono: true, op: 0.55 })
  // film pill, bottom right
  const f = 'Watch the 32 s film'
  const fw = pillW(f, 13, 600, 14) + 18
  s += `<g><rect x="${840 - 40 - fw}" y="282" width="${fw}" height="30" rx="15" fill="${C.lime}"/><path d="M${840 - 40 - fw + 14} 291 l8 6 -8 6z" fill="${C.navy}"/>${text(840 - 40 - fw + 28, 302, f, { size: 13, weight: 600, fill: C.navy })}</g>`
  card('hero', w, h, C.navy, s)
}

function workCard() {
  const w = 412, h = 316, W = P.work
  let s = rings(380, 40, C.white, 4, 50, 30, 0.12)
  s += label(28, 38, `work account · since 2021`, C.white, { op: 0.75 })
  s += text(26, 112, W.mergedPrs, { size: 68, weight: 800, fill: C.white, ls: -3 })
  s += text(28, 140, 'merged pull requests', { size: 20, weight: 600, fill: C.white })
  s += text(28, 162, `${W.lastYear} contributions in the last 12 months`, { size: 12, weight: 400, fill: C.white, mono: true, op: 0.75 })
  // bars per year
  const max = Math.max(...W.years.map((y) => y.n))
  const bx = 28, by = 262, bw = 56, gap = 14, bh = 70
  W.years.forEach((y, i) => {
    const hgt = Math.max(4, (y.n / max) * bh)
    const x = bx + i * (bw + gap)
    s += `<rect x="${x}" y="${by - hgt}" width="${bw}" height="${hgt}" rx="6" fill="${i === W.years.length - 1 ? C.lime : C.white}" opacity="${i === W.years.length - 1 ? 1 : 0.85}"/>`
    s += text(x + bw / 2, by - hgt - 7, fmt(y.n), { size: 11, weight: 500, fill: C.white, mono: true, anchor: 'middle', op: 0.9 })
    s += text(x + bw / 2, by + 18, `'${String(y.year).slice(2)}`, { size: 11, weight: 500, fill: C.white, mono: true, anchor: 'middle', op: 0.7 })
  })
  s += text(412 - 28, 38, `@${W.account}`, { size: 11, weight: 500, fill: C.white, mono: true, anchor: 'end', op: 0.55 })
  card('work', w, h, C.blue, s)
}

function streakCard(D) {
  const w = 412, h = 316
  const st = streakOf(D.days)
  let s = label(28, 38, 'public account · last 12 months', C.mute)
  // (ring sits top right, under the account label)
  s += text(26, 112, String(st.current), { size: 68, weight: 800, fill: C.ink, ls: -3 })
  const nx = 28 + tw(String(st.current), 68, 800, false, -3) + 12
  s += text(nx, 92, 'days', { size: 20, weight: 600, fill: C.ink })
  s += text(nx, 112, 'in a row', { size: 15, weight: 400, fill: C.mute })
  // ring: % of days active
  const cx = 352, cy = 92, r = 28, circ = 2 * Math.PI * r
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.paper2}" stroke-width="7"/>`
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.blue}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${((st.pct / 100) * circ).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>`
  s += text(cx, cy + 5, `${st.pct}%`, { size: 14, weight: 700, fill: C.ink, anchor: 'middle' })
  s += text(cx, cy + 46, 'days active', { size: 9.5, weight: 500, fill: C.mute, mono: true, anchor: 'middle', upper: true, ls: 1 })
  s += text(28, 152, `${fmt(D.lastYear.total)} contributions in the last year · ${fmt(D.allTime)} all time`, { size: 11, weight: 400, fill: C.mute, mono: true })
  s += text(28, 170, `${fmt(D.lastYear.commits)} commits · ${fmt(D.lastYear.prs)} PRs · longest streak ${st.best} days`, { size: 11, weight: 400, fill: C.mute, mono: true })
  // heatmap: 52 weeks × 7
  const days = D.days.slice(-364)
  const cell = 6.4, g = 1.6, x0 = 28, y0 = 192
  const max = Math.max(1, ...days.map((d) => d.contributionCount))
  days.forEach((d, i) => {
    const wk = Math.floor(i / 7), dy = i % 7
    const v = d.contributionCount
    const op = v === 0 ? 0 : 0.25 + 0.75 * Math.min(1, v / Math.max(3, max * 0.6))
    s += `<rect x="${(x0 + wk * (cell + g)).toFixed(1)}" y="${(y0 + dy * (cell + g)).toFixed(1)}" width="${cell}" height="${cell}" rx="1.5" fill="${v === 0 ? C.paper2 : C.blue}"${v ? ` fill-opacity="${op.toFixed(2)}"` : ''}/>`
  })
  s += text(28, 272, 'a year of days, oldest on the left', { size: 10, weight: 500, fill: C.mute, mono: true, upper: true, ls: 1 })
  s += text(412 - 28, 38, `@${P.login}`, { size: 11, weight: 500, fill: C.mute, mono: true, anchor: 'end' })
  card('streak', w, h, C.paper, s)
}

function covatomCard() {
  const w = 412, h = 354, V = P.covatom
  let s = `<circle cx="400" cy="330" r="150" fill="${C.navy2}"/>`
  s += `<image href="data:image/png;base64,${COVATOM}" x="28" y="28" width="56" height="56"/>`
  s += text(98, 56, 'Covatom', { size: 30, weight: 800, fill: C.white, ls: -1 })
  s += text(98, 76, 'formerly Saling Jaga · founder', { size: 11, weight: 500, fill: C.white, mono: true, op: 0.6 })
  s += text(28, 122, 'Chat, calls and SOS that keep', { size: 19, weight: 600, fill: C.lime })
  s += text(28, 146, 'working when the signal is gone.', { size: 19, weight: 600, fill: C.lime })
  s += text(28, 170, 'No internet, SIM or server. Android and iPhone.', { size: 13, weight: 400, fill: C.white, op: 0.7 })
  // three numbers
  const cols = [
    [String(V.prs), `merged PRs`],
    [V.downloadsWeekOne, 'downloads, week 1'],
    [V.threadsViews, 'Threads views'],
  ]
  statRow(cols, 222, C.white, (t) => (s += t))
  let x = 28
  for (const c of V.chips) { s += pill(x, 258, c, { fill: 'rgba(255,255,255,0.08)', stroke: C.white, color: C.white, size: 12, h: 26, padX: 10 }); x += pillW(c, 12, 500, 10) + 6 }
  // store badges
  const b = (x, y, ww, title) => `<g><rect x="${x}" y="${y}" width="${ww}" height="30" rx="8" fill="${C.white}"/>${text(x + ww / 2, y + 19, title, { size: 12, weight: 700, fill: C.navy, anchor: 'middle' })}</g>`
  s += b(28, 294, 100, 'Google Play') + b(136, 294, 90, 'App Store')
  s += text(412 - 28, 313, 'covatom.com', { size: 11, weight: 500, fill: C.white, mono: true, anchor: 'end', op: 0.6 })
  card('covatom', w, h, C.navy, s)
}

function toowlCard(D) {
  const w = 412, h = 354, T = D.toowl
  let s = rings(390, 300, C.navy, 5, 60, 34, 0.12)
  s += label(28, 38, 'toowl · counted from the registry today', C.navy, { op: 0.7 })
  s += text(26, 128, fmt(T.tools), { size: 96, weight: 800, fill: C.navy, ls: -5 })
  s += text(28, 158, 'free tools that run in the browser', { size: 19, weight: 600, fill: C.navy })
  s += text(28, 180, 'PDF, Office, image, video, audio, music, QR and developer work.', { size: 13, weight: 400, fill: C.navy, op: 0.75 })
  s += text(28, 198, 'Files never leave the device. New tools most days.', { size: 13, weight: 400, fill: C.navy, op: 0.75 })
  const cols = [[fmt(T.prs), 'merged PRs'], [fmt(T.guides), 'how-to guides'], ['3', 'stores']]
  statRow(cols, 246, C.navy, (t) => (s += t))
  let x = 28
  for (const c of P.toowl.stores) { s += pill(x, 282, c, { fill: C.navy, stroke: 'none', color: C.lime, size: 12, h: 26, padX: 10 }); x += pillW(c, 12, 500, 10) + 6 }
  s += text(412 - 28, 313, 'lab.covatom.com', { size: 11, weight: 500, fill: C.navy, mono: true, anchor: 'end', op: 0.65 })
  card('toowl', w, h, C.lime, s)
}

function languagesCard(D) {
  const w = 840, h = 162
  const langs = languagesOf(D.repos)
  const top = langs[0] || { name: '—', pct: 0 }
  let s = label(28, 38, 'top languages · public repos active in the last 12 months · by bytes', C.mute)
  s += text(26, 90, top.name, { size: 44, weight: 800, fill: C.ink, ls: -2 })
  s += text(28 + tw(top.name, 44, 800, false, -2) + 12, 90, `${Math.round(top.pct)}%`, { size: 24, weight: 700, fill: C.blue })
  // stacked bar
  const bx = 400, bw = 412, by = 62, bh = 14
  let x = bx
  langs.forEach((l, i) => {
    const ww = Math.max(2, (l.pct / 100) * bw) - (i < langs.length - 1 ? 2 : 0)
    s += `<rect x="${x.toFixed(1)}" y="${by}" width="${ww.toFixed(1)}" height="${bh}" rx="4" fill="${l.color}"/>`
    x += ww + 2
  })
  // legend, two rows
  let lx = bx, ly = 102
  langs.forEach((l, i) => {
    const t = `${l.name} ${l.pct < 1 ? '<1' : Math.round(l.pct)}%`
    const ww = tw(t, 12, 500, true) + 22
    if (lx + ww > bx + bw + 4) { lx = bx; ly += 22 }
    s += `<circle cx="${lx + 5}" cy="${ly - 4}" r="5" fill="${l.color}"/>` + text(lx + 16, ly, t, { size: 12, weight: 500, fill: C.ink, mono: true })
    lx += ww + 8
  })
  s += text(28, 128, 'Work code is in private repos and not counted here.', { size: 11, weight: 400, fill: C.mute, mono: true })
  card('languages', w, h, C.paper, s)
}

function sectionCard(name, title, note) {
  const w = 840, h = 60
  let s = `<rect x="28" y="22" width="4" height="18" rx="2" fill="${C.blue}"/>`
  s += text(44, 38, title, { size: 20, weight: 700, fill: C.ink, ls: -0.3 })
  s += text(840 - 28, 37, note, { size: 11, weight: 500, fill: C.mute, mono: true, anchor: 'end' })
  card(name, w, h, C.paper, s)
}

function repoCards(D) {
  const bands = [
    [C.blue, C.white], [C.navy, C.lime], [C.lime, C.navy],
    [C.navy, C.white], [C.lime, C.navy], [C.blue, C.white],
  ]
  D.repos.slice(0, 6).forEach((r, i) => {
    const w = 269, h = 164
    const [bg, fg] = bands[i % bands.length]
    let s = `<defs><clipPath id="b"><rect x="0" y="0" width="${w}" height="76"/></clipPath></defs>`
    s += `<rect x="0" y="0" width="${w}" height="76" fill="${bg}"/>`
    s += `<g opacity="0.22" clip-path="url(#b)">${rings(w - 20, 76, fg, 3, 24, 22, 1)}</g>`
    s += text(22, 58, r.name[0].toUpperCase(), { size: 44, weight: 800, fill: fg, ls: -2 })
    s += arrow(w - 26, 26, { ring: fg, color: fg, r: 13 })
    s += text(22, 108, fit(r.name, 18, 700, w - 44), { size: 18, weight: 700, fill: C.ink, ls: -0.3 })
    const meta = [r.primaryLanguage?.name, r.stargazerCount ? `★ ${r.stargazerCount}` : null].filter(Boolean).join(' · ')
    s += text(22, 132, fit(meta, 11, 500, 150, true), { size: 11, weight: 500, fill: C.ink, mono: true, op: 0.75 })
    s += text(w - 22, 132, dshort(r.pushedAt), { size: 10, weight: 500, fill: C.mute, mono: true, anchor: 'end', ls: 0.8 })
    card(`repo-${i + 1}`, w, h, C.paper, s)
  })
  return D.repos.slice(0, 6)
}

function writingCards(D) {
  D.writing.slice(0, 3).forEach((e, i) => {
    const w = 269, h = 162
    let s = text(22, 30, dshort(e.date), { size: 10, weight: 500, fill: C.blue, mono: true, ls: 1 })
    s += arrow(269 - 26, 26, { r: 12 })
    const lines = wrap(e.title, 17, 700, 269 - 44, 3)
    lines.forEach((l, j) => (s += text(22, 62 + j * 22, l, { size: 17, weight: 700, fill: C.ink, ls: -0.2 })))
    s += text(22, 134, 'devlog', { size: 10, weight: 500, fill: C.mute, mono: true, upper: true, ls: 1 })
    card(`writing-${i + 1}`, w, h, C.paper, s)
  })
}

function experienceCard() {
  const w = 412, h = 372
  let s = label(28, 38, 'experience', C.mute)
  s += text(412 - 28, 50, '8+', { size: 40, weight: 800, fill: C.blue, anchor: 'end', ls: -2 })
  s += text(412 - 28, 66, 'years building', { size: 10, weight: 500, fill: C.mute, mono: true, anchor: 'end', upper: true, ls: 1 })
  let y = 86
  P.experience.forEach((e, i) => {
    const last = i === P.experience.length - 1
    s += `<circle cx="36" cy="${y + 6}" r="${i === 0 ? 6 : 4}" fill="${i === 0 ? C.blue : C.paper}" stroke="${C.blue}" stroke-width="2"/>`
    if (!last) s += `<line x1="36" y1="${y + 14}" x2="36" y2="${y + 56}" stroke="${C.paper2}" stroke-width="2"/>`
    s += text(54, y + 11, fit(e.role, 15, 700, 240), { size: 15, weight: 700, fill: C.ink })
    s += text(412 - 28, y + 10, e.when, { size: 10, weight: 500, fill: C.mute, mono: true, anchor: 'end', upper: true, ls: 0.8 })
    s += text(54, y + 29, fit(`${e.org} · ${e.note}`, 12, 400, 330), { size: 12, weight: 400, fill: C.mute })
    y += 56
  })
  card('experience', w, h, C.paper, s)
}

function educationCard() {
  const w = 412, h = 372
  let s = label(28, 38, 'education', C.mute)
  const ed = P.education[0]
  s += `<rect x="28" y="52" width="356" height="62" rx="12" fill="${C.white}"/>`
  s += text(42, 76, fit(ed.degree, 14, 700, 320), { size: 14, weight: 700, fill: C.ink })
  s += text(42, 96, fit(`${ed.school} · ${ed.when}`, 12, 400, 320), { size: 12, weight: 400, fill: C.mute })
  s += label(28, 146, 'certifications', C.mute)
  s += text(412 - 28, 150, String(P.certifications.length), { size: 28, weight: 800, fill: C.blue, anchor: 'end', ls: -1 })
  let y = 170
  for (const c of P.certifications) {
    s += `<circle cx="34" cy="${y - 4}" r="3" fill="${C.blue}"/>`
    s += text(46, y, fit(c.name, 12.5, 500, 255), { size: 12.5, weight: 500, fill: C.ink })
    s += text(412 - 28, y, c.by, { size: 10, weight: 500, fill: C.mute, mono: true, anchor: 'end' })
    y += 21
  }
  s += label(28, y + 14, 'speaking and mentoring', C.mute)
  y += 36
  for (const c of P.speaking) {
    s += `<circle cx="34" cy="${y - 4}" r="3" fill="${C.lime2}"/>`
    s += text(46, y, fit(c.name, 12.5, 500, 210), { size: 12.5, weight: 500, fill: C.ink })
    s += text(412 - 28, y, c.by, { size: 10, weight: 500, fill: C.mute, mono: true, anchor: 'end' })
    y += 21
  }
  card('education', w, h, C.paper, s)
}

function stackCard(D) {
  const w = 840, rowH = 64
  const h = 72 + D.stack.length * rowH
  let s = label(28, 38, 'tech stack', C.mute)
  s += text(840 - 28, 37, `${D.stack.reduce((a, r) => a + r.n, 0)} tools, daily drivers`, { size: 11, weight: 500, fill: C.mute, mono: true, anchor: 'end' })
  D.stack.forEach((row, i) => {
    const y = 60 + i * rowH
    s += text(28, y + 26, row.label, { size: 10, weight: 600, fill: C.mute, mono: true, upper: true, ls: 1.2 })
    s += text(28, y + 42, String(row.n), { size: 12, weight: 500, fill: C.mute, mono: true })
    if (row.svg) {
      // skillicons returns one svg: 300 units per icon, 44px tall here
      const vb = (row.svg.match(/viewBox="([^"]+)"/) || [])[1] || `0 0 ${row.n * 300} 300`
      const [, , vw, vh] = vb.split(/\s+/).map(Number)
      const scale = 46 / vh
      const inner = row.svg
        .replace(/^[\s\S]*?<svg[^>]*>/, '')
        .replace(/<\/svg>\s*$/, '')
        .replace(/\bid="([^"]+)"/g, `id="s${i}-$1"`)
        .replace(/url\(#([^)]+)\)/g, `url(#s${i}-$1)`)
        .replace(/href="#([^"]+)"/g, `href="#s${i}-$1"`)
      s += `<svg x="120" y="${y + 8}" width="${(vw * scale).toFixed(1)}" height="46" viewBox="${vb}">${inner}</svg>`
    } else {
      s += text(120, y + 34, row.names.split(',').join(' · '), { size: 13, weight: 500, fill: C.ink })
    }
  })
  card('stack', w, h, C.paper, s)
}

function connectCards() {
  const glyph = {
    portfolio: `<circle cx="0" cy="0" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M-7 0h14M0-7c-3 3-3 11 0 14M0-7c3 3 3 11 0 14" stroke="currentColor" stroke-width="1.4" fill="none"/>`,
    linkedin: `<text x="0" y="4.5" text-anchor="middle" font-size="12" font-weight="800" fill="currentColor">in</text>`,
    threads: `<text x="0" y="5" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">@</text>`,
    email: `<rect x="-8" y="-5.5" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M-8-5l8 6 8-6" stroke="currentColor" stroke-width="1.6" fill="none"/>`,
    devlog: `<path d="M-6-7h9l4 4v10h-13z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M-3 0h7M-3 3.5h7" stroke="currentColor" stroke-width="1.4"/>`,
    medium: `<text x="0" y="5" text-anchor="middle" font-size="14" font-weight="800" fill="currentColor">M</text>`,
    covatom: `<circle cx="-3" cy="0" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="3" cy="0" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
    link: `<path d="M-2 2a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1.5 1.5M2-2a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1.5-1.5" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  }
  P.connect.forEach((c, i) => {
    const w = 198, h = 64
    let s = `<circle cx="32" cy="32" r="18" fill="${C.navy}"/><g transform="translate(32 32)" color="${C.white}">${glyph[c.key] || ''}</g>`
    s += text(60, 29, c.label, { size: 14, weight: 700, fill: C.ink })
    s += text(60, 45, fit(c.handle, 10, 400, 130, true), { size: 10, weight: 400, fill: C.mute, mono: true })
    card(`connect-${i + 1}`, w, h, C.paper, s)
  })
}

// ---------- README section ----------
function readmeBlock(D, repos) {
  const B = `https://raw.githubusercontent.com/${P.login}/${P.login}/output/cards`
  const img = (name, pct, alt) => `<img src="${B}/${name}.svg" width="${pct}" alt="${esc(alt)}">`
  const a = (href, inner) => `<a href="${href}">${inner}</a>`
  const row = (items) => `<p align="center">\n${items.join('\n')}\n</p>`
  const half = '49.3%', third = '32.6%', quarter = '24.2%', full = '100%'
  const T = D.toowl
  return [
    row([a(P.film, img('hero', full, `${P.name.join(' ')}, ${P.title}. Watch the intro film.`))]),
    row([a(`https://github.com/${P.work.account}`, img('work', half, 'Work account: 2,500+ merged pull requests since 2021')), a(`https://github.com/${P.login}`, img('streak', half, 'Public account streak and contributions'))]),
    row([img('section-building', full, 'Now building')]),
    row([a(P.covatom.url, img('covatom', half, 'Covatom: chat, calls and SOS that keep working when the signal is gone')), a(P.toowl.url, img('toowl', half, `toowl: ${T.tools} free tools that run in the browser`))]),
    row([img('languages', full, 'Top languages in public repos active in the last 12 months')]),
    row([img('section-shipped', full, 'Recently shipped')]),
    row(repos.slice(0, 3).map((r, i) => a(r.url, img(`repo-${i + 1}`, third, r.name)))),
    row(repos.slice(3, 6).map((r, i) => a(r.url, img(`repo-${i + 4}`, third, r.name)))),
    row([img('section-writing', full, 'Latest writing')]),
    row(D.writing.slice(0, 3).map((e, i) => a(e.url, img(`writing-${i + 1}`, third, e.title)))),
    row([img('experience', half, 'Experience'), img('education', half, 'Education and certifications')]),
    row([img('stack', full, 'Tech stack')]),
    row([img('section-connect', full, 'Connect')]),
    row(P.connect.slice(0, 4).map((c, i) => a(c.url, img(`connect-${i + 1}`, quarter, c.label)))),
    row(P.connect.slice(4, 8).map((c, i) => a(c.url, img(`connect-${i + 5}`, quarter, c.label)))),
    `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/${P.login}/${P.login}/output/github-snake-dark.svg">\n  <img src="https://raw.githubusercontent.com/${P.login}/${P.login}/output/github-snake.svg" alt="Contribution snake" width="100%">\n</picture>`,
    `<p align="center"><sub>Cards drawn by <a href="scripts/build.mjs">scripts/build.mjs</a> and refreshed daily by GitHub Actions · last run ${new Date(D.generated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · <a href="https://chalidade.github.io">portfolio</a> · <a href="https://chalidade.github.io/llms.txt">llms.txt</a></sub></p>`,
  ].join('\n\n')
}

// ---------- main ----------
fs.mkdirSync(OUT, { recursive: true })
const D = SAMPLE ? sampleData() : await fetchLive()
heroCard()
workCard()
streakCard(D)
sectionCard('section-building', 'Now building', 'two products, both live')
covatomCard()
toowlCard(D)
languagesCard(D)
sectionCard('section-shipped', 'Recently shipped', 'latest pushes · public repos')
const repos = repoCards(D)
sectionCard('section-writing', 'Latest writing', P.devlog.site.replace('https://', ''))
writingCards(D)
experienceCard()
educationCard()
stackCard(D)
sectionCard('section-connect', 'Connect', 'say hi anywhere')
connectCards()
const block = readmeBlock(D, repos)
fs.writeFileSync(path.join(OUT, 'README-block.md'), block)
// splice the block into README.md between the markers, so the card links follow the data
const readmePath = path.join(root, 'README.md')
if (fs.existsSync(readmePath)) {
  const md = fs.readFileSync(readmePath, 'utf8')
  const next = md.replace(/<!-- cards:start -->[\s\S]*<!-- cards:end -->/, `<!-- cards:start -->\n${block}\n<!-- cards:end -->`)
  if (next !== md) {
    fs.writeFileSync(readmePath, next)
    console.log('README.md updated')
  }
}
fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify({ generated: D.generated, toowl: D.toowl, lastYear: D.lastYear, allTime: D.allTime, streak: streakOf(D.days) }, null, 2))
console.log(`cards → ${OUT} (${fs.readdirSync(OUT).filter((f) => f.endsWith('.svg')).length} svg, ${SAMPLE ? 'sample' : 'live'} data)`)
