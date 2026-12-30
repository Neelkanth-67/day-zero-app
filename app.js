/* Day Zero mobile app. Data lives in a private GitHub repo; this page reads and writes it with the person's own access key. */
"use strict";
const VERSION = "2.1";
const CFG = {
  owner: "Neelkanth-67",
  repo: "day-zero-data",
  users: { sanjana: { name: "Sanjana", nick: "Mountain squirrel", path: "sanjana/jobs.json", profile: "sanjana/profile.json" } },
  defaultUser: "sanjana",
};
const STAGES = [
  { key: "new", label: "New", title: "New jobs" },
  { key: "referral", label: "Referral", title: "Get a referral first" },
  { key: "apply", label: "Apply", title: "To apply" },
  { key: "applied", label: "Applied", title: "Applied, waiting" },
  { key: "talks", label: "Talks", title: "Interviews and offers" },
  { key: "closed", label: "Closed", title: "Skipped and not selected" },
];
const SKIP_REASONS = ["Pay too low", "Wrong location", "Too junior", "Too senior", "Not my kind of role", "Company not for me", "Role closed", "Already applied", "Other"];
const OUT_REASONS = ["No reply", "Rejected after screening", "Rejected after interview", "Role closed or on hold", "I withdrew", "Other"];
const SELF_APPLY = ["Easy Apply", "Naukri Apply", "iimjobs Apply"];
const DAY = 86400000;
const TRACKS = { core: { label: "Core", sub: "Transfer pricing, in-house and GCC" }, sting: { label: "Sting Energy", sub: "Experimental: travel, ESG, impact" } };
const PATHS = { "travel-industry": "Travel industry", "work-travel": "Travel for work", remote: "Remote", impact: "Impact" };
/* Sting Energy shows the size of the leap instead of a score. */
const LEAP = { easy: ["Easy", "Easy switch", "Uses your CA skills directly"], stretch: ["Stretch", "Stretch", "Some new skills; your background carries you"], wild: ["Wild", "Wild card", "Pure passion pick"] };
const leapOf = (j) => (LEAP[j.leap] ? j.leap : (scoreOf(j) ?? 0) >= 70 ? "easy" : "stretch");
const isSting = (j) => trackOf(j) === "sting";
const REF_LABEL = { got: "Got referral", asked: "Asked, waiting", none: "Not required", nocontact: "No contact found" };

const $ = (s, el = document) => el.querySelector(s);
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

/* ---------- fun ---------- */
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const GREET = ["Hi {n}", "Morning, {n}", "Back again, {n}?", "Oh look, it's {n}", "Hey {n}"];
const T = {
  shortlist: ["Shortlisted. Now go charm a referrer.", "Into Referral it goes. Someone at this company owes you a favour, find them.", "Shortlisted. Big move. Bigger if you actually apply."],
  later: ["Parked. It'll be here, judging you quietly.", "Later it is. Later is not a strategy, but fine."],
  skip: ["Skipped. Their loss, probably.", "Next. You have standards."],
  applied: ["Applied! Recruiters, brace yourselves.", "Sent. Inbox, do your thing.", "Application out. Look at you, being employable."],
  refgot: ["Referral secured. Insider status unlocked. Apply within 24 hours.", "You got a referral. Networking, who knew. 24 hours to apply."],
  refmove: ["Moved to Apply. Clock's ticking: 24 hours.", "No referral, no problem. 24 hours to apply."],
  asked: ["Asked. Now wait 2–3 days and pretend you're not checking.", "Asked. Patience, grasshopper. 2–3 days."],
  interview: ["Interview! Iron the good blazer.", "They want to talk to you. Of course they do."],
  offer: ["An OFFER. Ganesh is going to be so annoyed.", "Offer received. Victory lap permitted."],
  followed: ["Followed up. Polite persistence: 1, silence: 0.", "Nudge sent. Next one in 7 days."],
};
const say = (k) => pick(T[k]);
function streakOf(list) {
  const days = new Set(list.filter((j) => j.appliedAt).map((j) => isoDate(ts(j.appliedAt))));
  let n = 0, t = Date.now();
  if (!days.has(isoDate(t))) t -= DAY;
  while (days.has(isoDate(t))) { n++; t -= DAY; }
  return n;
}
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div"); box.className = "confetti"; box.setAttribute("aria-hidden", "true");
  const cols = ["#4361ee", "#c6ff1a", "#ff4d8d", "#ffcc33", "#4dffa6"];
  for (let i = 0; i < 40; i++) { const e = document.createElement("i"); e.style.left = Math.random() * 100 + "vw"; e.style.background = cols[i % cols.length]; e.style.animationDelay = Math.random() * 0.3 + "s"; e.style.setProperty("--x", (Math.random() * 120 - 60) + "px"); box.appendChild(e); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 2200);
}

/* ---------- state ---------- */
const urlUser = new URLSearchParams(location.search).get("u");
if (urlUser && CFG.users[urlUser]) ls.set("dz.user", urlUser);
const USER = CFG.users[ls.get("dz.user", CFG.defaultUser)] ? ls.get("dz.user", CFG.defaultUser) : CFG.defaultUser;
const ME = CFG.users[USER];
const S = {
  token: ls.get("dz.token", ""),
  doc: ls.get("dz.cache." + USER, null),
  sha: null,
  tab: "today", stage: ls.get("dz.stage", "new"), look: ls.get("dz.look", "auto"),
  cheers: ls.get("dz.cheers." + USER, []), prof: ls.get("dz.prof." + USER, null),
  newView: ls.get("dz.newView", "swipe"),
  track: ls.get("dz.track", "core") === "sting" ? "sting" : "core",
  seen: new Set(ls.get("dz.seen." + USER, [])),
  loading: false, loadedAt: 0, pending: 0, open: null,
};

