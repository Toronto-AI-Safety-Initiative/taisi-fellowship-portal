// Table and field IDs in the fellowship base. IDs rather than names, so a
// field renamed in Airtable does not break the portal. The script in
// scripts/setup-airtable.mjs creates the portal's own tables; if the base is
// ever rebuilt, rerun it and update the IDs here.

export const T = {
  fellows: "tblAR8AKDRJWs32Ev",
  facilitators: "tblDJvqb45iO7EJY7",
  cohorts: "tblL68lYXvclRfTdq",
  weeks: "tbl10nXyEITsKNue2",
  readings: "tbloGR5LGAbsqCC9R",
  accounts: "tbl9sKozRzJE6Fqc8",
  readingLogs: "tblQ7s9gI3q78YJPO",
  notes: "tbliMkKjwdUpAsuQH",
  reminders: "tblb7b5psbFpcr6cr",
  visits: "tblmKIJz0x0lcOpKn",
  sessionFeedback: "tblO6BmlyGTz5IBQU",
  facilitatorReport: "tbl7nniLO50cVHlCz",
  anonymousFeedback: "tblz2HPlq0Vdg06AP",
  settings: "tbldKNFUlQq5GyxdW",
  memos: "tblLy7abJE0lO4lAa",
  applicants: "tbla2aXFFH1UzLLFK",
  signupRequests: "tblpF9opbgpNvXGoN",
  sentEmails: "tblFzSpMzowHOAdPa",
  requests: "tblPh8LV40Ecjq7Zr",
  changes: "tbl4Nq9gcnJzlvn2f",
  confirmations: "tbldFtdeNLu6SGhQv",
  finalSurvey: "tbl3aESQ0izJR8XSs",
} as const;

