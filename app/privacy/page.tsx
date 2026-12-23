import Link from "next/link";

export const metadata = { title: "Privacy notice · Kogi Election Desk" };

/** Public privacy notice, written for the Nigeria Data Protection Act 2023. */
export default function Privacy() {
  return (
    <main className="home prose">
      <header className="home-top"><Link href="/"><b>Kogi Election Desk</b></Link><Link className="btn" href="/login">Sign in</Link></header>
      <h1>Privacy notice</h1>
      <p className="lede">How this desk handles personal data, under the Nigeria Data Protection Act 2023 (NDPA).</p>

      <h2>Who is responsible</h2>
      <p>The organisation that runs this desk is the data controller. Its admin creates every account; nobody can sign up alone.
        Questions or requests about your data go to the admin who gave you your account.</p>

      <h2>What we collect, and why</h2>
      <table>
        <thead><tr><th scope="col">Data</th><th scope="col">Why</th><th scope="col">Basis</th></tr></thead>
        <tbody>
          <tr><td>Your name, phone number and email</td><td>To give you an account and reach you about your work on the desk</td><td>Contract or engagement with the organisation</td></tr>
          <tr><td>Result figures you enter or approve, and when</td><td>To count results and keep a record of who did what</td><td>Legitimate interest</td></tr>
          <tr><td>Photos of result sheets, and messages from field agents</td><td>To check figures against the sheet</td><td>Legitimate interest</td></tr>
          <tr><td>A field agent&apos;s location when sending a result (if the admin turns it on)</td><td>To confirm the result was sent from the polling unit</td><td>Consent: your phone asks first, and you can refuse</td></tr>
        </tbody>
      </table>
      <p>We do not collect voters&apos; personal data. Result sheets carry polling unit totals, not voters&apos; names.</p>

      <h2>Who can see it</h2>
      <p>Access depends on your role. Field and server room agents see their own entries. Supervisors and admins see entries
        they check. Clients see approved results only, never photos, locations or messages. The public home page shows no results.</p>

      <h2>Where it is kept and who processes it</h2>
      <p>Data is stored with Supabase (database and file storage) and the site runs on Vercel. Both encrypt data in transit.
        If the admin turns on AI reading, the photo or message being read is sent to the chosen AI provider (Google Gemini or
        Anthropic Claude) to read the figures. Some of these providers process data outside Nigeria; the organisation is
        responsible for the safeguards the NDPA requires for such transfers.</p>

      <h2>How long it is kept</h2>
      <p>After the elections the admin deletes result-sheet photos and field agents&apos; locations, keeping only the figures and
        the record of decisions. Each clean-up is logged. Accounts are disabled when no longer needed.</p>

      <h2>Your rights</h2>
      <p>Under the NDPA you may ask to see the data held about you, to correct it, to have it deleted or restricted, to object
        to its use, and to withdraw consent (for example, by refusing location on your phone). Ask the admin. If you are not
        satisfied, you may complain to the Nigeria Data Protection Commission (NDPC).</p>

      <h2>Security</h2>
      <p>Every account is created by the admin and must set its own password. Each role sees only what it needs, enforced in the
        database. The site sends strict security headers. If a breach puts your data at risk, the organisation will tell the
        NDPC within 72 hours and tell you without delay, as the NDPA requires.</p>

      <p className="mut">Unofficial results desk. Only INEC declares results. This notice should be reviewed by the organisation&apos;s
        Data Protection Officer before the election.</p>
    </main>
  );
}