/* ---------- helpers ---------- */
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
const safeUrl = (u) => typeof u === "string" && /^https:\/\//i.test(u);
const ts = (v) => { if (!v) return null; const t = new Date(v).getTime(); return Number.isFinite(t) ? t : null; };
function day(v) { const t = ts(v); return t === null ? "" : new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" }); }
function when(t) { return new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); }
function ago(v) { const t = ts(v); if (t === null) return ""; const d = Math.floor((Date.now() - t) / DAY); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; }
function span(ms) { const h = Math.round(ms / 3600000); return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`; }
const isoDate = (t) => new Date(t + 5.5 * 3600000).toISOString().slice(0, 10);
const allJobs = () => (S.doc && Array.isArray(S.doc.jobs) ? S.doc.jobs : []);
const trackOf = (j) => (j.track === "sting" ? "sting" : "core");
/* One dashboard per job: desk roles (CA, tax, finance, incl. at travel companies) in Core; roles with travel or a career switch in Sting Energy. */
const tracksOf = (j) => [trackOf(j)];
const jobs = () => allJobs().filter((j) => tracksOf(j).includes(S.track));
const byId = (id) => allJobs().find((j) => j.id === id);
const scoreOf = (j) => (typeof j.score === "number" ? Math.round(j.score) : null);
function stageOf(j) {
  switch (j.status) {
    case "referral": return "referral";
    case "approved": case "applying": case "needs_you": return "apply";
    case "submitted": return "applied";
    case "interview": case "offer": return "talks";
    case "rejected": case "skipped": return "closed";
    default: return "new";
  }
}
function applyBy(j) { const d = ts(j.applyFrom || j.decidedAt); return d === null ? null : d + DAY; }
function isDue(j) { return j.status === "submitted" && j.followUpOn && j.followUpOn <= isoDate(Date.now()); }
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 2600); }

/* ---------- GitHub storage ---------- */
function b64enc(str) { const bytes = new TextEncoder().encode(str); let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
function b64dec(b64) { const bin = atob(b64.replace(/\s/g, "")); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); }
async function gh(method, body, path = ME.path) {
  const res = await fetch(`https://api.github.com/repos/${CFG.owner}/${CFG.repo}/contents/${path}`, {
    method, cache: "no-store",
    headers: { Authorization: `Bearer ${S.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res;
}
async function fetchDoc() {
  const res = await gh("GET");
  if (res.status === 401) throw Object.assign(new Error("key"), { code: "key" });
  if (res.status === 403) throw Object.assign(new Error("perm"), { code: "perm" });
  if (res.status === 404) throw Object.assign(new Error("missing"), { code: "missing" });
  if (!res.ok) throw new Error("GitHub said " + res.status);
  const j = await res.json();
  const doc = JSON.parse(b64dec(j.content));
  if (!Array.isArray(doc.jobs)) doc.jobs = [];
  return { doc, sha: j.sha };
}
async function load(quiet) {
  if (S.loading) return;
  S.loading = true; if (!quiet) render();
  try {
    const { doc, sha } = await fetchDoc();
    const ahead = mergeLocal(doc); S.sha = sha; S.loadedAt = Date.now();
    ls.set("dz.cache." + USER, S.doc);
    loadExtras();
    if (ahead && !S.pending) push("synced changes kept on her phone");
  } catch (e) {
    if (e.code === "key") keyDied();
    else toast(navigator.onLine ? "Couldn't refresh. Showing saved data." : "You're offline. Showing saved data.");
  } finally { S.loading = false; render(); }
}
/* One save at a time. Each save re-applies the change on the newest file, so a scan writing at the same moment is never overwritten. */
let chain = Promise.resolve();
function saveJob(id, patch, msg) {
  const j = byId(id); if (!j) return;
  const was = acornsIn(allJobs());
  Object.assign(j, patch, { updatedAt: new Date().toISOString() });
  celebrate(was, acornsIn(allJobs()));
  ls.set("dz.cache." + USER, S.doc);
  push(msg);
}
/* A save that can't get through stays in the phone's cache. The next load (reopen, refresh or back online) sends it. */
function push(msg) {
  S.pending++; render();
  chain = chain.then(async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt > 0 || !S.sha) { const fresh = await fetchDoc(); S.sha = fresh.sha; mergeLocal(fresh.doc); }
      const res = await gh("PUT", { message: `${ME.name}: ${msg}`, content: b64enc(JSON.stringify(S.doc, null, 1)), sha: S.sha });
      if (res.ok) { S.sha = (await res.json()).content.sha; return; }
      if (res.status === 401) throw Object.assign(new Error("key"), { code: "key" });
      if (res.status !== 409 && res.status !== 422) throw new Error("GitHub said " + res.status);
    }
    throw new Error("busy");
  }).catch((e) => { if (e.code === "key") keyDied(); else toast(navigator.onLine ? "Not saved yet. It's kept on this phone and will try again." : "You're offline. Kept on this phone, saves when you're back."); })
    .finally(() => { S.pending--; render(); });
}
/* Keep the newest file from GitHub, then lay this phone's unsaved edits on top (newest updatedAt wins per job). True if this phone had something newer. */
function mergeLocal(fresh) {
  const mine = new Map(allJobs().map((j) => [j.id, j])); let ahead = false;
  fresh.jobs = fresh.jobs.map((f) => { const m = mine.get(f.id); if (!m || (ts(m.updatedAt) || 0) <= (ts(f.updatedAt) || 0)) return f; ahead = true; return m; });
  S.doc = fresh; return ahead;
}
/* The key expired or was deleted. Her list and unsaved taps stay in the cache until a new key is pasted. */
function keyDied() { S.token = ""; ls.del("dz.token"); ls.set("dz.keyDead", true); if (!$("#sheet").hidden) closeSheet(); render(); }
async function useKey(k) {
  const old = S.token; S.token = k;
  try {
    const { doc, sha } = await fetchDoc();
    const ahead = mergeLocal(doc); S.sha = sha; S.loadedAt = Date.now();
    ls.set("dz.token", k); ls.set("dz.keySince", Date.now()); ls.del("dz.keyDead"); ls.set("dz.cache." + USER, S.doc);
    loadExtras(); render(); if (ahead) push("synced changes kept on her phone");
  } catch (e) { S.token = old; throw e; }
}
const keyProblem = (e) => e.code === "key" ? "That key didn't work. Check you copied all of it." : e.code === "perm" ? "The key works but can't open your job list. Ask Ganesh to give it Contents: Read and write." : e.code === "missing" ? "This key can't see your job list. Ask Ganesh to pick day-zero-data for it." : "Couldn't reach GitHub. Check your internet.";
/* A heads-up from 10 days before the key's end date (keyExpires in the private profile), until a new one is pasted on this phone. */
function keyHtml() {
  const end = S.prof && ts(S.prof.keyExpires + "T12:00:00+05:30"); if (!end) return "";
  const left = Math.ceil((end - Date.now()) / DAY);
  if (left > 10 || left < 1 || ls.get("dz.keySince", 0) > end - 40 * DAY) return "";
  return `<div class="box keybox"><h4>Your key retires on ${day(end)}</h4><p>Ganesh has to send you a new one. When it arrives, copy it and paste it here. Nothing you've done gets lost.</p>
    <div class="actions" style="margin-top:10px"><button class="b primary" data-do="newkey">Paste new key</button><button class="b" data-do="keydone">Already did it</button></div></div>`;
}

/* ---------- actions ---------- */
function act(a, id) {
  const j = byId(id); if (!j) return;
  const now = new Date().toISOString();
  switch (a) {
    case "shortlist": saveJob(id, { status: "referral", decidedAt: now, referralStatus: "" }, `shortlisted ${j.company}`); toast(say("shortlist")); break;
    case "ref_got": case "ref_none": case "ref_nocontact": {
      const k = a.slice(4);
      saveJob(id, { status: "approved", referralStatus: k, applyFrom: now }, `referral: ${REF_LABEL[k]} at ${j.company}`);
      toast(say(k === "got" ? "refgot" : "refmove")); break;
    }
    case "ref_asked": saveJob(id, { referralStatus: "asked", referralAskedAt: now }, `asked for referral at ${j.company}`); toast(say("asked")); break;
    case "unrefer": saveJob(id, { status: "referral", applyFrom: "" }, `moved ${j.company} back to Referral`); break;
    case "later": saveJob(id, { status: "later" }, `parked ${j.company}`); toast(say("later")); break;
    case "skip": return reasonSheet(id, "skip");
    case "reason": return reasonSheet(id, "reason");
    case "unshortlist": case "unskip": saveJob(id, { status: "review", referralStatus: "" }, `moved ${j.company} back to New`); break;
    case "applied": saveJob(id, { status: "submitted", appliedAt: now, followUpOn: isoDate(Date.now() + 7 * DAY) }, `applied to ${j.company}`); toast(say("applied")); confetti(); break;
    case "followed": saveJob(id, { followUpOn: isoDate(Date.now() + 7 * DAY), followUps: (j.followUps || 0) + 1 }, `followed up with ${j.company}`); toast(say("followed")); break;
    case "interview": saveJob(id, { status: "interview" }, `interview with ${j.company}`); toast(say("interview")); break;
    case "offer": saveJob(id, { status: "offer", offerAt: now }, `offer from ${j.company}`); toast(say("offer")); confetti(); break;
    case "backtalks": saveJob(id, { status: "interview" }, `moved ${j.company} back to interviewing`); break;
    case "rejected": return reasonSheet(id, "out");
    case "outreason": return reasonSheet(id, "outreason");
    case "reopen": saveJob(id, { status: "submitted" }, `reopened ${j.company}`); break;
  }
  if (S.open === id) openJob(id);
}

/* ---------- Today, Climb, gifts ---------- */
const isXmas = () => S.look === "xmas" || (S.look === "auto" && inSeason());
const iconsHtml = () => `<div class="icons">
        <button class="icon ${S.loading || S.pending ? "spin" : ""}" data-do="refresh" aria-label="Refresh"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5"/></svg></button>
        <button class="icon" data-do="me" aria-label="My profile and help"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/></svg></button>
        <button class="icon" data-do="settings" aria-label="Settings"><svg viewBox="0 0 24 24"><path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/></svg></button></div>`;
function navHtml() {
  const icon = { today: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C8 7 6 3 9 3s3 4 3 4 0-4 3-4 1 4-3 4z"/>', jobs: '<path d="M4 8h16v12H4zM9 8V5h6v3M4 13h16"/>', climb: '<path d="M2 20 10 6l4 7 2-3 6 10zM10 6V2l4 1.5L10 5"/>' };
  return `<nav class="tabs" aria-label="Main">${[["today", "Today"], ["jobs", "Jobs"], ["climb", "My climb"]].map(([k, l]) => `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${icon[k]}</svg>${l}</button>`).join("")}</nav>`;
}
const movesOf = (list) => list.flatMap((j) => [j.decidedAt, j.referralAskedAt, j.appliedAt, j.offerAt, j.closedAt].filter(Boolean).map(ts));
function weekLights() {
  const days = new Set(movesOf(allJobs()).map(isoDate));
  const today = new Date(Date.now() + 5.5 * 3600000), mon = Date.now() - ((today.getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 7 }, (_, i) => days.has(isoDate(mon + i * DAY)));
}
/* The one thing worth doing next, across both dashboards. */
function nextMove() {
  const l = allJobs(), days = (v) => Math.floor((Date.now() - (ts(v) || Date.now())) / DAY);
  const rank = (j) => (scoreOf(j) ?? { easy: 78, stretch: 72, wild: 66 }[leapOf(j)]);
  const best = (f) => l.filter(f).sort((a, b) => rank(b) - rank(a))[0];
  let j;
  if ((j = l.filter((x) => x.interviewAt && ts(x.interviewAt) > Date.now()).sort((a, b) => ts(a.interviewAt) - ts(b.interviewAt))[0])) return [j, `Interview ${when(ts(j.interviewAt))}`, "Read the job once more and pick two stories to tell.", "Open it"];
  if ((j = best((x) => stageOf(x) === "apply"))) return [j, "Send this application", "Your answers are ready to copy. Ten minutes, 20 acorns.", "Apply now"];
  if ((j = best(isDue))) return [j, "Give them a polite nudge", `You applied ${ago(j.appliedAt)}. One short follow-up, 5 acorns.`, "Follow up"];
  if ((j = best((x) => x.status === "referral" && x.referralStatus === "asked" && days(x.referralAskedAt) >= 3))) return [j, "Stop waiting, apply anyway", `You asked ${ago(j.referralAskedAt)}. You did your part.`, "Move it on"];
  if ((j = best((x) => x.status === "referral" && x.referralStatus !== "asked"))) {
    const p = j.referral && Array.isArray(j.referral.people) && j.referral.people[0];
    return [j, p ? `Message ${p.name.replace(/^CA /, "")}` : "Find one person to ask", `Shortlisted ${ago(j.decidedAt)}. The note is already written for you.`, "See the note"];
  }
  return null;
}
/* Three jobs a day: two Core and one Sting, best and freshest first. Fixed for the day, so refreshing never reshuffles them. */
function gifts() {
  const key = "dz.gifts." + USER, today = isoDate(Date.now());
  let g = ls.get(key, null);
  if (g && g.d === today && g.ids.every(byId)) return g;
  const old = new Set((g && g.past) || []);
  const pool = allJobs().filter((j) => j.status === "review" && !j.sample);
  const fresh = (j) => (scoreOf(j) ?? { easy: 80, stretch: 75, wild: 70 }[leapOf(j)]) - Math.min(40, (Date.now() - (ts(j.postedAt) || ts(j.addedAt) || 0)) / DAY) - (old.has(j.id) ? 30 : 0);
  const top = (t) => pool.filter((j) => trackOf(j) === t).sort((a, b) => fresh(b) - fresh(a));
  const c = top("core"), s = top("sting");
  const ids = [...c.slice(0, 2), ...s.slice(0, 1), ...c.slice(2), ...s.slice(1)].slice(0, 3).map((j) => j.id);
  g = { d: today, ids, open: [], past: [...((g && g.past) || []), ...ids].slice(-60) };
  if (ids.length) ls.set(key, g);
  return g;
}
function openGift(el) {
  const g = gifts(), id = el.dataset.gift;
  if (g.open.includes(id)) return openJob(id);
  el.classList.add("pop");
  setTimeout(() => { g.open.push(id); ls.set("dz.gifts." + USER, g); S.seen.add(id); ls.set("dz.seen." + USER, [...S.seen]); openJob(id); render(); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 520);
}
const GIFT_DONE = { referral: "Shortlisted", skipped: "Skipped", later: "Later", approved: "To apply", submitted: "Applied" };
function giftsHtml(xmas) {
  const g = gifts(), js = g.ids.map(byId);
  if (!js.length) return `<div class="empty"><b>Nothing under the tree</b>You've decided on every job. New ones arrive after the next scan.</div>`;
  const left = js.filter((j) => j.status === "review").length;
  return `<section class="gifts"><div class="bar"><h2>${left ? `${xmas ? "Today's presents" : "Today's three"}` : "All done for today"}</h2><span class="hint">${left ? `${left} to decide` : "See you tomorrow"}</span></div>
    <div class="giftrow">${js.map((j, i) => {
      const open = g.open.includes(j.id) || j.status !== "review", done = GIFT_DONE[j.status];
      return `<button class="gift ${open ? "open" : ""} ${done ? "done" : ""}" data-gift="${esc(j.id)}" aria-label="${open ? esc(`${j.role} at ${j.company}`) : `Unwrap job ${i + 1}`}">
        ${open ? `<span class="tagline">${isSting(j) ? LEAP[leapOf(j)][0] : scoreOf(j) ?? "–"}</span><b>${esc(j.company)}</b><small>${esc(j.role)}</small><em>${done || "Decide"}</em>` : `${gift(isSting(j) ? 2 : i, xmas)}<em>${isSting(j) ? "Sting" : "Core"}</em>`}</button>`;
    }).join("")}</div></section>`;
}
function pistaSays() {
  if (S.line) return S.line;
  const m = movesOf(allJobs()), d = m.length ? Math.floor((Date.now() - Math.max(...m)) / DAY) : 0;
  const g = gifts(), done = g.ids.length && g.ids.every((id) => byId(id).status !== "review");
  const u = allJobs().filter((j) => j.status === "review").length;
  const line = pick(done ? PISTA.done : d >= 4 ? PISTA.back : m.length ? pick([PISTA.fresh, PISTA.start]) : PISTA.start).replace("{d}", d).replace("{u}", u);
  if (!done) S.line = line;
  return line;
}
function todayHtml(xmas) {
  const n = acornsIn(allJobs()), i = campIndex(n), next = CAMPS[i + 1], mv = nextMove();
  const h = new Date(Date.now() + 5.5 * 3600000).getUTCHours();
  const hi = h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 17 ? "Hello" : "Good evening";
  const c = S.cheers[S.cheers.length - 1], cheer = c && c.id !== ls.get("dz.cheerSeen." + USER, "") ? c : null;
  const un = (t) => allJobs().filter((j) => trackOf(j) === t && j.status === "review").length;
  const standalone = window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  return `<div class="hero">${scene(n, weekLights(), xmas)}${xmas ? snow() : ""}
      <div class="herotop"><h1>${hi}, ${esc(ME.name)}</h1>${iconsHtml()}</div></div>
    <div class="says"><p>${esc(pistaSays())}</p></div>
    <button class="meter" data-tab="climb"><span><b>${n}</b> acorns · ${CAMPS[i].name}</span><span class="track-line"><i style="width:${next ? Math.round(((n - CAMPS[i].at) / (next.at - CAMPS[i].at)) * 100) : 100}%"></i></span><small>${next ? `${next.at - n} more to ${next.name}` : "Only the offer left"}</small></button>
    ${cheer ? `<div class="cheer"><h2>From Ganesh</h2><p>${esc(cheer.text)}</p><button class="b quiet" data-do="hidecheer" data-id="${esc(cheer.id)}">Got it</button></div>` : ""}
    ${keyHtml()}
    ${giftsHtml(xmas)}
    ${mv ? `<section class="move"><h2>${esc(mv[1])}</h2><p class="who">${esc(mv[0].role)}, ${esc(String(mv[0].company).replace(/\(.*\)/, "").trim())}</p><p>${esc(mv[2])}</p><button class="b primary" data-open="${esc(mv[0].id)}">${esc(mv[3])}</button></section>` : ""}
    <div class="doors"><button class="door core" data-tab="jobs" data-go="core"><b>Core</b><span>${un("core")} waiting</span><small>Tax brain, good chair</small></button>
      <button class="door sting" data-tab="jobs" data-go="sting"><b>Sting Energy</b><span>${un("sting")} waiting</span><small>Passport brain, no chair</small></button></div>
    ${S.doc.scanNote ? `<p class="gossip"><b>Scan gossip.</b> ${esc(S.doc.scanNote)}</p>` : ""}
    ${!standalone && /iPhone|iPad/.test(navigator.userAgent) && !ls.get("dz.hideInstall", false) ? `<div class="box next"><p><strong>Install it:</strong> tap Share, then <strong>Add to Home Screen</strong>.</p><div class="actions" style="margin-top:8px"><button class="b quiet" data-do="hideInstall">Got it</button></div></div>` : ""}
    <p class="foot">Day Zero ${VERSION}${S.pending ? " · saving…" : ""}</p>`;
}
function climbHtml(xmas) {
  const l = allJobs(), n = acornsIn(l), here = campIndex(n), got = BADGES.map((b) => b[2](l));
  const cnt = (f) => l.filter(f).length;
  return `<header class="head"><div><h1>My climb</h1><p class="hello"><strong>${n} acorns</strong>, all from real moves.</p></div>${iconsHtml()}</header>
    <div class="treebox">${tree(l)}<p><b>${got.filter(Boolean).length} of ${BADGES.length}</b> ${xmas ? "ornaments on your tree" : "badges earned"}</p></div>
    <ul class="badges">${BADGES.map((b, i) => `<li class="${got[i] ? "got" : ""}"><i style="--c:${ORN[i]}"></i><span><b>${b[0]}</b><small>${b[1]}</small></span></li>`).join("")}</ul>
    <div class="bar"><h2>The trail</h2></div>
    <ol class="camps">${CAMPS.map((c, i) => `<li class="${i < here ? "past" : i === here ? "here" : ""}"><b>${c.name}</b><span>${c.at} acorns</span>${i <= here ? `<small>${c.line}</small>` : ""}</li>`).reverse().join("")}</ol>
    <div class="bar"><h2>So far</h2></div>
    <div class="sofar"><div><b>${cnt(pastShort)}</b>shortlisted</div><div><b>${cnt((j) => j.referralAskedAt)}</b>people asked</div><div><b>${cnt((j) => j.appliedAt)}</b>applied</div><div><b>${cnt((j) => j.interviewAt || ["interview", "offer"].includes(j.status))}</b>interviews</div></div>
    <p class="foot">Day Zero ${VERSION}</p>`;
}
function celebrate(was, now) {
  if (now <= was) return;
  const p = document.createElement("div"); p.className = "plus"; p.textContent = `+${now - was} acorn${now - was > 1 ? "s" : ""}`; p.setAttribute("aria-hidden", "true");
  document.body.appendChild(p); setTimeout(() => p.remove(), 1500);
  const c = campIndex(now); if (c <= campIndex(was)) return;
  const o = document.createElement("div"); o.className = "campup"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "New camp reached");
  o.innerHTML = `<div>${pista(150, isXmas())}<h2>${CAMPS[c].name}!</h2><p>${CAMPS[c].line}</p><button class="b primary">Keep climbing</button></div>`;
  o.onclick = (e) => { e.stopPropagation(); if (e.target === o || e.target.closest("button")) o.remove(); };
  setTimeout(() => { document.body.appendChild(o); confetti(); $("button", o).focus(); }, 500);
}
/* Notes from Ganesh and the profile (with the referral-note wording) sit in the private store. Both are optional. */
async function loadExtras() {
  const get = async (path) => { const r = await gh("GET", null, path); return r.ok ? JSON.parse(b64dec((await r.json()).content)) : null; };
  try {
    const [c, p] = await Promise.all([get(ME.path.replace("jobs.json", "cheers.json")), get(ME.profile)]);
    if (c && Array.isArray(c.notes)) { S.cheers = c.notes.filter((x) => x && x.text); ls.set("dz.cheers." + USER, S.cheers); }
    if (p) { S.prof = p; ls.set("dz.prof." + USER, p); }
    if ($("#sheet").hidden) render();
  } catch {}
}
function noteHtml(j, people) {
  const t = S.prof && S.prof.refNote && S.prof.refNote[trackOf(j)]; if (!t) return "";
  const first = people[0] ? people[0].name.replace(/^(CA|Dr\.?|Mr\.?|Ms\.?) /i, "").split(" ")[0] : "there";
  const co = String(j.company || "").replace(/\(.*\)/, "").trim();
  const v = t.replace("{first}", first).replace("{role}", String(j.role || "").replace(/\(.*?\)/g, "").trim()).replace("{company}", co);
  return `<div class="refnote"><label class="f" for="refnote">Your note, ready to send</label><textarea id="refnote">${esc(v)}</textarea><button class="b" data-do="copyref">Copy note</button></div>`;
}

