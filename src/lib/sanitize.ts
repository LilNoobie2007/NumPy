/**
 * Client-side hygiene for free text (names, notes). This is for tidy data and
 * UX only. The security boundary is Postgres: constraints in 0001_schema.sql
 * and Row Level Security in 0002_rls.sql. React already escapes output; never
 * use dangerouslySetInnerHTML with user text.
 */
export function cleanText(input: string, maxLength: number): string {
  return input
    .normalize('NFC')
    // strip control characters and zero-width/bidi tricks
    .replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}
