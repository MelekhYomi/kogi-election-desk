/** Name part of a default password: letters only, first letter capital, e.g. "abayomi" -> "Abayomi". */
const part = (s: string) => {
  const clean = s.normalize("NFKD").replace(/[^A-Za-z]/g, "");
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
};

/**
 * The first password the admin gives a new user: @FirstName!Surname, e.g. @Abayomi!Dele.
 * Anyone who knows a user's name can guess it, so the user must change it at first sign-in.
 */
export const defaultPassword = (first: string, surname: string) => `@${part(first)}!${part(surname)}`;

/** Rules for a password the user chooses. Returns a problem, or "" if it is fine. */
export function passwordProblem(next: string, first: string, surname: string): string {
  if (next.length < 10) return "Use at least 10 characters.";
  if (next.length > 72) return "Use at most 72 characters.";
  if (next === defaultPassword(first, surname)) return "Choose a password different from the one the admin gave you.";
  const lower = next.toLowerCase();
  if ([first, surname].some((n) => n.length > 2 && lower.includes(n.toLowerCase()))) return "Do not use your own name in your password.";
  return "";
}

/** Nigerian or international phone number, kept as digits with an optional leading +. */
export const cleanPhone = (v: unknown) => String(v ?? "").replace(/[\s()-]/g, "");
export const phoneOk = (v: string) => /^\+?[0-9]{7,15}$/.test(v);