/* ---------- render: main ---------- */
function render() {
  const app = $("#app");
  const xmas = isXmas();
  document.documentElement.classList.toggle("xmas", xmas);
  document.documentElement.classList.toggle("sting", !!S.token && S.tab === "jobs" && S.track === "sting");
  $('meta[name="theme-color"]').content = xmas ? "#0c2f3f" : "#1f3a63";
  if (!S.token) { app.innerHTML = setupHtml(); bindSetup(); return; }
  if (!S.doc) { app.innerHTML = `<div class="empty" style="margin-top:20vh"><b>Loading your jobs…</b>First load needs the internet.</div>`; return; }
  if (S.tab === "today") { app.innerHTML = todayHtml(xmas) + navHtml(); return; }
  if (S.tab === "climb") { app.innerHTML = climbHtml(xmas) + navHtml(); return; }
  const counts = Object.fromEntries(STAGES.map((s) => [s.key, 0]));
  jobs().forEach((j) => counts[stageOf(j)]++);
  const newCount = jobs().filter((j) => j.status === "review" && !S.seen.has(j.id)).length;
  const overdue = jobs().filter((j) => stageOf(j) === "apply" && applyBy(j) !== null && Date.now() > applyBy(j)).length;
  const due = jobs().filter(isDue).length;
  const asked = jobs().filter((j) => j.status === "referral" && j.referralStatus === "asked").length;
  const otherNew = allJobs().filter((j) => !tracksOf(j).includes(S.track) && j.status === "review" && !S.seen.has(j.id)).length;
  const subs = { new: newCount ? `${newCount} unseen` : "", referral: asked ? `${asked} waiting` : "", apply: overdue ? `${overdue} overdue` : "", applied: due ? `${due} follow up` : "" };
  const last = S.doc.lastScanAt ? `Last scan ${ago(S.doc.lastScanAt)}.` : "No scan yet.";
  const standalone = window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  app.innerHTML = `
    <header class="head">
      <div><h1>${S.track === "sting" ? "Sting Energy" : "Core"}</h1>
        <p class="hello">${newCount ? `<strong>${newCount} unseen</strong>. ` : ""}${esc(last)}</p></div>
      ${iconsHtml()}
    </header>
    <div class="tracks" role="tablist" aria-label="Dashboard">${Object.entries(TRACKS).map(([k, t]) => `
      <button role="tab" class="track ${k}" aria-selected="${S.track === k}" data-track="${k}"><b>${k === "sting" ? "⚡ " : ""}${t.label}</b><small>${t.sub}</small></button>`).join("")}
    </div>
    ${otherNew ? `<p class="hint" style="margin-top:-6px">${otherNew} unseen in ${TRACKS[S.track === "core" ? "sting" : "core"].label}.</p>` : ""}
    ${!standalone && /iPhone|iPad/.test(navigator.userAgent) && !ls.get("dz.hideInstall", false) ? `<div class="box next"><p><strong>Install it:</strong> tap Share, then <strong>Add to Home Screen</strong>.</p><div class="actions" style="margin-top:8px"><button class="b quiet" data-do="hideInstall">Got it</button></div></div>` : ""}
    <nav class="strip" role="tablist">${STAGES.map((s) => `
      <button class="stage" role="tab" aria-selected="${S.stage === s.key}" data-stage="${s.key}">
        <span class="label">${s.label}</span><span class="count">${counts[s.key]}</span>
        <span class="sub ${s.key === "apply" ? "bad" : ""}">${esc(subs[s.key] || "")}</span></button>`).join("")}
    </nav>
    ${S.stage === "new" ? scanCardHtml() : ""}
    ${stageHtml()}
    <p class="foot">Day Zero ${VERSION}${S.pending ? " · saving…" : ""}</p>${navHtml()}`;
}