export const F = {
  fellows: {
    name: "fldUD4grXjDNHKyy7",
    email: "fld3LHwjD5mHHHbMG",
    cohort: "fldoMWQdbqUtbDw3S",
    primaryEmail: "fldJkFLD5j9qmblEk",
    applicant: "fldhP4KG5oSAaeg5e",
    timetable: "fld4B6EoiN4YjqOaq",
    feedbackGiven: "fldlzJHbUHKnz4Mxf",
    // To-dos the fellow ticked off by hand, one key per line.
    ticked: "fldcVmEfgorbCysdd",
    discord: "fldBRr9I5FAhADSdR",
    // The fellow's row in Confirmation Form.
    confirmation: "fldk8sBVrdZaXTKq1",
    status: "fld1DlcQ9NedODAzj",
    // Why they dropped out or declined, if known. Only admins see it.
    statusReason: "fldtMRkBmr04Lwur9",
  },
  applicants: {
    schoolEmail: "fld8Q9YmTp9eBuFBC",
    primaryEmail: "fldPaxhWwdGDDExLP",
    major: "fldcSUaZreov5xdbU",
    year: "fldThbTYRfzAKXlpO",
    track: "fld5GqIVIYP3C4eAw",
    prior: "fld2xHDmirPMyPHNW",
    hopes: "fldoQ8PG57XgHKkEz",
    ml: "fldj5pVv8teVICpLg",
    linkedin: "fldHhOP4m884KI6hk",
    resume: "fld6QFRBmDif2h5ss",
  },
  facilitators: {
    name: "fldUeh2g7YsOsB2ET",
    email: "fldVPxR0opNXnVaZm",
    cohorts: "fldidYQxE4RPFsoTB",
    discord: "fldxWlPG8jAJlq4fW",
    preferences: "fldcbEfUr5YFL26wE",
    comments: "fld7AoyUEfBB66awu",
    // The half-hour slots they're free, one multiple-select per weekday,
    // Monday first.
    availability: [
      "fldeLJj5HbbIXRzGR",
      "fldFcFosiToDxrqVc",
      "fldQDyAjvLitnbz6l",
      "fldydYBi5vhAmatWI",
      "fldIsLn6QPw3UXXRV",
      "fldb7kc5qir4BAfVx",
      "fldrkIUu6AF2ZeW9G",
    ],
  },
  cohorts: {
    name: "fldAPqSOYb08MbO72",
    facilitators: "fldIkNql9BEBxOrC5",
    currentWeek: "fldmAnQKZcW7vA0ib",
    format: "fld56x7oVUfI7Q1tO",
    sessionDoc: "fldVp6s7jR18PAapT",
    groupName: "fldkDCgJDae4FKirJ",
    location: "fldrpHVPGfk84obl2",
    meetingDay: "fldUcXN3t77Op8h2V",
    startTime: "fldKnp8H4KMSFzW8v",
    endTime: "fldUk3pYHGLJlZwPO",
    firstMeeting: "fldksNt4c15GXnCxT",
    lastMeeting: "fldaowZzwdqWbJAi1",
    track: "fldysV3F3fsXly6QG",
    address: "fldA6GgDdEGLV9OWc",
  },
  weeks: {
    name: "fldNgjDLRdEVbQKND",
    number: "fldfyvVazJS5Cm0vZ",
    title: "fldPrs1RGLhIC5fHW",
    published: "fldaijsrAUfrbeBdn",
    goals: "fldIpdRhnwhN49o5I",
    prompts: "fldVOLM02bVnDoCfM",
    guide: "fldIypaGc5G7QzZBy",
    live: "fldycj1X8HH2s2pjr",
    publishedAt: "fld1g4BQeOjaV37Db",
    // Replace Title and Goals for governance cohorts; empty means the same.
    govTitle: "fld2rvuqdE9ysGPSV",
    govGoals: "fldhWnhxPU85YhHSm",
    // A peek at next week, at the bottom of the page.
    nextWeek: "fldo30ENSeFQVdXtr",
    govNextWeek: "fld4kjj6ZTnb7qMNv",
  },
  readings: {
    title: "fldzmP5nk8RuHuI1w",
    week: "fldDrXN37oyT2hlYe",
    url: "fldZsjlpLq3vaWUby",
    section: "fld20FSIbpiYGEcBk",
    time: "fldOXnktZVsS14zgJ",
    note: "fldA2BwmJU6UczC1L",
    order: "fld2L3ut2wIrW6Oeo",
    partOf: "fldbH5Yk6KMZflSNC",
    tracks: "fldIMAjNTkUCPZEu5",
    tag: "fld4DrzXtKS9i0Hwc",
    // A small heading within the section, and the reading this one can be
    // read instead of.
    heading: "fldSgIsr6BEmJSpcJ",
    insteadOf: "fldyE9Nk6FJAeQgQl",
    // The cohorts it's shown to; empty means every cohort.
    cohorts: "fldAkDFcd02KJR2Ie",
  },
  accounts: {
    email: "fldvMQXCpFxrrSoKY",
    role: "fldEZTZAyiVgZLLTm",
    fellow: "fldLwbRPc5JjqO4Ws",
    facilitator: "fld5GC4Xl2u9fikV3",
    passwordHash: "fldsQRh0PWx3dWgXm",
    lastSignIn: "fldzlP9tIPQ9uPTN8",
    dismissed: "fld1NP1SrZlm1ecy9",
  },
  readingLogs: {
    name: "fld1giHYhUe9Pg43l",
    key: "fldSQWHNjUTPbh8DJ",
    fellow: "fldVDp1b2m1hVCgDd",
    reading: "fldhxkDUGMJTj5ctF",
    facilitator: "fldq1iUpqOh2KDzBQ",
    rating: "fldkwrjKwYP6d7zcI",
    minutes: "fldP2qd7G8cawPxFi",
    done: "fldqRNzZScBWKRaSx",
    // When it was first and last marked read, and last unmarked.
    firstRead: "fldq1F8fCNP7kYAGT",
    lastRead: "fldjj2Abx5jNwOVZL",
    lastUnread: "fldFi1zr2VqEpEXLu",
    // The quick question after marking it read: how long it took next to its
    // listed time ("Less", "About" or "More").
    estimate: "fldcKbEO5Ppk81Kls",
    // From the ⋯ menu: a flagged problem, and feedback on the reading.
    problem: "fldQ8n8dhWFfaEjUI",
    feedback: "fldOkFIO05HhzO2gz",
    agree: "fldrLQ8dPxs1RmRTc",
    understanding: "fldbkP0lxEJcQ78uz",
  },
  notes: {
    name: "fldPsH4qxxfv4Bdlk",
    key: "fldxTptYMihqQoJo4",
    fellow: "fldimv54686YPkSu0",
    facilitator: "fldwT4IxHaApDp5oe",
    week: "fldxqq6qaoHFMgvwq",
    notes: "fld0uK6WxGFLtXQYR",
    personalGuide: "fldpenc3Aj6mXKKdh",
  },
  reminders: {
    title: "fldojsc6mRzIsctHm",
    message: "fldInDRF20jxl2pL6",
    link: "fldqRSZ7OeZdQcDUp",
    audience: "fldjY6zJgvTfWotpi",
    cohort: "fld6K6mQ6Nq5HUgY4",
  },
  visits: {
    name: "fldksj8b733VbIyyi",
    key: "fldb7L5hhdV9mVIJB",
    fellow: "fldq6W9u5p3Z9T6wp",
    cohort: "fldwxmaq8iexLCpOf",
    week: "fldOjGa6CgR56Y5hN",
    addedBy: "fldnDSiYKDDwldixC",
    // Ticked when an admin moves the fellow here ahead of the session.
    planned: "fld8gpyD2SGgaqWGR",
  },
  sessionFeedback: {
    date: "fldS4uisoUDJO1T6Y",
    week: "fldxvqgxBeRokMx5n",
    overall: "fldPkL7tF49XVQzE7",
    facilitation: "fldC0efyiAmAfLKvf",
    food: "fldnD59excE1dSqN1",
    workedWell: "fldejI0wANh89jXJn",
    notSoWell: "fldo3YZRwIb6bswo1",
    suggestions: "fldT54LcqOrTEw3kZ",
    comments: "fldL6pil6wZjxPK0z",
    prepTime: "fldz8X98LBfXUv6FY",
    name: "fldix7ghTKdFsXYtc",
    cohort: "fldWT72Y1CurVKPgH",
    facilitatorBetter: "fldvYZxYJoDZmf4f1",
    facilitatorWell: "fldK3gPQ1MrAbWKXq",
    poorTopic: "fldH3xn9pYrFipfbf",
    grasped: "fldPIm8vspuGMwGMu",
    diveDeeper: "fldzeOlxn8GMAxHbo",
  },
  facilitatorReport: {
    name: "fldl6kSATinAHAF4d",
    cohort: "fldpAmh0H6Em7Jh2j",
    week: "fld6NiujsPbvEbVEk",
    overall: "flduhru5qp5K3bmqT",
    food: "fldLDDJIzdmmebBtG",
    comments: "fldrybns3sIjySzUf",
    support: "fldgLS1ZACv7EUijj",
    guide: "fld9t7hDSmnRLXZl7",
    anythingElse: "fldcm5vVUGRODZ06L",
    prepTime: "fldi9SavkgV64wDfV",
    poorTopic: "flds67vtrRO0cO4ap",
    grasped: "fldLn5eMSlR00oovi",
    // Fellows the facilitator flagged as doing well, or worth talking to.
    highlighted: "fldJzXRbtxezSq6Rd",
    highlightNote: "fldXT5v3zfU3AuzgM",
  },
  anonymousFeedback: {
    name: "fldqv1wtRLfwKT716",
    notes: "fldNI8iwRJvpH1sEk",
  },
  memos: {
    name: "fldQnxAXGG7Zh0kJm",
    key: "fldxp7dN9W3J07uX4",
    cohort: "fldy8x6tnNQEwAiQ7",
    week: "fldY0fbgnq4KRSOTi",
    memo: "fldOPQbkNWX56zt5F",
    facilitator: "fldyT8keBpXj3G3rQ",
  },
  // Changes to the weekly schedule; see CHANGE_KINDS.
  changes: {
    name: "fldLFIWaQa4GxTjBM",
    kind: "fldQhxaA4JlRLiCHI",
    cohorts: "fldRN17zpUTrWOvw3",
    from: "fldw69LYI9DyT00Pm",
    to: "fldhA8DdUknsiaREK",
    week: "fld9mxxNwp8V9HuyS",
    newDate: "fldVP5mtQTol51EXZ",
    start: "fldAE97bGsLz0zhxi",
    end: "fldOXReTV4DSiB8eU",
    facilitator: "fldW7AmWnhzEkTlv5",
    substitute: "flddqlFvlrUN6twVV",
    substituteName: "fldumr8SCpoyAj5Im",
    status: "fld62OJYgDYYjUyK9",
    note: "fldOmdM65iOhKQfrs",
    createdBy: "fld7TZMQvKNGDRVvq",
  },
  // A fellow asking to miss a session or switch cohorts for one week.
  requests: {
    name: "fldn837WxieU3KN36",
    fellow: "fldYEExhpbPQq8xRj",
    week: "fld3xsoM0cSB8fW6H",
    date: "fld5pwTswtrKX3dP0",
    from: "fldLeWn2T3Ds5uy9h",
    to: "fldbZhhdHgZPYPeP5",
    kind: "flddrNeu9sCYi88bQ",
    status: "fldufPvPLPlcQ48qe",
    reason: "fldHXdLljl7L5xxq2",
    tellFacilitator: "fldlTSyhfLgkeUvzp",
    decidedBy: "fld0qBDyYx4Ng64W7",
    decidedAt: "fldJC1QTEkzzPEDYN",
  },
  sentEmails: {
    subject: "fldaDuPC7gIjUWaKT",
    to: "fldrNPJECiTmSradk",
    cc: "fldlYl3x5DoioaDqm",
    kind: "fldFfj1VzrLHh49mW",
    body: "fldPLxGEwLvHvpRXQ",
    sentAt: "fldP7rSVUX6gpJj28",
    fellow: "fld8i0X9OQaEqoaF2",
  },
  confirmations: {
    name: "fldCWCqCLYjeetcr0",
    discord: "fldKbLrF8kSP3IF4W",
    email: "fld9wRRIhxLKuFdxT",
    attend: "fldtAbP4shnZoR1XQ",
    readings: "fldLWkNcjfGxrGAVa",
    // The pre/post survey items, 1 to 7, in order.
    survey: [
      "fldTNY08yG5Tt9mRU",
      "fldGBdOPcABlUe0SG",
      "fldUSRMYojFd3Xfyc",
      "fld1DRXQlpUhXQ7WF",
      "fldDQ1lFa5zYtlhIa",
      "fldUbO1WEpLAW5vZq",
      "fldmy3bySK0Ng8soS",
    ],
    mixer: "fldI6jRDNUVWsVFIR",
    excitement: "fldcXI8oRFo7Eqi4m",
    anythingElse: "fld9SQpdXRogrqGma",
    fellow: "fld28m8M8gcYd6dTN",
  },
  // End of Fellowship Survey: one row per fellow, upserted on Key (their
  // Fellows record ID). `answers` maps each question id in
  // src/lib/finalSurvey.ts (and "id:row" for grid and readings rows) to its
  // field.
  finalSurvey: {
    name: "fldGCRDJtLUkUW067",
    key: "flda9kKeHXM9htiSZ",
    fellow: "fldRgXjG29P0NWCvf",
    cohort: "fldihiMULqHJAQnpj",
    track: "fldRMjkmPrZ38x5wq",
    sentAt: "fldRgAMnXneABwf3j",
    comments: "fldSuo77eCORm9oR1",
    answers: {
      confirm6: "fldvY9H0FcsOmw48b",
      confirm0: "fldpwbT9GBlk6MumP",
      confirm1: "fldZn78pRs8Zocv4c",
      confirm2: "flddlVbTlDd00jdqh",
      rsi: "fldwfNY2CDp2LsYus",
      confirm3: "fldCk1rLPwlyQuKHd",
      confirm4: "fld9tccxy8JDtfP3s",
      confirm5: "fldqFGHPpucltAKrH",
      fellowshipOverall: "fldAt8HqYXh6g8Q50",
      recommend: "fldJHzabkU1RfVrZa",
      "readings:1": "fldMFTw582uPRHrF0",
      "readings:2": "fldgZaSYsNSZ1Ll0t",
      "readings:3": "fldMya3MTrfjd7gQD",
      "readings:4": "fldOdF9tCPg5oEI2N",
      "readings:5": "fldMHtdVoyGnSM12Q",
      "readings:6": "fldOdHi8221w3oONw",
      discussions: "fld4La0QHJq2Jlhks",
      "parts:Your cohort": "fld376Msu3rq56fIB",
      "parts:Logistics (venue, food, scheduling)": "fldrd1nCvYcllhJVc",
      workload: "fldvSNJa9dI75MMup",
      length: "fldz3yddRt18Ht0aT",
      format: "fldcDLMXJ30z0u5HB",
      didWell: "fldMgtuuP0TULdlqn",
      oneNegative: "fldq26LKPd0BRGFVX",
      counterfactual: "fldwGuszmJtL1qYct",
      events: "fldC2PPsWJu1c1Bpz",
      bottlenecks: "fldNRVwDDArDcOLks",
      initiatives: "fldlHR8LSBXAFS8Gg",
      "initiatives:other": "fld4J3xfxla7bXGjy",
      chat: "fldQxXMhbpDQjMJuM",
      premortem: "fldFZX5nTyvtVWCkc",
      success: "fldkgtI42nyXq6QhJ",
      mentalHealth: "fld7HlEsHwytGb5Y2",
      memberProgram: "fldxKm07QAvWjABHR",
    } as Record<string, string>,
  },
  signupRequests: {
    email: "fldo379y9ZWo9lZO5",
    name: "fldn16tNJcymSOZRy",
    status: "fldmDGnDIzimIDEmN",
    fellow: "fldKAc4khfQSFYAcn",
    facilitator: "fldlg2gr1471oWZPe",
  },
  settings: {
    name: "fldhCuHGMq4rhkBnp",
    url: "fld4g5NOFGYP8yKi3",
    data: "fldT5btUSkp8NJ86w",
  },
} as const;

