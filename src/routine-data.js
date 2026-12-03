// Data of the routine module (docs/DESIGN-ui-routine.md, milestone R1): what a hero's week looks like by kind of job.
// Days are JavaScript weekdays (0 = Sunday). Times are "HH:MM" in the in-story clock.

const ROUTINE_KINDS = ["work", "commute", "appointment", "commitment"];
const ROUTINE_APPOINTMENT_KINDS = ["work", "admin", "family", "friend", "medical", "other"];
const ROUTINE_MAX_APPOINTMENTS = 30;
const ROUTINE_MAX_LEAVE = 10;

const ROUTINE_DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// By job class (the `job` of the profile and of the money module). `patterns` are alternatives drawn by the seed: each is a list
// of working blocks { days, from, to }. `commute` is the range of minutes one way. `register` is the dress code of the job.
const ROUTINE_JOBS = {
  office: {
    kind: "office", workplace: "the office", register: "work_office", commute: [15, 55],
    titles: ["office clerk", "accounts assistant", "administrator", "sales coordinator", "insurance adviser", "personal assistant"],
    patterns: [
      [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "17:30" }],
      [{ days: [1, 2, 3, 4, 5], from: "08:30", to: "17:00" }],
      [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "17:00" }],
      [{ days: [1, 2, 3, 4], from: "09:00", to: "17:30" }, { days: [5], from: "09:00", to: "13:00" }],
    ],
  },
  manual: {
    kind: "site", workplace: "the works", register: "work_manual", commute: [10, 50],
    titles: ["warehouse operative", "labourer", "factory hand", "van driver", "fitter", "maintenance worker"],
    patterns: [
      [{ days: [1, 2, 3, 4, 5], from: "07:00", to: "15:30" }],
      [{ days: [1, 2, 3, 4, 5], from: "06:00", to: "14:30" }],
      [{ days: [1, 2, 3, 4, 5], from: "07:30", to: "16:00" }, { days: [6], from: "07:30", to: "12:00" }],
    ],
  },
  retail: {
    kind: "shop", workplace: "the shop", register: "uniform", commute: [8, 40],
    titles: ["shop assistant", "cashier", "sales assistant", "waiter", "stock clerk", "barista"],
    patterns: [
      [{ days: [1, 2, 4], from: "08:00", to: "16:30" }, { days: [5, 6], from: "12:00", to: "20:30" }],
      [{ days: [2, 3, 4, 5], from: "09:00", to: "17:30" }, { days: [6], from: "09:00", to: "17:30" }],
      [{ days: [1, 3, 5], from: "10:00", to: "18:30" }, { days: [6, 0], from: "10:00", to: "18:00" }],
    ],
  },
  student: {
    kind: "school", workplace: "the university", register: "casual", commute: [10, 45],
    titles: ["student"],
    patterns: [
      [{ days: [1, 2, 3, 4], from: "09:00", to: "16:00" }],
      [{ days: [1, 3, 4], from: "09:00", to: "17:00" }, { days: [2], from: "13:00", to: "16:00" }],
      [{ days: [2, 3, 4, 5], from: "10:00", to: "16:30" }],
    ],
    learning: true, // the blocks are classes, not work
  },
};

// Without a job: what the days are made of instead (blocks the hero is expected at, or none). `label` is told to the player and the AI.
const ROUTINE_NO_JOB = [
  { label: "looking for work at the employment office", blocks: [{ days: [2, 4], from: "10:00", to: "11:30" }], place: "the employment office", kind: "admin" },
  { label: "odd jobs for neighbours", blocks: [{ days: [1, 3], from: "09:00", to: "13:00" }], place: "around the neighbourhood", kind: "other" },
  { label: "volunteering at a community centre", blocks: [{ days: [3, 6], from: "10:00", to: "14:00" }], place: "the community centre", kind: "other" },
  { label: "no fixed commitments", blocks: [], place: null, kind: "other" },
];

// Regular obligations outside work, drawn with a chance by the seed.
const ROUTINE_COMMITMENTS = [
  { id: "family_lunch", chance: 0.3, label: "lunch at the family's", kind: "family", days: [0], from: "12:30", to: "15:30", place: "the family home" },
  { id: "weekly_shop", chance: 0.35, label: "the weekly shopping", kind: "other", days: [6], from: "10:00", to: "11:30", place: "the supermarket" },
];

// Rhythm of sleep: the wake-up is placed before the first duty of the day, within these limits (minutes of the day), and the bed
// time is a night of this length earlier.
const ROUTINE_SLEEP = { nightMinutes: 480, earliestWake: 330, latestWake: 600, prepMinutes: 75, defaultWake: 420 };