function scanCardHtml() {
  const d = S.doc || {}; const mine = allJobs();
  const wk = mine.filter((j) => j.appliedAt && Date.now() - ts(j.appliedAt) < 7 * DAY).length;
  const st = streakOf(mine);
  const bits = [];
  if (d.scanNote) bits.push(`<p class="sn">${esc(d.scanNote)}</p>`);
  if (d.funFact) bits.push(`<p class="ff"><b>Fun fact:</b> ${esc(d.funFact)}</p>`);
  const stats = `<div class="stats"><span><b>${wk}</b> applied this week</span>${st > 1 ? `<span><b>${st}</b>-day streak</span>` : ""}</div>`;
  return `<div class="box scan">${bits.join("") || `<p class="sn">${esc(pick(["The scan's fun line shows up here after the next run.", "No scan gossip yet. Check back after Wednesday."]))}</p>`}${stats}</div>`;
}

function stageHtml() {
  const st = STAGES.find((s) => s.key === S.stage) || STAGES[0];
  let list = jobs().filter((j) => stageOf(j) === st.key);
  const sorters = {
    new: (a, b) => (a.status === "review" ? 0 : 1) - (b.status === "review" ? 0 : 1) || (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1),
    referral: (a, b) => (ts(a.decidedAt) || 0) - (ts(b.decidedAt) || 0),
    apply: (a, b) => (applyBy(a) ?? 9e15) - (applyBy(b) ?? 9e15),
    applied: (a, b) => (a.followUpOn || "9") .localeCompare(b.followUpOn || "9"),
    talks: (a, b) => (a.status === "offer" ? 0 : 1) - (b.status === "offer" ? 0 : 1),
    closed: (a, b) => (ts(b.updatedAt) || 0) - (ts(a.updatedAt) || 0),
  };
  list.sort(sorters[st.key]);
  if (S.track === "sting" && (st.key === "new" || st.key === "referral")) list.sort((a, b) => (a.status === "review" ? 0 : 1) - (b.status === "review" ? 0 : 1) || (ts(b.addedAt) || 0) - (ts(a.addedAt) || 0));
  const toggle = st.key === "new" ? `<div class="seg"><button data-view="swipe" aria-pressed="${S.newView === "swipe"}">Swipe</button><button data-view="list" aria-pressed="${S.newView === "list"}">List</button></div>` : "";
  let body;
  if (st.key === "new" && S.newView === "swipe") body = deckHtml(list.filter((j) => j.status === "review"), list.length);
  else if (!list.length) body = emptyHtml(st.key);
  else body = `<ul class="list">${list.map((j) => `<li>${rowHtml(j)}</li>`).join("")}</ul>`;
  return `<div class="bar"><h2>${st.title}</h2>${toggle}</div>${body}`;
}

