/* Day Zero's world: Pista the squirrel, the mountain, the seasons, acorns and badges. No personal data lives in this file. */
"use strict";
/* What each real move is worth. The same numbers are in tools/cheer_sync.py in the data repo; change both together. */
const ACORNS = { skip: 1, shortlist: 2, ask: 5, got: 10, apply: 20, follow: 5, talk: 50, no: 10, offer: 200 };
const CAMPS = [
  { at: 0, name: "Base camp", x: 62, y: 226, line: "Boots on. Snacks packed. Mostly snacks." },
  { at: 25, name: "Pine line", x: 166, y: 205, line: "Out of the village, into the trees." },
  { at: 80, name: "Frozen lake", x: 246, y: 173, line: "Walk like a penguin. Trust me." },
  { at: 160, name: "Cloud camp", x: 196, y: 138, line: "The view starts showing off here." },
  { at: 280, name: "The ridge", x: 240, y: 104, line: "Thin air, strong legs, no quitting." },
  { at: 450, name: "Summit camp", x: 222, y: 64, line: "One flag left to plant: the offer." },
];
const pastShort = (j) => !["review", "later", "skipped", "internal"].includes(j.status);
function acornsOf(j) {
  let n = 0;
  if (j.status === "skipped") n += ACORNS.skip;
  if (pastShort(j)) n += ACORNS.shortlist;
  if (j.referralAskedAt || j.referralStatus === "got") n += ACORNS.ask;
  if (j.referralStatus === "got") n += ACORNS.got;
  if (j.appliedAt) n += ACORNS.apply;
  n += (j.followUps || 0) * ACORNS.follow;
  if (["interview", "offer"].includes(j.status) || j.interviewAt) n += ACORNS.talk;
  if (j.status === "rejected") n += ACORNS.no;
  if (j.status === "offer" || j.offerAt) n += ACORNS.offer;
  return n;
}
const acornsIn = (list) => list.reduce((s, j) => s + acornsOf(j), 0);
const campIndex = (n) => CAMPS.reduce((k, c, i) => (n >= c.at ? i : k), 0);
/* Christmas runs 1 December to 6 January. After that the same world goes back to its everyday look by itself. */
function inSeason(t = Date.now()) { const d = new Date(t + 5.5 * 3600000); const m = d.getUTCMonth(), day = d.getUTCDate(); return m === 11 || (m === 0 && day <= 6); }