// Attendance is one single-select column per session week on Fellows.
export const ATTENDANCE_FIELDS: Record<number, string> = {
  1: "fldIScsHjcHZxMUzN",
  2: "fldqq96uGFWpUpHXI",
  3: "fldpkBULEwIO9ZA1p",
  4: "fldgpBonPJg7SqguP",
  5: "fldu7pVuBdkUggeW3",
  6: "fldHcFslXJTM74NkS",
};

// The choices on those columns, exactly as spelled in Airtable.
export const ATTENDANCE = [
  "Fully present",
  "Left early",
  "Absent with warning",
  "Absent without warning",
  "Attended different cohort",
] as const;
export type AttendanceStatus = (typeof ATTENDANCE)[number];
export const VISITED = "Attended different cohort" satisfies AttendanceStatus;

// Choices on Fellows.Status, exactly as spelled in Airtable. Empty means
// they're in the fellowship.
export const FELLOW_STATUSES = ["Dropped out", "Declined", "Deferred to winter"] as const;

// Choices on the two feedback tables' "Preparation time" fields.
export const FELLOW_PREP_TIMES = [
  "Less than 30 minutes",
  "30-60 minutes",
  "60-90 minutes",
  "90-120 minutes",
  "More than 2 hrs",
  "More than 3 hrs",
];
export const FACILITATOR_PREP_TIMES = [
  "30-60 minutes",
  "60-90 minutes",
  "90-120 minutes",
  "120-180 minutes",
  "180+ minutes",
];