function emptyHtml(k) {
  const m = {
    new: ["Inbox zero, job edition", "Nothing new. The scan hunts again Wednesday (and Saturday when it's on). Go touch grass."],
    referral: ["No referrals to chase", "Shortlist something from New first. The networking can wait. Briefly."],
    apply: ["Nothing to apply for", "Suspiciously clean. Sort a referral and jobs land here."],
    applied: ["Zero applications out", "Recruiters can't ghost you if you never apply. Clever, but no."],
    talks: ["No interviews yet", "They'll come. Probably right when you finally relax."],
    closed: ["Nothing closed", "No skips, no rejections. Either very picky or very new here."],
  }[k];
  return `<div class="empty"><b>${m[0]}</b>${m[1]}</div>`;
}

function rowMeta(j) {
  const out = [];
  if (j.sample) out.push(`<span class="pill">Sample</span>`);
  if (j.lane === "backup") out.push(`<span class="pill">Backup</span>`);
  if (j.learn) out.push(`<span class="tag">Learn on the job</span>`);
  if (j.lane === "volunteer") out.push(`<span class="pill">Volunteer</span>`);
  if (j.visa) out.push(`<span class="pill">Visa</span>`);
  if (j.location) out.push(esc(j.location));
  (Array.isArray(j.pathways) ? j.pathways : []).forEach((x) => PATHS[x] && out.push(`<span class="tag">${esc(PATHS[x])}</span>`));
  switch (j.status) {
    case "referral": out.push(j.referralStatus === "asked" ? `<span class="due">Asked ${esc(ago(j.referralAskedAt))}</span>` : `<span class="due">Find a referrer</span>`); break;
    case "review": out.push(S.seen.has(j.id) ? "" : `<span class="due">New</span>`); if (j.source) out.push(esc(j.source)); break;
    case "later": out.push("Parked"); break;
    case "internal": out.push(`<span class="bad">Your employer</span>`); break;
    case "approved": case "applying": case "needs_you": {
      if (j.status === "needs_you") out.push(`<span class="bad">Needs you</span>`); else out.push(esc(j.method || "Apply on site"));
      const a = applyBy(j);
      if (a !== null) out.push(Date.now() > a ? `<span class="bad">Overdue by ${span(Date.now() - a)}</span>` : `<span class="due">Apply by ${esc(when(a))}</span>`);
      break;
    }
    case "submitted": if (j.appliedAt) out.push(`Applied ${day(j.appliedAt)}`); if (j.followUpOn) out.push(isDue(j) ? `<span class="due">Follow up now</span>` : `Follow up ${day(j.followUpOn)}`); break;
    case "interview": out.push(`<span class="good">Interviewing</span>`); if (j.interviewAt) out.push(esc(when(ts(j.interviewAt)))); break;
    case "offer": out.push(`<span class="good">Offer</span>`); break;
    case "rejected": out.push("Not selected"); if (j.outcomeReason) out.push(esc(j.outcomeReason === "Other" && j.outcomeNote ? j.outcomeNote : j.outcomeReason)); break;
    case "skipped": out.push("Skipped"); if (j.skipReason) out.push(esc(j.skipReason === "Other" && j.skipNote ? j.skipNote : j.skipReason)); break;
  }
  return out.filter(Boolean).map((x) => `<span>${x}</span>`).join("");
}
function rowHtml(j) {
  const n = scoreOf(j);
  const left = isSting(j) ? `<span class="num leap ${leapOf(j)}">${LEAP[leapOf(j)][0]}<small>leap</small></span>` : `<span class="num ${n !== null && n >= 75 ? "top" : ""}">${n ?? "–"}<small>score</small></span>`;
  return `<button class="row" data-open="${esc(j.id)}">${left}
    <span><span class="t">${esc(j.role || "Untitled role")}</span><span class="c">${esc(j.company)}</span><span class="m">${rowMeta(j)}</span></span></button>`;
}

/* ---------- swipe deck ---------- */
function deckHtml(list, totalNew) {
  if (!list.length) return emptyHtml("new") + (totalNew ? `<p class="hint">You have ${totalNew} parked job${totalNew > 1 ? "s" : ""} in the List view.</p>` : "");
  const card = (j, back) => `<div class="card ${back ? "back" : ""}" ${back ? "" : `id="top" data-id="${esc(j.id)}"`}>
      <span class="stamp yes">YES PLS</span><span class="stamp no">NOPE</span>
      ${isSting(j) ? `<div class="score leapbig">${LEAP[leapOf(j)][1]}<small>${LEAP[leapOf(j)][2]}</small></div>` : `<div class="score">${scoreOf(j) ?? "–"}<small>/100 · ${esc(j.fit || "")}</small></div>`}
      <h3>${esc(j.role || "Untitled role")}</h3>
      <div class="c">${esc(j.company)}${j.location ? ` · ${esc(j.location)}` : ""}${j.sample ? ` <span class="pill">Sample</span>` : ""}</div>
      ${j.why ? `<div class="why">${esc(j.why)}</div>` : ""}
      ${j.gaps ? `<div class="gaps">Gaps: ${esc(j.gaps)}</div>` : ""}
      <div class="more"><button class="b quiet" data-open="${esc(j.id)}">See details</button></div></div>`;
  return `<div class="deck">${list[1] ? card(list[1], true) : ""}${card(list[0], false)}</div>
    <div class="deckbtns"><button class="b danger" data-act="skip" data-id="${esc(list[0].id)}">Skip</button>
      <button class="b" data-act="later" data-id="${esc(list[0].id)}">Later</button>
      <button class="b primary" data-act="shortlist" data-id="${esc(list[0].id)}">Shortlist</button></div>
    <p class="hint">${list.length} to go. Right = yes pls. Left = nope.</p>`;
}
function bindDeck() {
  const card = $("#top"); if (!card) return;
  S.seen.add(card.dataset.id); ls.set("dz.seen." + USER, [...S.seen]);
  let x0 = null, y0 = 0, dx = 0;
  const yes = $(".stamp.yes", card), no = $(".stamp.no", card);
  card.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; x0 = e.clientX; y0 = e.clientY; card.setPointerCapture(e.pointerId); card.style.transition = "none"; });
  card.addEventListener("pointermove", (e) => {
    if (x0 === null) return; dx = e.clientX - x0; const dy = e.clientY - y0;
    if (Math.abs(dy) > Math.abs(dx) * 1.5 && Math.abs(dx) < 20) return;
    card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    yes.style.opacity = Math.max(0, Math.min(1, dx / 100)); no.style.opacity = Math.max(0, Math.min(1, -dx / 100));
  });
  const end = () => {
    if (x0 === null) return; x0 = null; card.style.transition = "";
    const id = card.dataset.id;
    if (dx > 100) { card.style.transform = "translateX(120%) rotate(18deg)"; setTimeout(() => act("shortlist", id), 180); }
    else if (dx < -100) { card.style.transform = ""; yes.style.opacity = no.style.opacity = 0; act("skip", id); }
    else { card.style.transform = ""; yes.style.opacity = no.style.opacity = 0; }
    dx = 0;
  };
  card.addEventListener("pointerup", end); card.addEventListener("pointercancel", end);
}

