// Pieces of the subject layer shared by server and client code.

import { TRACKS } from "../tracks";

// The current subject lives in this cookie once a tab has been clicked. Same
// pattern as the sync_key cookie: plain, not httpOnly, since it carries no
// secret — just which subfolder of content/recall and content/tests to read.
export const SUBJECT_COOKIE = "subject_key";
export const SUBJECT_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

// Fallback when no cookie is set yet (first-ever visit, or a stale cookie
// pointing at a subject folder that no longer exists). Taxation is the
// original single subject, so existing users land exactly where they always
// did.
export const DEFAULT_SUBJECT = "taxation";

export function isValidSubjectSlug(slug: string | null | undefined): slug is string {
  return typeof slug === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug);
}

// Display name from a folder slug. A handful of subjects need an override
// (an acronym, or a name that isn't just its slug title-cased); everything
// else is plain title-casing of the hyphen-separated words. Deliberately not
// smarter than this — new subjects can add themselves here if the default
// title-casing looks wrong.
// Exam-track subjects (gmat-quant, gre-quant, ...) take their labels from
// the track config, and every track prefix reads as an acronym.
const LABEL_OVERRIDES: Record<string, string> = {
  taxation: "Taxation Law",
  ...Object.fromEntries(Object.values(TRACKS).flatMap((t) => t.sections.map((s) => [s.slug, s.label]))),
  "cfa-quant": "CFA L1 · Quant",
  "cfa-econ": "CFA L1 · Economics",
  "cfa-corp": "CFA L1 · Corporate Issuers",
  "cfa-fsa": "CFA L1 · FSA",
  "cfa-equity": "CFA L1 · Equity",
  "cfa-fi": "CFA L1 · Fixed Income",
  "cfa-deriv": "CFA L1 · Derivatives",
  "cfa-alts": "CFA L1 · Alternatives",
  "cfa-pm": "CFA L1 · Portfolio Management",
  "cfa-ethics": "CFA L1 · Ethics",
};
const ACRONYM_WORDS = new Set([
  "sapm",
  "sfm",
  "moc",
  "crm",
  ...Object.values(TRACKS).flatMap((t) => (t.prefix ? [t.prefix.replace(/-$/, "")] : [])),
]);

export function subjectLabel(slug: string): string {
  const override = LABEL_OVERRIDES[slug];
  if (override) return override;
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => (ACRONYM_WORDS.has(word) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
    .join(" ");
}

// Semester grouping for the subject tabs. Groups are listed in display order.
// A subject not mapped here falls back to "other"; the tabs only show the
// grouped view when at least one subject is explicitly mapped, so GMAT
// subjects (none mapped) render as a flat list.
export const SUBJECT_GROUPS = [
  { key: "sem6", label: "Sem 6" },
  { key: "sem5", label: "Sem 5" },
  { key: "other", label: "Other" },
  { key: "cfa", label: "CFA L1" },
] as const;
export type SubjectGroupKey = (typeof SUBJECT_GROUPS)[number]["key"];

const SUBJECT_GROUP_MAP: Record<string, SubjectGroupKey> = {
  "corporate-valuation": "sem6",
  derivatives: "sem6",
  "management-accounting": "sem6",
  "global-business-finance": "sem6",
  taxation: "sem5",
  sfm: "sem5",
  "sustainable-finance": "sem5",
  "bond-market": "sem5",
  sapm: "sem5",
  crm: "sem5",
  "international-marketing": "sem5",
  "retail-management": "sem5",
  psychology: "other",
  "cfa-quant": "cfa",
  "cfa-econ": "cfa",
  "cfa-corp": "cfa",
  "cfa-fsa": "cfa",
  "cfa-equity": "cfa",
  "cfa-fi": "cfa",
  "cfa-deriv": "cfa",
  "cfa-alts": "cfa",
  "cfa-pm": "cfa",
  "cfa-ethics": "cfa",
};

export function hasSubjectGroup(slug: string): boolean {
  return slug in SUBJECT_GROUP_MAP;
}

export function subjectGroup(slug: string): SubjectGroupKey {
  return SUBJECT_GROUP_MAP[slug] ?? "other";
}

export interface SubjectInfo {
  slug: string;
  label: string;
}
