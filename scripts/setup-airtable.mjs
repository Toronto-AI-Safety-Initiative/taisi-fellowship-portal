// Creates the tables and fields the portal needs in the fellowship base.
// Safe to run more than once: anything that already exists is left alone.
//
//   AIRTABLE_PAT=... node scripts/setup-airtable.mjs [baseId]
//
// Computed fields (lookups, rollups, formulas, last-modified times) cannot be
// created through the public Meta API, so this script only prints them at the
// end. Add those by hand in Airtable, or ask Claude to add them over the
// Airtable connector.

const PAT = process.env.AIRTABLE_PAT;
const BASE = process.argv[2] || process.env.AIRTABLE_BASE_ID || "app16GwTflH97nQy5";
if (!PAT) throw new Error("Set AIRTABLE_PAT");

const api = async (path, init = {}) => {
  const res = await fetch(`https://api.airtable.com/v0/meta/bases/${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${PAT}`, "Content-Type": "application/json" },
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${init.method || "GET"} ${path}: ${JSON.stringify(body)}`);
  return body;
};

const text = (name, description) => ({ name, type: "singleLineText", ...(description && { description }) });
const long = (name) => ({ name, type: "multilineText" });
const rich = (name, description) => ({ name, type: "richText", ...(description && { description }) });
const num = (name, description) => ({ name, type: "number", options: { precision: 0 }, ...(description && { description }) });
const email = (name, description) => ({ name, type: "email", ...(description && { description }) });
const check = (name, description) => ({
  name, type: "checkbox", options: { icon: "check", color: "greenBright" }, ...(description && { description }),
});
const select = (name, choices) => ({ name, type: "singleSelect", options: { choices: choices.map((c) => ({ name: c })) } });
const link = (name, tableName) => ({ name, type: "multipleRecordLinks", link: tableName });
const key = text("Key", "Set by the portal to find this row again. Do not edit.");

// Order matters: a table must exist before another links to it.
const TABLES = [
  {
    name: "Weeks",
    description: "One row per week of the curriculum. Edits here are a draft; the admin view's Publish button copies the week and its readings into Live, which is what fellows see.",
    fields: [
      text("Name", 'Shown as the tab label, e.g. "Week 1".'),
      num("Number", "0 to 6. Matches the cohort's Current Week."),
      text("Title", 'Short theme for the week, e.g. "AI progress".'),
      check("Published", "Tick to show this week's readings to fellows."),
      rich("Goals", "Shown above the readings. Markdown."),
      text("Governance title", "Replaces Title for AI Governance and Safety cohorts. Empty means the same title."),
      rich("Governance goals", "Replaces Goals for AI Governance and Safety cohorts. Empty means the same text."),
      rich("Next week", "A peek at next week, shown at the bottom of the page as subject to change."),
      rich("Governance next week", "Replaces Next week for AI Governance and Safety cohorts. Empty means the same."),
      rich("Reflection prompts", "Optional prompts shown beside the reflections table. Markdown."),
      rich("Facilitator guide", "Only facilitators see this. Markdown."),
      long("Live", "The published version fellows and facilitators see, written by the admin view's Publish button. Don't edit by hand."),
      { name: "Published at", type: "dateTime", options: { dateFormat: { name: "iso" }, timeFormat: { name: "24hour" }, timeZone: "America/Toronto" } },
    ],
  },
  {
    name: "Readings",
    description: "Readings shown in the portal, grouped by Section in Order.",
    fields: [
      text("Title"),
      link("Week", "Weeks"),
      { name: "URL", type: "url" },
      select("Section", ["Core", "Recommended", "Extra", "Algorithmic progress", "Takeoff modelling"]),
      text("Time", 'Estimated reading time as shown to fellows, e.g. "13 min".'),
      rich("Note", "Optional line under the title. Markdown, so it can hold extra links."),
      num("Order", "Sort order within the week."),
      link("Part of", "Readings"),
    ],
  },
  {
    name: "Portal Accounts",
    description:
      "Created by the portal when someone sets their password. Delete a row to let that person set up their account again.",
    fields: [
      email("Email", "The address they sign in with."),
      select("Role", ["Fellow", "Facilitator", "Admin"]),
      link("Fellow", "Fellows"),
      link("Facilitator", "Facilitators"),
      text("Password hash", "scrypt hash. Never shown anywhere."),
      long("Dismissed reminders"),
      { name: "Last sign-in", type: "dateTime", options: { dateFormat: { name: "iso" }, timeFormat: { name: "24hour" }, timeZone: "America/Toronto" } },
    ],
  },
  {
    name: "Reading Logs",
    description: "A fellow's or facilitator's rating, time taken and done state for one reading. Written by the portal.",
    fields: [
      text("Name"),
      key,
      link("Fellow", "Fellows"),
      link("Reading", "Readings"),
      link("Facilitator", "Facilitators"),
      { name: "Rating", type: "rating", options: { icon: "star", max: 5, color: "yellowBright" } },
      { name: "Time vs estimate", type: "singleSelect", options: { choices: [{ name: "Less" }, { name: "About" }, { name: "More" }] }, description: "How long the reading took next to its listed time, from the quick question after marking it read. Written by the portal." },
      num("Minutes", "How long the reading took them."),
      check("Done", "They marked the reading as completed."),
    ],
  },
  {
    name: "Notes",
    description: "Each person's private notes for a week, from the notes panel in the portal.",
    fields: [
      text("Name"),
      key,
      link("Fellow", "Fellows"),
      link("Facilitator", "Facilitators"),
      num("Week"),
      long("Notes"),
      long("Personal guide", "Facilitators only: their own edited copy of the week's facilitator guide (Markdown). Empty means they see the original."),
    ],
  },
  {
    name: "Reminders",
    description: "Messages shown in the portal's inbox until each person marks them done. Written from the admin Inbox tab.",
    fields: [
      text("Title"),
      long("Message"),
      { name: "Link", type: "url" },
      select("Audience", ["Everyone", "Fellows", "Facilitators"]),
      link("Cohort", "Cohorts"),
    ],
  },
  {
    name: "Portal Settings",
    description: "Links behind the portal's buttons. Edited from the admin view. A feedback link left empty uses the portal's built-in form.",
    fields: [text("Setting"), { name: "URL", type: "url" }, long("Data")],
  },
  {
    name: "Confirmation Form",
    description: "Fellows confirming their spot, from the public form at /confirm. Fellow is linked when the name matches exactly one fellow.",
    fields: [
      text("Name"),
      text("Discord ID"),
      { name: "I commit to attending all sessions, or letting my facilitator know a week in advance if I cannot attend that week", type: "checkbox", options: { icon: "check", color: "greenBright" } },
      { name: "I commit to completing the readings before every session", type: "checkbox", options: { icon: "check", color: "greenBright" } },
      // The pre/post survey, 1 to 7 each (see CONFIRM.survey in src/lib/schema.ts).
      ...[
        "I could explain to a smart friend, in under 5 minutes, why some researchers think advanced AI could pose catastrophic risks.",
        "I can name at least 5 organizations working on AI safety and roughly what each one focuses on.",
        "I understand what the major AI labs are doing on safety and how their approaches differ.",
        "If I wanted to start working in AI safety tomorrow, I would know exactly what my first steps should be.",
        "I know what specific problem in AI safety I'd like to contribute to, or the way I'd like to contribute.",
        "I have a realistic sense of which skills I'm missing for the kind of AI safety work I'd want to do.",
        "How likely are you to pursue a career in AI safety?",
      ].map((name) => ({ name, type: "number", options: { precision: 0 } })),
      select("Can you attend the TAISI x Trajectory Labs mixer on Thursday, November 12 at 7 pm?", ["No", "Unsure", "Probably"]),
      { name: "On a scale of 1-10, how excited would you be for a social with other fellows in early October?", type: "number", options: { precision: 0 } },
      long("Anything else?"),
      link("Fellow", "Fellows"),
    ],
  },
  {
    name: "Sign-up Requests",
    description:
      "Someone who tried to sign up with an email that isn't on any application or facilitator record. An admin links them to the right person from the portal's People tab, which emails them a setup link.",
    fields: [text("Email"), text("Name"), select("Status", ["Waiting", "Linked", "Dismissed"]), link("Fellow", "Fellows"), link("Facilitator", "Facilitators")],
  },
  {
    name: "Memos",
    description: "A facilitator's note to their cohort for one week, shown above that week's readings. Written from the facilitator's Readings tab.",
    fields: [text("Name"), key, link("Cohort", "Cohorts"), num("Week"), long("Memo"), link("Facilitator", "Facilitators")],
  },
  {
    name: "Cohort Visits",
    description:
      "A fellow visiting another cohort's session for one week. Once the host marks them present, their own Week N attendance reads \"Attended different cohort\"; this row says which cohort.",
    fields: [
      text("Name"),
      key,
      link("Fellow", "Fellows"),
      link("Cohort", "Cohorts"),
      num("Week"),
      text("Added by"),
      check("Planned", "Not marked present by the host facilitator yet. Cleared once they are."),
    ],
  },
  {
    name: "Session Changes",
    description: "Changes to the weekly schedule, from the admin portal: dates with no sessions, one session moved, a substitute facilitator, and facilitators saying they can't make a session.",
    fields: [
      text("Name"),
      select("Kind", ["No sessions", "Moved", "Substitute", "Can't facilitate"]),
      link("Cohorts", "Cohorts"),
      { name: "From", type: "date", options: { dateFormat: { name: "iso" } } },
      { name: "To", type: "date", options: { dateFormat: { name: "iso" } } },
      num("Week"),
      { name: "New date", type: "date", options: { dateFormat: { name: "iso" } } },
      text("Start time"),
      text("End time"),
      link("Facilitator", "Facilitators"),
      link("Substitute", "Facilitators"),
      text("Substitute name"),
      select("Status", ["Pending", "Approved", "Declined"]),
      long("Note"),
      text("Created by"),
    ],
  },
  {
    name: "Session Requests",
    description: "Fellows asking to miss a session or switch to another cohort for one week, from the portal. Admins approve on the Sessions tab.",
    fields: [
      text("Name"),
      link("Fellow", "Fellows"),
      num("Week"),
      { name: "Date", type: "date", options: { dateFormat: { name: "iso" } } },
      link("From cohort", "Cohorts"),
      link("To cohort", "Cohorts"),
      select("Kind", ["Can't make it", "Only if I can switch"]),
      select("Status", ["Pending", "Waiting", "Approved", "Declined", "Withdrawn", "Noted"]),
      long("Reason"),
      check("Tell facilitator"),
      text("Decided by"),
      { name: "Decided at", type: "dateTime", options: { dateFormat: { name: "iso" }, timeFormat: { name: "24hour" }, timeZone: "America/Toronto" } },
    ],
  },
];

const ATTENDANCE = ["Fully present", "Left early", "Absent with warning", "Absent without warning", "Attended different cohort"];

// Fields added to tables that already exist. Attendance lives on Fellows as
// one column per week, which is what the facilitator screen writes to.
const EXTRA_FIELDS = {
  Fellows: [
    email("Email", "Used to match the fellow when they set up their portal account."),
    link("Cohort", "Cohorts"),
    link("Applicant", "Applicants"),
    ...[1, 2, 3, 4, 5, 6].map((n) => select(`Week ${n} attendance`, ATTENDANCE)),
    select("Status", ["Dropped out", "Declined", "Deferred to winter"]),
    long("Status reason"),
    { name: "Ticked to-dos", type: "multilineText", description: "To-dos this fellow ticked off by hand in the portal, one per line (confirm, week1-readings, feedback-N). Written by the portal." },
    { name: "Feedback given", type: "multipleSelects", options: { choices: [1, 2, 3, 4, 5, 6].map((n) => ({ name: `Week ${n}` })) }, description: "Weeks they sent session feedback. Only marks that they did; the feedback itself isn't linked to them." },
  ],
  Facilitators: [text("Discord ID", "Their Discord user ID (a number), for the cohort channels.")],
  Cohorts: [
    select("Meeting day", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]),
    text("Start time", '24-hour, e.g. "18:00".'),
    text("End time", '24-hour, e.g. "20:00".'),
    select("Track", ["AI Safety Fundamentals", "AI Governance and Safety"]),
    text("Address", "Street address where the cohort meets. Shown on dashboards, linked to a map."),
  ],
  "participant feedback form": [
    link("Cohort", "Cohorts"),
    // Shown to the cohort's facilitator, without names.
    long("What could your facilitator have done better?"),
    long("Is there anything your facilitator did that worked really well?"),
  ],
};

const COMPUTED = `
Computed fields to add by hand (the Meta API cannot create these):
  Fellows.Application primary email  rollup  Applicant -> Primary email address, ARRAYJOIN(values, ",")
  Reading Logs.Updated            last modified time
`;

const schema = await api("/tables");
const byName = new Map(schema.tables.map((t) => [t.name, t]));
const resolve = (field) => {
  if (!field.link) return field;
  const target = byName.get(field.link);
  if (!target) throw new Error(`Link target ${field.link} missing`);
  const { link: _, ...rest } = field;
  return { ...rest, options: { linkedTableId: target.id } };
};

async function ensureFields(table, fields) {
  const have = new Set(table.fields.map((f) => f.name.toLowerCase()));
  for (const field of fields) {
    if (have.has(field.name.toLowerCase())) continue;
    const created = await api(`/tables/${table.id}/fields`, { method: "POST", body: JSON.stringify(resolve(field)) });
    table.fields.push(created);
    console.log(`  + ${table.name}.${field.name}`);
  }
}

for (const spec of TABLES) {
  let table = byName.get(spec.name);
  if (!table) {
    // Create with the primary field alone, then add the rest, so links can
    // point back at tables created earlier in this same run.
    table = await api("/tables", {
      method: "POST",
      body: JSON.stringify({ name: spec.name, description: spec.description, fields: [spec.fields[0]] }),
    });
    byName.set(spec.name, table);
    console.log(`Created table ${spec.name} (${table.id})`);
  }
  await ensureFields(table, spec.fields.slice(1));
}

for (const [name, fields] of Object.entries(EXTRA_FIELDS)) {
  const table = byName.get(name);
  if (!table) throw new Error(`Expected table ${name}`);
  await ensureFields(table, fields);
}

console.log(COMPUTED);