/* ---------- job sheet ---------- */
function nextStep(j) {
  const self = SELF_APPLY.includes(j.method);
  const dl = (tone, text) => { const a = applyBy(j); if (a === null) return [tone, `Shortlisted. ${text}`]; if (Date.now() > a) return ["bad", `Overdue by ${span(Date.now() - a)}. ${text} If it has closed, skip it.`]; return [tone, `Apply by ${when(a)}. ${text}`]; };
  switch (j.status) {
    case "referral": {
      if (j.referralStatus === "asked") { const d = Math.floor((Date.now() - (ts(j.referralAskedAt) || Date.now())) / DAY); return [d >= 3 ? "signal" : "", d >= 3 ? `Asked ${d} days ago and still nothing. Apply anyway: mark "No contact found" or "Not required".` : "Referral asked. When they reply, tap Got referral. No reply in 2–3 days? Apply anyway."]; }
      return ["", "Before applying, try for a referral: message one of the people below. Then pick what happened."];
    }
    case "review": return ["", `Found${j.source ? ` on ${j.source}` : ""} ${ago(j.addedAt)}${j.postedAt ? `, posted ${ago(j.postedAt)}` : ""}. Shortlist it or skip it.`];
    case "later": return ["", "Parked. Shortlist it when you're ready, or skip it."];
    case "internal": return ["bad", "This role is at your current employer. Apply through the internal portal."];
    case "approved": return dl("", self ? `Open the job, apply with ${j.method} using the answers below, then mark it applied.` : j.method === "Email" ? "Email your application with the resume below, then mark it applied." : "Apply on the company's site with the resume and answers below, then mark it applied.");
    case "applying": return dl("", "Application in progress. Mark it applied once it's sent.");
    case "needs_you": return dl("bad", `Needs you${j.needsReason ? `: ${j.needsReason}` : ""}.`);
    case "submitted": return isDue(j) ? ["signal", "Follow-up is due. Nudge the recruiter or your referrer, then tap Followed up."] : ["", `Applied ${day(j.appliedAt)}.${j.followUpOn ? ` Follow up on ${day(j.followUpOn)} if you hear nothing.` : ""}`];
    case "interview": return ["good", `Interviewing.${j.interviewAt ? ` Interview on ${when(ts(j.interviewAt))}.` : " Add the interview date below."}`];
    case "offer": return ["good", "Offer received."];
    case "rejected": return ["", `Not selected${j.outcomeReason ? `: ${j.outcomeReason}` : ""}. Reopen it if they get back in touch.`];
    case "skipped": return ["", `Skipped${j.skipReason ? `: ${j.skipReason}` : ""}. Move it back to New if you change your mind.`];
  }
  return ["", ""];
}
function actionsFor(j) {
  const b = (a, label, cls = "") => `<button class="b ${cls}" data-act="${a}" data-id="${esc(j.id)}">${label}</button>`;
  const open = safeUrl(j.link) ? `<a class="btn" href="${esc(j.link)}" target="_blank" rel="noopener">Open job</a>` : "";
  const m = {
    review: [b("shortlist", "Shortlist", "primary"), b("later", "Later"), b("skip", "Skip", "danger"), open],
    referral: [b("ref_got", "Got referral", "primary"), j.referralStatus === "asked" ? "" : b("ref_asked", "Asked, waiting"), b("ref_none", "Not required"), b("ref_nocontact", "No contact found"), open, b("unshortlist", "Back to New", "quiet")],
    later: [b("shortlist", "Shortlist", "primary"), b("skip", "Skip", "danger"), open],
    internal: [open, b("skip", "Skip")],
    approved: [b("applied", "Mark applied", "primary"), open, b("skip", "Skip"), b("unrefer", "Back to Referral", "quiet")],
    submitted: [b("interview", "Got an interview", "primary"), b("followed", "Followed up"), b("rejected", "Not selected"), open],
    interview: [b("offer", "Got an offer", "primary"), b("rejected", "Not selected"), open],
    offer: [open, b("backtalks", "Back to interviewing", "quiet")],
    rejected: [b("reopen", "Reopen"), b("outreason", j.outcomeReason ? "Change reason" : "Add a reason"), open],
    skipped: [b("unskip", "Back to New"), b("reason", j.skipReason ? "Change reason" : "Add a reason"), open],
  };
  m.applying = m.needs_you = m.approved;
  return `<div class="actions">${(m[j.status] || m.review).filter(Boolean).join("")}</div>`;
}
function openJob(id) {
  const j = byId(id); if (!j) return closeSheet();
  S.open = id; S.seen.add(id); ls.set("dz.seen." + USER, [...S.seen]);
  const [tone, step] = nextStep(j);
  const st = stageOf(j);
  const answers = Array.isArray(j.answers) ? j.answers : [];
  const kit = (j.resume || answers.length) ? `<details class="box" ${st === "apply" ? "open" : ""}><summary><b>Application kit</b></summary>
      ${j.resume ? `<div class="kit-row"><span class="kq">Resume</span><span class="ka">${esc(j.resume)}</span>${safeUrl(j.resumeUrl) ? `<a class="b btn" href="${esc(j.resumeUrl)}" target="_blank" rel="noopener">Open</a>` : ""}</div>` : ""}
      ${answers.map((a, i) => `<div class="kit-row"><span class="kq">${esc(a.q)}</span><span class="ka" id="ans-${i}">${esc(a.a)}</span><button class="b" data-copy="ans-${i}">Copy</button></div>`).join("")}</details>` : "";
  const ref = j.referral && typeof j.referral === "object" ? j.referral : {};
  const people = (Array.isArray(ref.people) ? ref.people : []).filter((x) => x && x.name).slice(0, 2);
  const words = trackOf(j) === "core" ? "transfer pricing" : "";
  const search = safeUrl(ref.search) ? ref.search : `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${String(j.company || "").replace(/\(.*\)/, "").trim()} ${words}`.trim())}&network=%5B%22S%22%5D`;
  const refBox = ["new", "referral", "apply"].includes(st) && j.company ? `<div class="box ref"><h4>Ask for a referral</h4>
      ${people.length ? `<ul class="people">${people.map((x) => `<li>${safeUrl(x.url) ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name)}<small>${esc(x.title || "")}</small></li>`).join("")}</ul>` : ""}
      <a class="btn" href="${esc(search)}" target="_blank" rel="noopener">Find people at ${esc(String(j.company).replace(/\(.*\)/, "").trim())} on LinkedIn</a>
      ${noteHtml(j, people)}
      <p class="hint" style="text-align:left;margin-top:8px">Your 2nd-degree connections show first. A short, polite note works better than "hi, refer me pls".</p>
      ${j.referralStatus ? `<p style="margin-top:8px"><b>Status:</b> ${esc(REF_LABEL[j.referralStatus] || j.referralStatus)}</p>` : ""}</div>` : "";
  const facts = [isSting(j) ? ["Leap", `${LEAP[leapOf(j)][1]}: ${LEAP[leapOf(j)][2]}`] : ["Score", scoreOf(j) !== null ? `${scoreOf(j)} / 100${j.fit ? ` · ${j.fit}` : ""}` : "Not scored"], ["Dashboard", tracksOf(j).map((t) => TRACKS[t].label).join(" + ") + (j.lane === "backup" ? " · Backup lane" : "")], ["Work mode", j.workMode], ["Work travel", j.travelPct], ["Pay", j.salary], ["Visa", j.visa],
    ["Referral", j.referralStatus ? REF_LABEL[j.referralStatus] : ""], ["Source", j.source], ["Apply via", j.method],
    ["Posted", j.postedAt ? `${day(j.postedAt)} (${ago(j.postedAt)})` : j.postedText], ["Found", j.addedAt ? `${day(j.addedAt)} (${ago(j.addedAt)})` : ""]].filter((f) => f[1]);
  sheet(`
    <div class="ptop"><div><h2>${esc(j.role || "Untitled role")}</h2><p>${esc(j.company)}${j.location ? ` · ${esc(j.location)}` : ""}</p></div>
      <button class="b quiet close" data-do="close" aria-label="Close">✕</button></div>
    ${j.sample ? `<p><span class="pill">Sample job for testing</span></p>` : ""}
    <div class="box next ${tone}"><p>${esc(step)}</p></div>
    ${actionsFor(j)}
    ${st === "referral" ? refBox : ""}
    ${j.why || j.gaps ? `<div class="box"><h4>Why it fits</h4>${j.why ? `<p>${esc(j.why)}</p>` : ""}${j.gaps ? `<p style="margin-top:8px;color:var(--muted)">Gaps: ${esc(j.gaps)}</p>` : ""}</div>` : ""}
    <div class="box"><dl class="facts">${facts.map((f) => `<dt>${f[0]}</dt><dd>${esc(f[1])}</dd>`).join("")}</dl></div>
    ${st !== "referral" ? refBox : ""}
    ${kit}
    ${st === "talks" ? `<div class="box"><label class="f" for="iv">Interview date and time</label><input id="iv" type="datetime-local" value="${esc(j.interviewAt ? j.interviewAt.slice(0, 16) : "")}"><div class="actions" style="margin-top:8px"><button class="b" data-do="saveiv" data-id="${esc(j.id)}">Save date</button></div></div>` : ""}
    <div class="box"><label class="f" for="mynote">My notes</label><textarea id="mynote" placeholder="Referrer, recruiter name, anything to remember">${esc(j.myNote || "")}</textarea>
      <div class="actions" style="margin-top:8px"><button class="b" data-do="savenote" data-id="${esc(j.id)}">Save note</button></div></div>
    ${j.note ? `<p class="foot" style="text-align:left">${esc(j.note)}</p>` : ""}`);
}
function reasonSheet(id, mode) {
  const j = byId(id); const out = mode === "out" || mode === "outreason";
  const list = out ? OUT_REASONS : SKIP_REASONS;
  sheet(`<div class="ptop"><div><h2>${out ? "What happened?" : "Why skip it?"}</h2><p>${esc(j.role)} · ${esc(j.company)}</p></div><button class="b quiet close" data-do="close" aria-label="Close">✕</button></div>
    <p class="hint" style="text-align:left">${out ? "Helps spot patterns." : "Your reasons teach the scan what to stop sending."}</p>
    <div class="choices">${list.map((r) => `<button class="b" data-reason="${esc(r)}">${esc(r)}</button>`).join("")}</div>
    <div id="otherbox" hidden><label class="f" for="other">In your words</label><input id="other" type="text"><div class="actions" style="margin-top:8px"><button class="b primary" data-reason-other="1">Save</button></div></div>`);
  const pick = (r, note) => {
    const now = new Date().toISOString();
    if (mode === "skip") saveJob(id, { status: "skipped", skipReason: r, skipNote: note || "", decidedAt: now }, `skipped ${j.company}`);
    else if (mode === "reason") saveJob(id, { skipReason: r, skipNote: note || "" }, `skip reason for ${j.company}`);
    else if (mode === "out") saveJob(id, { status: "rejected", outcomeReason: r, outcomeNote: note || "", closedAt: now }, `not selected at ${j.company}`);
    else saveJob(id, { outcomeReason: r, outcomeNote: note || "" }, `outcome reason for ${j.company}`);
    closeSheet();
  };
  $("#sheet").onclick = (e) => {
    if (e.target === $("#sheet") || e.target.closest("[data-do=close]")) return closeSheet();
    const r = e.target.closest("[data-reason]");
    if (r) { if (r.dataset.reason === "Other") { $("#otherbox").hidden = false; $("#other").focus(); } else pick(r.dataset.reason); }
    if (e.target.closest("[data-reason-other]")) pick("Other", $("#other").value.trim());
  };
}
/* ---------- profile / help ---------- */
const HELP = [
  ["Today", "Three jobs a day, wrapped. Open them, decide, leave. Above them is one next move, so you never have to work out where to start."],
  ["Acorns", "Every real move earns acorns and takes Pista up the mountain: skip 1, shortlist 2, ask for a referral 5, get one 10, apply 20, follow up 5, interview 50. Even a rejection earns 10, because you showed up."],
  ["Lights", "The seven bulbs are this week, Monday to Sunday. A bulb lights on any day you make a move. No streaks to break."],
  ["The idea", "A few times a week a scan hunts jobs for you and drops the ones worth a look here. Core jobs get a score out of 100, and anything above 35 makes the list. You decide. Nobody applies on your behalf, ever."],
  ["Two dashboards", "Core is the sensible-adult search: transfer pricing, in-house and GCC. Sting Energy ⚡ is the experimental one: travel, ESG, CSR, impact, hospitality. No pay floor, junior titles allowed, chaos encouraged. Switch at the top; each keeps its own pipeline."],
  ["New", "Swipe right to shortlist, left to skip (pick a reason, it teaches the scan), or tap Later. Scores: 80+ strong fit, 70–79 good, 60–69 stretch, 36–59 long shot."],
  ["Referral", "Every shortlisted job stops here first. Tap the LinkedIn link, message one of the people suggested, then pick: Got referral, Asked (waiting), Not required, or No contact found. Anything but 'Asked' moves it to Apply."],
  ["Apply", "You have 24 hours from leaving Referral. Open the job, copy answers from the Application kit, apply, then tap Mark applied."],
  ["Applied", "A follow-up nudge shows up after 7 days. Tap Followed up after you check in, or Not selected if it's a no."],
  ["Talks", "Interviews and offers. Add the interview date so future-you remembers. Offers get their own celebration later."],
  ["Sting Energy", "No scores here on purpose. Each job shows the size of the leap instead: Easy switch (uses your CA skills), Stretch (some new skills), or Wild card (pure passion pick). Newest jobs come first."],
  ["Labels", "Learn on the job = a CA role next to transfer pricing that you can grow into while working; the job says what you'd pick up. Backup = Big 4 or consulting (allowed, not preferred). Visa = abroad, needs sponsorship. Tags show the travel angle: travel industry, travel for work, or remote."],
  ["No internet", "Tap away. Anything you do offline is kept on your phone and saved the next time you open the app with internet."],
  ["Privacy", "Your list lives in a private store only you and Ganesh can open. Ganesh also has a progress page: it shows what you shortlisted, asked, applied to and skipped, so he can cheer and help, plus a look-only copy of your job list. It never shows your private notes. Your pay and notice never show on any leaderboard."],
];
async function meSheet() {
  sheet(`<div class="ptop"><div><h2>${esc(ME.name)}</h2><p>${esc(ME.nick || "")} · Day Zero ${VERSION}</p></div><button class="b quiet close" data-do="close" aria-label="Close">✕</button></div>
    <div class="box"><h4>My resume</h4><div id="resbox"><p class="hint" style="text-align:left">Loading…</p></div></div>
    <details class="box" open><summary><b>How Day Zero works</b></summary>${HELP.map(([h, t]) => `<p style="margin-top:10px"><b>${esc(h)}.</b> ${esc(t)}</p>`).join("")}</details>
    <div class="box"><h4>My search settings</h4><dl class="facts" id="setbox"><dt>…</dt><dd></dd></dl><p class="hint" style="text-align:left;margin-top:8px">Want something changed? Tell Ganesh. He'll pretend it was his idea.</p></div>`);
  try {
    const res = await gh("GET", null, ME.profile); if (!res.ok) throw 0;
    const prof = JSON.parse(b64dec((await res.json()).content));
    const r = prof.resume || {};
    $("#resbox").innerHTML = `<p><b>${esc(r.name || "Resume")}</b></p><p class="hint" style="text-align:left">${esc(r.version || "")}. ${esc(r.note || "")}</p>
      <div class="actions" style="margin-top:8px"><button class="b primary" data-do="resume" data-path="${esc(r.file || "")}" data-name="${esc(r.name || "resume.pdf")}">Open resume</button></div>`;
    $("#setbox").innerHTML = (prof.settings || []).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
  } catch { const b = $("#resbox"); if (b) b.innerHTML = `<p class="hint" style="text-align:left">Couldn't load. Check your internet.</p>`; }
}
async function openResume(path, name) {
  const w = window.open("", "_blank");
  try {
    const res = await fetch(`https://api.github.com/repos/${CFG.owner}/${CFG.repo}/contents/${path}`, { cache: "no-store", headers: { Authorization: `Bearer ${S.token}`, Accept: "application/vnd.github.raw" } });
    if (!res.ok) throw 0;
    const url = URL.createObjectURL(new File([await res.blob()], name, { type: "application/pdf" }));
    if (w) w.location = url; else location.href = url;
  } catch { if (w) w.close(); toast("Couldn't open the resume."); }
}

