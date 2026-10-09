// Brings Discord in line with Airtable. `node discord-sync.mjs` is a dry run;
// `node discord-sync.mjs apply` makes the changes.
// - Active fellows: their track role (technical-fellow / governance-fellow),
//   and access to their own cohort channel, #fellowship-questions and #all-fellows.
// - Dropped out / declined / deferred: those removed.
// - A fellow's access to another cohort's channel is left alone if they have a
//   Cohort Visit there (temporary switch); otherwise it's removed (permanent move).
// - Facilitators are not touched.
const APPLY = process.argv[2] === "apply";
const G = "1410052821864157198", A = "https://discord.com/api/v10", CAT = "1553106980703436862";
const DH = { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" };
const AH = { Authorization: `Bearer ${process.env.AIRTABLE_PAT}` };
const ROLE = { "AI Safety Fundamentals": "1415140821375647824", "AI Governance and Safety": "1410391895934238730" };
const ROLE_NAME = { "1415140821375647824": "technical-fellow", "1410391895934238730": "governance-fellow" };
const SHARED = { "1553163680538034370": "fellowship-questions", "1553163851682549951": "all-fellows" };
const VIEW = "68608";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function discord(method, path, body) {
  for (;;) {
    const r = await fetch(A + path, { method, headers: DH, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429) { await sleep(((await r.json()).retry_after ?? 1) * 1000 + 200); continue; }
    if (method === "GET") return r.json();
    return r.status;
  }
}
async function table(id, fields) {
  const out = []; let offset = "";
  do {
    const q = new URLSearchParams({ returnFieldsByFieldId: "true", ...(offset && { offset }) });
    fields.forEach((f) => q.append("fields[]", f));
    const j = await (await fetch(`https://api.airtable.com/v0/app16GwTflH97nQy5/${id}?${q}`, { headers: AH })).json();
    out.push(...j.records); offset = j.offset;
  } while (offset);
  return out;
}

const cohorts = await table("Cohorts", ["fldysV3F3fsXly6QG"]);
const fellows = await table("Fellows", ["fldUD4grXjDNHKyy7", "fldoMWQdbqUtbDw3S", "fldBRr9I5FAhADSdR", "fld1DlcQ9NedODAzj"]);
const visits = await table("tblmKIJz0x0lcOpKn", ["fldq6W9u5p3Z9T6wp", "fldwxmaq8iexLCpOf"]);
const cohortRows = await (await fetch("https://api.airtable.com/v0/app16GwTflH97nQy5/Cohorts", { headers: AH })).json();
const label = Object.fromEntries(cohortRows.records.map((r) => [r.id, r.fields["Cohort Name"]]));
const track = Object.fromEntries(cohorts.map((r) => [r.id, typeof r.fields.fldysV3F3fsXly6QG === "string" ? r.fields.fldysV3F3fsXly6QG : r.fields.fldysV3F3fsXly6QG?.name]));

const channels = (await discord("GET", `/guilds/${G}/channels`)).filter((c) => c.parent_id === CAT);
const cohortChannels = channels.filter((c) => !SHARED[c.id]);
// "Leo - Alignment - 3" -> number 3 -> channel "3-…"
const channelFor = (cohortId) => {
  const n = /(\d+)\s*$/.exec(label[cohortId] ?? "")?.[1];
  return cohortChannels.find((c) => c.name.startsWith(`${n}-`));
};
const has = (c, uid) => c.permission_overwrites.some((o) => o.type === 1 && o.id === uid);

// Airtable often has a username rather than the numeric ID: find that
// member in the server (an ID written inside the text wins).
async function resolve(text) {
  const id = /\d{17,21}/.exec(text)?.[0];
  if (id) return id;
  const handle = text.replace(/\s*(#\d{4}|\(\d{4}\))\s*$/, "").replace(/^@/, "").trim().toLowerCase();
  const found = await discord("GET", `/guilds/${G}/members/search?${new URLSearchParams({ query: handle, limit: "10" })}`);
  const m = (Array.isArray(found) ? found : []).find((x) => x.user.username.toLowerCase() === handle || (x.user.global_name ?? "").toLowerCase() === handle);
  return m?.user.id ?? "";
}

const plan = [];
const missingId = [], notInServer = [];
for (const f of fellows) {
  const name = f.fields.fldUD4grXjDNHKyy7;
  let uid = String(f.fields.fldBRr9I5FAhADSdR ?? "").trim();
  const status = typeof f.fields.fld1DlcQ9NedODAzj === "string" ? f.fields.fld1DlcQ9NedODAzj : f.fields.fld1DlcQ9NedODAzj?.name ?? "";
  const cohort = (f.fields.fldoMWQdbqUtbDw3S ?? [])[0];
  const active = !status && !!cohort;
  if (!uid) { if (active) missingId.push(name); continue; }
  const raw = uid;
  if (!/^\d{15,21}$/.test(uid)) uid = await resolve(uid);
  if (!uid) { if (active) missingId.push(`${name} ("${raw}" not found in the server)`); continue; }
  const member = await discord("GET", `/guilds/${G}/members/${uid}`);
  const inServer = !!member.user;
  if (active && !inServer) notInServer.push(name);
  const own = active ? channelFor(cohort) : undefined;
  const visited = new Set(visits.filter((v) => (v.fields.fldq6W9u5p3Z9T6wp ?? [])[0] === f.id).map((v) => channelFor((v.fields.fldwxmaq8iexLCpOf ?? [])[0])?.id));
  // Roles
  if (inServer) {
    const want = active ? ROLE[track[cohort]] : undefined;
    for (const rid of Object.keys(ROLE_NAME)) {
      const hasRole = member.roles.includes(rid);
      if (rid === want && !hasRole) plan.push({ name, what: `add role ${ROLE_NAME[rid]}`, run: () => discord("PUT", `/guilds/${G}/members/${uid}/roles/${rid}`) });
      if (rid !== want && hasRole) plan.push({ name, what: `remove role ${ROLE_NAME[rid]}${status ? ` (${status})` : ""}`, run: () => discord("DELETE", `/guilds/${G}/members/${uid}/roles/${rid}`) });
    }
  }
  // Cohort channels
  for (const c of cohortChannels) {
    const should = own?.id === c.id;
    if (should && !has(c, uid)) plan.push({ name, what: `add to #${c.name}`, run: () => discord("PUT", `/channels/${c.id}/permissions/${uid}`, { type: 1, allow: VIEW, deny: "0" }) });
    if (!should && has(c, uid)) {
      if (active && visited.has(c.id)) continue; // temporary switch: leave it
      plan.push({ name, what: `remove from #${c.name}${status ? ` (${status})` : ""}`, run: () => discord("DELETE", `/channels/${c.id}/permissions/${uid}`) });
    }
  }
  // Shared fellow channels
  for (const c of channels.filter((c) => SHARED[c.id])) {
    if (active && !has(c, uid)) plan.push({ name, what: `add to #${c.name}`, run: () => discord("PUT", `/channels/${c.id}/permissions/${uid}`, { type: 1, allow: VIEW, deny: "0" }) });
    if (!active && has(c, uid)) plan.push({ name, what: `remove from #${c.name} (${status || "no cohort"})`, run: () => discord("DELETE", `/channels/${c.id}/permissions/${uid}`) });
  }
}

for (const p of plan) console.log(`${APPLY ? "DOING" : "WOULD"}: ${p.name}: ${p.what}`);
if (!plan.length) console.log("Nothing to change.");
if (missingId.length) console.log("\nActive fellows without a usable Discord ID:", missingId.join("; "));
if (notInServer.length) console.log("\nActive fellows not in the server (roles can't be given until they join):", notInServer.join("; "));
if (APPLY) for (const p of plan) { const s = await p.run(); if (s >= 300) console.log("FAILED", p.name, p.what, s); }