// Links behind the portal's buttons, edited on the admin Links tab. The
// three feedback links fall back to the built-in forms when empty.
export const SETTINGS = [
  {
    name: "Session feedback form",
    help: "Fellows' end-of-session feedback button. Empty uses the built-in form.",
  },
  {
    name: "Anonymous feedback form",
    help: "Fellows' anonymous feedback button. Empty uses the built-in form.",
  },
  {
    name: "Facilitator session report",
    help: "Facilitators' session report button. Empty uses the built-in form.",
  },
  {
    name: "Shared doc",
    help: "A doc for everyone in the fellowship. Shown as a button to fellows and facilitators when set.",
  },
] as const;
export type SettingName = (typeof SETTINGS)[number]["name"];

// The Portal Settings row that holds the cohort planner's autosaved draft.
export const PLAN_SETTING = "Cohort plan";

// Staff sign in as admins.
export const isStaffEmail = (email: string) =>
  email.toLowerCase().endsWith("@taisi.ca");

// The application tracks, as spelled in Airtable, and their public
// tabs on the public /curriculum page (/<slug> opens that tab).
export const CURRICULA = [
  {
    track: "AI Safety Fundamentals",
    slug: "technical",
    title: "Technical track",
  },
  {
    track: "AI Governance and Safety",
    slug: "governance",
    title: "Governance track",
  },
] as const;
export const GOVERNANCE_TRACK = CURRICULA[1].track;