function settingsSheet() {
  sheet(`<div class="ptop"><div><h2>Settings</h2><p>Signed in as ${esc(ME.name)}</p></div><button class="b quiet close" data-do="close" aria-label="Close">✕</button></div>
    <div class="box"><dl class="facts"><dt>Jobs</dt><dd>${allJobs().length}</dd><dt>Last scan</dt><dd>${S.doc && S.doc.lastScanAt ? esc(when(ts(S.doc.lastScanAt))) : "None yet"}</dd><dt>Synced</dt><dd>${S.loadedAt ? esc(when(S.loadedAt)) : "Not this session"}</dd><dt>Version</dt><dd>${VERSION}</dd></dl></div>
    <div class="box"><h4>Look</h4><div class="seg">${[["auto", "Auto"], ["xmas", "Christmas"], ["classic", "Everyday"]].map(([k, l]) => `<button data-do="look" data-look="${k}" aria-pressed="${S.look === k}">${l}</button>`).join("")}</div>
      <p class="hint" style="text-align:left;margin-top:8px">Auto wears Christmas until 6 January, then changes back by itself.</p></div>
    <div class="box"><h4>On this phone</h4><p>Your access key is saved only on this phone. Got a new one from Ganesh? Paste it here; the old one stays until the new one works.</p>
      <label class="f" for="newkey" style="margin-top:10px">New access key</label><input id="newkey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"><p class="err" id="keyerr" hidden></p>
      <div class="actions" style="margin-top:10px"><button class="b primary" data-do="savekey">Use new key</button></div>
      <p style="margin-top:14px">Handing the phone to someone else?</p><div class="actions" style="margin-top:8px"><button class="b danger" data-do="forget">Remove key from this phone</button></div></div>`);
}
function sheet(html) {
  const s = $("#sheet"); s.innerHTML = `<div class="panel"><div class="grab"></div>${html}</div>`; s.hidden = false; document.body.style.overflow = "hidden";
  s.onclick = onSheetClick;
}
function closeSheet() { const s = $("#sheet"); s.hidden = true; s.innerHTML = ""; S.open = null; document.body.style.overflow = ""; render(); }
function onSheetClick(e) {
  if (e.target === $("#sheet")) return closeSheet();
  const t = e.target.closest("[data-act],[data-do],[data-copy]"); if (!t) return;
  if (t.dataset.act) return act(t.dataset.act, t.dataset.id);
  if (t.dataset.copy) { const v = $("#" + t.dataset.copy).textContent; navigator.clipboard?.writeText(v).then(() => toast("Copied"), () => toast("Couldn't copy")); return; }
  switch (t.dataset.do) {
    case "close": return closeSheet();
    case "savenote": saveJob(t.dataset.id, { myNote: $("#mynote").value.trim() }, "note"); toast("Note saved."); return;
    case "saveiv": { const v = $("#iv").value; saveJob(t.dataset.id, { interviewAt: v ? new Date(v).toISOString() : "" }, "interview date"); toast("Date saved."); return openJob(t.dataset.id); }
    case "copyref": { const v = $("#refnote").value; navigator.clipboard?.writeText(v).then(() => toast("Copied. Paste it on LinkedIn, then tap Asked."), () => toast("Couldn't copy")); return; }
    case "look": S.look = t.dataset.look; ls.set("dz.look", S.look); render(); return settingsSheet();
    case "resume": return openResume(t.dataset.path, t.dataset.name);
    case "savekey": {
      const k = $("#newkey").value.trim(), err = $("#keyerr"); if (!k) return $("#newkey").focus();
      if (k === S.token) { err.textContent = "That's the key you already use. Look for the newest one from Ganesh."; err.hidden = false; return; }
      t.disabled = true; err.hidden = true;
      useKey(k).then(() => { closeSheet(); toast("New key works. Nothing got lost."); }, (e) => { err.textContent = keyProblem(e); err.hidden = false; t.disabled = false; });
      return;
    }
    case "forget": ls.del("dz.token"); ls.del("dz.cache." + USER); S.token = ""; S.doc = null; return closeSheet();
  }
}