function pista(size, xmas, extra = "") {
  return `<svg ${extra} width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="Pista the squirrel">
    <path d="M42 90C8 92-2 52 14 30 25 14 46 20 43 36c-2 11-14 9-13 21 1 13 14 15 17 27z" fill="#a9541f"/>
    <path d="M36 84C15 80 10 52 21 36c6-9 16-8 15 0-1 8-13 10-12 23 1 11 10 16 14 24z" fill="#d98a4b"/>
    <ellipse cx="56" cy="74" rx="19" ry="20" fill="#c66d2d"/><ellipse cx="62" cy="77" rx="11" ry="14" fill="#ffe9cf"/>
    <path d="M47 34c-5-8-4-15-1-19 6 2 11 8 11 15zM66 30c0-8 4-14 8-16 4 5 4 13 0 20z" fill="#a9541f"/>
    <circle cx="61" cy="44" r="18" fill="#c66d2d"/><ellipse cx="68" cy="51" rx="11" ry="8" fill="#ffe9cf"/>
    <circle cx="66" cy="42" r="3.4" fill="#22140c"/><circle cx="67.3" cy="40.8" r="1.1" fill="#fff"/><ellipse cx="78" cy="47" rx="3" ry="2.4" fill="#22140c"/>
    <path d="M70 54q3 3 6 0" stroke="#22140c" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M44 60q16 9 33 1l1 6q-17 8-35 0z" fill="${xmas ? "#1d7a55" : "#2f7f9e"}"/><path d="M48 64l-5 15 8 2 4-14z" fill="${xmas ? "#15604a" : "#24677f"}"/>
    <ellipse cx="76" cy="75" rx="7" ry="8" fill="#e0a458"/><path d="M68 71q8-9 16 0z" fill="#6b3a17"/><path d="M76 66v-4" stroke="#6b3a17" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M62 72q6 0 9 5" stroke="#a9541f" stroke-width="6" stroke-linecap="round" fill="none"/>
    <ellipse cx="66" cy="93" rx="13" ry="5" fill="#a9541f"/>
    ${xmas ? `<path d="M44 32C46 14 62 6 76 14c8 5 10 12 8 18-5-6-9-6-9-4l1 5z" fill="#d3252f"/><path d="M42 34q17-12 37-4" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none"/><circle cx="84" cy="33" r="5.5" fill="#fff"/>` : ""}
  </svg>`;
}
const pine = (x, y, s, snow) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-40 13-18H7L18 0H-18L-7-18H-13z" fill="#0f4a3a"/><rect x="-3" width="6" height="7" fill="#4a2f1c"/>${snow ? `<path d="M0-40 7-28Q2-31-1-27-4-30-7-28zM-13-18h7q-3 4-8 5zM7-18q4 5 9 13-9-2-9-13z" fill="#eef7f6"/>` : ""}</g>`;
function spotFor(n) {
  const i = campIndex(n), a = CAMPS[i], b = CAMPS[i + 1];
  if (!b) return [a.x, a.y];
  const f = (n - a.at) / (b.at - a.at);
  return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f];
}
/* week: seven booleans, Monday first. Each lit bulb is a day she made a move. */
function scene(n, week, xmas) {
  const [px, py] = spotFor(n), here = campIndex(n);
  const bulbs = ["#ff5a52", "#ffd35c", "#5fe0a5", "#6cc6ff", "#ff8fc0", "#ffd35c", "#ff5a52"];
  const bx = (i) => 28 + i * 55.6, by = (i) => 12 + Math.sin(((i % 2 ? 0.75 : 0.4)) * Math.PI) * 9;
  const trail = CAMPS.map((c, i) => `${i ? "L" : "M"}${c.x} ${c.y}`).join("");
  return `<svg class="scene" viewBox="0 0 390 270" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Mountain trail. You are at ${CAMPS[here].name} with ${n} acorns.">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${xmas ? "#0c2f3f" : "#1f3a63"}"/><stop offset="1" stop-color="${xmas ? "#2f7d78" : "#e79a78"}"/></linearGradient>
      <linearGradient id="mt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9f5f6"/><stop offset="1" stop-color="${xmas ? "#9cc9cb" : "#8fa9b5"}"/></linearGradient><clipPath id="pk"><path d="M28 270 222 40 392 270z"/></clipPath></defs>
    <rect width="390" height="270" fill="url(#sky)"/>
    <g fill="#fff">${[[30, 60], [80, 40], [120, 76], [310, 58], [350, 86], [300, 34], [160, 36], [368, 44], [58, 100], [336, 122]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.1 : 1.8}" opacity="${i % 2 ? 0.6 : 0.9}"/>`).join("")}</g>
    <circle cx="292" cy="72" r="15" fill="#fff3cf"/><circle cx="285.5" cy="67.5" r="13.5" fill="${xmas ? "#164450" : "#4a4a70"}"/>
    <path d="M-10 270 78 120 128 190 170 150 250 270zM240 270 330 134 410 240v30z" fill="${xmas ? "#3f8c8b" : "#7f7f9c"}" opacity=".75"/>
    <path d="M28 270 222 40 392 270z" fill="url(#mt)"/><path d="M222 40 392 270H262L236 180 252 140 228 100z" fill="#5f9ea3" opacity=".45" clip-path="url(#pk)"/>
    <path d="M222 40 176 95q12-6 18 4 8-12 20 2 8-10 18 2 6-10 22 0z" fill="#fff"/>
    <ellipse cx="246" cy="180" rx="30" ry="6" fill="#d8f3fb" stroke="#fff" stroke-width="1.5"/>
    <path d="${trail}" fill="none" stroke="#7a4a2a" stroke-opacity=".35" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>
    ${CAMPS.map((c, i) => i === 0 ? "" : `<g transform="translate(${c.x} ${c.y})"><path d="M-7 3 0-9 7 3z" fill="${i <= here ? "#d3252f" : "#fff"}" stroke="${i <= here ? "#8e1620" : "#7ba9ad"}" stroke-width="1.2"/><path d="M-2 3 0-3 2 3z" fill="${i <= here ? "#ffd98a" : "#7ba9ad"}"/></g>`).join("")}
    <path d="M222 40V20" stroke="#5b3a22" stroke-width="2.4"/><path d="M222 20l17 5-17 6z" fill="#e8a91d"/>
    <path d="M-10 270v-34q60-22 130-8t150 4 130-10v48z" fill="#f3fafa"/><path d="M-10 270v-16q90-16 200-4t210-6v26z" fill="#fff"/>
    ${pine(20, 236, 0.9, xmas)}${pine(126, 246, 0.7, xmas)}${pine(290, 240, 0.85, xmas)}${pine(368, 246, 1.15, xmas)}
    <g transform="translate(312 208)"><path d="M0 16h42v24H0z" fill="#7a4326"/><path d="M-6 18 21-4 48 18z" fill="${xmas ? "#fff" : "#8c2f2a"}"/><path d="M-6 18 21-4 48 18l-4 3L21 2-2 21z" fill="#5b2f1a" opacity=".35"/><rect x="30" y="-6" width="6" height="12" fill="#5b2f1a"/><rect x="6" y="22" width="12" height="11" rx="1.5" fill="#ffd766"/><path d="M12 22v11M6 27.5h12" stroke="#7a4326" stroke-width="1.4"/><rect x="25" y="23" width="10" height="17" rx="1.5" fill="#4c2716"/>${xmas ? `<circle cx="30" cy="29" r="3.4" fill="none" stroke="#1f8a5b" stroke-width="2"/><circle cx="30" cy="32.4" r="1.3" fill="#d3252f"/>` : ""}</g>
    <path d="M-4 4Q28 26 55 14T112 14 168 14 224 14 280 14 336 14 396 6" fill="none" stroke="#0a2027" stroke-width="1.6"/>
    ${week.map((on, i) => `<g transform="translate(${bx(i)} ${by(i)})"><rect x="-2.4" y="0" width="4.8" height="5" fill="#0a2027"/>${on ? `<circle cy="11" r="12" fill="${bulbs[i]}" opacity=".28"/>` : ""}<path d="M0 4c5 0 6 5 4 9q-2 5-4 6-2-1-4-6C-6 9-5 4 0 4z" fill="${on ? bulbs[i] : "#4d6d73"}"/></g>`).join("")}
    <g transform="translate(${px - 25} ${py - 46})">${pista(50, xmas)}</g>
  </svg>`;
}
const snow = () => `<div class="snow" aria-hidden="true">${Array.from({ length: 22 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:-${(i * 1.7) % 9}s;animation-duration:${7 + (i % 5)}s;--s:${2 + (i % 3) * 1.5}px;--d:${(i % 2 ? 1 : -1) * (8 + (i % 4) * 6)}px"></i>`).join("")}</div>`;
const GIFT = [["#d3252f", "#a8161f", "#ffd35c"], ["#1d7a55", "#125a3e", "#ff9fb0"], ["#6b3fd4", "#4f2ba8", "#c6ff1a"]];
function gift(i, xmas) {
  const [a, b, r] = GIFT[i % 3];
  return `<svg viewBox="0 0 90 92" aria-hidden="true"><ellipse cx="45" cy="87" rx="34" ry="4" fill="#000" opacity=".12"/><path d="M12 40h66v40q0 6-6 6H18q-6 0-6-6z" fill="${a}"/><path d="M54 40h24v40q0 6-6 6H54z" fill="${b}" opacity=".6"/><rect x="39" y="40" width="12" height="46" fill="${r}"/><g class="lid"><rect x="7" y="27" width="76" height="16" rx="4" fill="${a}"/><rect x="7" y="38" width="76" height="5" fill="${b}" opacity=".6"/><rect x="39" y="27" width="12" height="16" fill="${r}"/>${xmas ? `<path d="M45 27C30 28 20 20 25 12c5-7 17 2 20 15C48 14 60 5 65 12c5 8-5 16-20 15z" fill="none" stroke="${r}" stroke-width="6" stroke-linejoin="round"/>` : `<circle cx="45" cy="22" r="7" fill="${r}"/>`}</g></svg>`;
}

/* Badges: each one marks a real first or a real habit. */
const BADGES = [
  ["Picky, proudly", "Skipped a job with a reason", (l) => l.some((j) => j.status === "skipped")],
  ["Ooh, that one", "First shortlist", (l) => l.some(pastShort)],
  ["Slid into the DMs", "Asked someone for a referral", (l) => l.some((j) => j.referralAskedAt)],
  ["Sent it", "First application", (l) => l.some((j) => j.appliedAt)],
  ["Double life", "Shortlisted in Core and in Sting", (l) => l.some((j) => pastShort(j) && j.track === "sting") && l.some((j) => pastShort(j) && j.track !== "sting")],
  ["Insider", "Got a referral", (l) => l.some((j) => j.referralStatus === "got")],
  ["Polite menace", "Followed up", (l) => l.some((j) => j.followUps > 0)],
  ["High five", "Five applications", (l) => l.filter((j) => j.appliedAt).length >= 5],
  ["Wild heart", "Applied to a wild card", (l) => l.some((j) => j.appliedAt && j.leap === "wild")],
  ["Thick fur", "Got a no and kept going", (l) => l.some((j) => j.status === "rejected")],
  ["They called", "First interview", (l) => l.some((j) => j.interviewAt || ["interview", "offer"].includes(j.status))],
  ["Flag planted", "An offer", (l) => l.some((j) => j.status === "offer" || j.offerAt)],
];
const ORN = ["#d3252f", "#e8a91d", "#6cc6ff", "#ff8fc0", "#6b3fd4", "#e8a91d", "#d3252f", "#6cc6ff", "#ff8fc0", "#e8a91d", "#d3252f", "#ffd35c"];
function tree(list) {
  const got = BADGES.map((b) => b[2](list));
  const at = [[150, 78], [126, 106], [170, 112], [148, 132], [104, 156], [186, 160], [132, 172], [160, 188], [84, 208], [206, 212], [118, 216], [150, 40]];
  return `<svg class="tree" viewBox="0 0 300 270" role="img" aria-label="Your tree with ${got.filter(Boolean).length} of ${BADGES.length} ornaments">
    <ellipse cx="150" cy="254" rx="110" ry="10" fill="#000" opacity=".1"/><rect x="138" y="230" width="24" height="24" rx="3" fill="#6b3f22"/>
    <path d="M150 128 236 236H64z" fill="#125a3e"/><path d="M150 84 216 176H84z" fill="#1a6f4d"/><path d="M150 46 196 118H104z" fill="#23855d"/>
    <path d="M150 128 236 236H176zM150 84 216 176H172zM150 46 196 118H166z" fill="#0b3f2c" opacity=".35"/>
    <path d="M118 104q34 18 62-4M100 160q50 24 104-6M80 220q70 26 142-6" stroke="#ffd98a" stroke-width="2.5" fill="none" stroke-dasharray="1 8" stroke-linecap="round"/>
    ${at.map(([x, y], i) => i === 11
      ? `<path d="M150 20l6 13 14 2-10 10 3 14-13-7-13 7 3-14-10-10 14-2z" fill="${got[11] ? "#ffd35c" : "none"}" stroke="${got[11] ? "#e8a91d" : "#8fb5a6"}" stroke-width="2" stroke-dasharray="${got[11] ? "none" : "3 3"}"/>`
      : got[i] ? `<circle cx="${x}" cy="${y}" r="10" fill="${ORN[i]}"/><path d="M${x - 5} ${y - 4}q2-4 6-4" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="${x - 2.5}" y="${y - 13}" width="5" height="4" fill="#e8a91d"/>`
        : `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#a9d3c2" stroke-opacity=".6" stroke-width="1.6" stroke-dasharray="3 3"/>`).join("")}</svg>`;
}

/* Pista talks. Cheeky about recruiters, never about her. */
const PISTA = {
  back: ["{d} days! I kept your spot and only ate some of the snacks.", "You're back. I've been guarding {u} jobs with my life. And one small nap.", "{d} days off. Good. Rested climbers climb better."],
  fresh: ["You were just here. Obsessed? Same.", "Two visits this close together. Recruiters should be nervous.", "Snow's good, legs are good. Three presents, five minutes."],
  done: ["Three opened, three decided. Go drink something hot.", "That's today done. I'm putting my feet up and so are you.", "All sorted. The mountain will still be here tomorrow. I checked."],
  start: ["Three presents a day. Not eighty. I hid the rest.", "Forget the big list. Open three, decide, leave.", "Small steps. That's literally how mountains work."],
};