// Session requests. The portal only makes "Can't make it" ones now: the
// fellow misses their own session and may ask to switch. "Only if I can
// switch" is left for older rows. A switch waits for an admin or facilitator
// (Pending) unless it closes a loop of switches; missing a session without
// switching is just noted. "Permanent change" asks to move to another cohort
// for good (Week is 0); only admins decide those, and approving one changes
// the fellow's Cohort.
export const REQUEST_KINDS = ["Can't make it", "Only if I can switch", "Permanent change"] as const;
export const REQUEST_STATUSES = ["Pending", "Waiting", "Approved", "Declined", "Withdrawn", "Noted"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
// Schedule changes. "No sessions" blocks a date range for all cohorts (no
// Cohorts) or some; a session that falls in it moves to the next free week,
// and every later session moves with it. "Moved" puts one cohort's session
// for one week on another date or time. "Substitute" has someone else lead
// one cohort's session for one week. "Can't facilitate" is a facilitator
// saying they can't make a session: Pending until an admin finds a
// substitute or moves it, and fellows aren't told until then.
export const CHANGE_KINDS = ["No sessions", "Moved", "Substitute", "Can't facilitate"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

// Most fellows at one session, visitors included.
export const CAPACITY = 10;

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const AUDIENCES = ["Everyone", "Fellows", "Facilitators"] as const;

// Weeks 0 to 6. Week 0 is pre-reading with no session.
export const WEEK_NUMBERS = [0, 1, 2, 3, 4, 5, 6];

// The public confirmation form at /confirm. Questions and choices are worded
// exactly as the Confirmation Form table's fields and options in Airtable.
export const CONFIRM = {
  // Fellows can change their answers (in the portal, or by sending the
  // form again) until this moment.
  editUntil: "2026-09-27T23:59:59-04:00",
  attend:
    "I commit to attending all sessions, or letting my facilitator know a week in advance if I cannot attend that week",
  readings: "I commit to completing the readings before every session",
  // The pre/post fellowship survey: seven items on a 1 to 7 scale, stored
  // in this order. The form asks the `first` one first and the optional ones
  // under an "Optional" heading at the end,
  // as numbers. Item 6 is only asked when item 5 is 4 or higher (`askIf.item`
  // counts from 0).
  survey: [
    {
      text: "I could explain to a smart friend, in under 5 minutes, why some researchers think advanced AI could pose catastrophic risks.",
      scale: "agree",
    },
    {
      text: "I can name at least 5 organizations working on AI safety and roughly what each one focuses on.",
      scale: "agree",
    },
    {
      text: "I understand what the major AI labs are doing on safety and how their approaches differ.",
      scale: "agree",
      optional: true,
    },
    {
      text: "If I wanted to start working in AI safety tomorrow, I would know exactly what my first steps should be.",
      scale: "start",
      optional: true,
    },
    {
      text: "I know what specific problem in AI safety I'd like to contribute to, or the way I'd like to contribute.",
      scale: "agree",
      optional: true,
    },
    {
      text: "I have a realistic sense of which skills I'm missing for the kind of AI safety work I'd want to do.",
      scale: "agree",
      optional: true,
      askIf: { item: 4, atLeast: 4 },
    },
    {
      text: "How likely are you to pursue a career in AI safety?",
      scale: "likely",
      first: true,
    },
  ],
  scales: {
    agree: [
      "Strongly disagree",
      "Disagree",
      "Somewhat disagree",
      "Neutral",
      "Somewhat agree",
      "Agree",
      "Strongly agree",
    ],
    start: [
      "I don't know where I'd even start",
      "Disagree",
      "Somewhat disagree",
      "Neutral",
      "Somewhat agree",
      "Agree",
      "Strongly agree",
    ],
    likely: [
      "Extremely unlikely",
      "Unlikely",
      "Somewhat unlikely",
      "Unsure",
      "Somewhat likely",
      "Likely",
      "Extremely likely",
    ],
  },
  // Optional, like socials.
  mixer: {
    question:
      "Can you attend the TAISI x Trajectory Labs mixer on Thursday, November 12 at 7 pm?",
    choices: ["No", "Unsure", "Probably"],
  },
  // Optional, 1 to 10.
  excitement:
    "On a scale of 1-10, how excited would you be for a social with other fellows in early October?",
  // Optional, free text.
  anythingElse: "Anything else?",
} as const;