/* ---------- setup ---------- */
function setupHtml() {
  return `<div class="setup"><h1>Day Zero</h1>
    <p class="hello">${ls.get("dz.keyDead", false) ? `Hi ${esc(ME.name)}. Your old key has retired. Ask Ganesh for a new one and paste it here. Your jobs and your taps are safe on this phone.` : `Hi ${esc(ME.name)}. Paste the access key Ganesh sent you. It lasts about a year.`}</p>
    <div><label class="f" for="key">Access key</label><input id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></div>
    <p class="err" id="err" hidden></p>
    <button class="b primary" id="unlock">Unlock</button>
    <ol><li>The key only opens your job list, nothing else.</li><li>It stays on this phone.</li></ol></div>`;
}
function bindSetup() {
  $("#unlock").onclick = async () => {
    const k = $("#key").value.trim(); const err = $("#err");
    if (!k) return;
    $("#unlock").disabled = true; err.hidden = true;
    try { await useKey(k); } catch (e) { err.textContent = keyProblem(e); err.hidden = false; $("#unlock").disabled = false; }
  };
}

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  /* A sheet button can redraw the sheet before this runs; without isConnected the same tap would save twice. */
  if (!e.target.isConnected || e.target.closest("#sheet")) return;
  const t = e.target.closest("[data-tab],[data-gift],[data-stage],[data-track],[data-view],[data-open],[data-act],[data-do]"); if (!t) return;
  if (t.dataset.tab) { S.tab = t.dataset.tab; if (t.dataset.go) { S.track = t.dataset.go; ls.set("dz.track", S.track); S.stage = "new"; } render(); return scrollTo(0, 0); }
  if (t.dataset.gift) return openGift(t);
  if (t.dataset.do === "hidecheer") { ls.set("dz.cheerSeen." + USER, t.dataset.id); return render(); }
  if (t.dataset.stage) { S.stage = t.dataset.stage; ls.set("dz.stage", S.stage); return render(); }
  if (t.dataset.track) { S.track = t.dataset.track; ls.set("dz.track", S.track); S.stage = "new"; ls.set("dz.stage", "new"); return render(); }
  if (t.dataset.view) { S.newView = t.dataset.view; ls.set("dz.newView", S.newView); return render(); }
  if (t.dataset.open) return openJob(t.dataset.open);
  if (t.dataset.act) return act(t.dataset.act, t.dataset.id);
  if (t.dataset.do === "refresh") return load(false);
  if (t.dataset.do === "settings") return settingsSheet();
  if (t.dataset.do === "newkey") { settingsSheet(); $("#newkey").focus(); return $("#newkey").scrollIntoView({ block: "center" }); }
  if (t.dataset.do === "keydone") { ls.set("dz.keySince", Date.now()); return render(); }
  if (t.dataset.do === "me") return meSheet();
  if (t.dataset.do === "hideInstall") { ls.set("dz.hideInstall", true); return render(); }
});
const _render = render;
render = function () { _render(); if (S.token && S.doc && S.tab === "jobs" && S.stage === "new" && S.newView === "swipe") bindDeck(); };
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.token && Date.now() - S.loadedAt > 60000) load(true); });
addEventListener("online", () => { if (S.token) load(true); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
render();
if (S.token) load(true);
