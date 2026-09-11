import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalDocument } from "@/components/ustack/LegalDocument";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/brand";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: `Privacy Policy - ${APP_NAME}` },
      { name: "description", content: `How ${APP_NAME} collects, uses, and protects personal information.` },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalDocument title="Privacy Policy" updated="27 August 2026">
      <p>
        This Privacy Policy explains how {APP_NAME} collects, uses, shares, stores and protects
        personal information when you use our website, mobile application or services. It should be
        read with our <Link to="/terms">Terms of Service</Link>.
      </p>

      <p className="border border-amber-500/30 bg-amber-500/10 p-4">
        <strong>Before publication:</strong> replace the bracketed legal-entity, address and privacy
        contact fields with verified details. This is a product and legal draft, not a substitute
        for review by a Zambian privacy lawyer.
      </p>

      <h2>1. Who is responsible</h2>
      <p>
        The data controller is <strong>[FULL LEGAL COMPANY NAME]</strong>, trading as {APP_NAME},
        at <strong>[REGISTERED ADDRESS]</strong>, Zambia. Privacy requests: {SUPPORT_EMAIL}.
      </p>

      <h2>2. Information we collect</h2>
      <p>Depending on how you use the Platform, we may collect:</p>
      <ul>
        <li>Account information such as email address, username and profile details.</li>
        <li>Balances, vaults, goals, transaction history, fees and account activity.</li>
        <li>Mobile Money phone numbers, provider details and payment references.</li>
        <li>Lightning invoices, payment hashes, destinations and settlement status.</li>
        <li>A hashed transaction PIN and security events, but not your PIN in plain text.</li>
        <li>Device, browser, IP, application version, session and diagnostic information.</li>
        <li>Optional push-notification tokens and support communications.</li>
        <li>Identity, age, residency or source-of-funds information if verification is required.</li>
      </ul>

      <h2>3. Blockchain and payment information</h2>
      <p>
        Bitcoin and Lightning transactions can create public or provider-held records that UStack
        cannot fully erase or change. The Platform currently uses custodial wallets operated through
        Blink. We maintain an internal ledger and may process provider transaction IDs, amounts,
        timestamps, destinations and status information to reconcile your account.
      </p>

      <h2>4. Why we use information</h2>
      <p>We process information to:</p>
      <ul>
        <li>Create and secure accounts and send OTP login codes.</li>
        <li>Process deposits, withdrawals, vault activity and payment reconciliation.</li>
        <li>Maintain accurate balances, records, notifications and customer support.</li>
        <li>Prevent fraud, account takeover, abuse, money laundering and security attacks.</li>
        <li>Apply transaction limits, verification checks and account-protection measures.</li>
        <li>Operate Price Protection and other requested Platform features.</li>
        <li>Comply with applicable law, provider requirements and lawful authority requests.</li>
        <li>Diagnose, measure and improve the Platform using aggregated information where practical.</li>
      </ul>

      <h2>5. Legal grounds</h2>
      <p>
        Depending on the circumstances, processing may be based on providing a service you request,
        your consent, a legal obligation, fraud and security prevention, our legitimate interests,
        or another lawful basis under applicable law, including Zambia's data-protection framework.
      </p>

      <h2>6. Who we share information with</h2>
      <p>
        We do not sell personal information. We may share the minimum information reasonably needed
        with service providers including Resend for email, Blink for Bitcoin infrastructure, Lipila
        for Mobile Money, hosting and database providers, market-data providers, security services,
        professional advisers, identity-verification providers and competent authorities where
        required by law or valid legal process. Providers may have their own privacy notices.
      </p>

      <h2>7. International processing</h2>
      <p>
        Some providers may process information outside Zambia. Where this occurs, we will seek to
        use appropriate safeguards required by applicable data-protection law.
      </p>

      <h2>8. Security</h2>
      <p>
        We use reasonable technical and organisational safeguards, including access controls,
        signed sessions, hashed PINs, webhook signatures, logging, backups and encryption in transit
        where supported. No internet-connected system is completely secure. Never send us an OTP,
        PIN, private key or seed phrase. {APP_NAME} will not ask for a Bitcoin seed phrase through
        ordinary support.
      </p>

      <h2>9. Retention and deletion</h2>
      <p>
        We retain information only as long as reasonably necessary for the purpose collected, unless
        a longer period is required for legal, accounting, fraud, dispute, security or compliance
        reasons. You may request account deletion through the app or by contacting {SUPPORT_EMAIL}.
        An account with a balance must be resolved before deletion. Deletion cannot remove records
        held on a public blockchain or information we must lawfully retain.
      </p>

      <h2>10. Your rights</h2>
      <p>
        Subject to applicable law, you may have rights to access, correct, erase, object to or
        restrict processing of your information, request portability, withdraw consent, and ask for
        information about automated decisions. Contact {SUPPORT_EMAIL}; we may verify your identity
        before responding to protect your account.
      </p>

      <h2>11. Automated decisions and cookies</h2>
      <p>
        We may use automated rules for fraud detection, transaction limits, account security and
        Price Protection. These rules are not personalised financial advice. The web Platform may
        use cookies or similar technologies for authentication, security, preferences, performance
        and analytics. Non-essential cookies will be handled according to applicable consent rules.
      </p>

      <h2>12. Marketing and children</h2>
      <p>
        We send service messages needed to operate your account. Non-essential marketing will be
        handled according to applicable law and available preferences. The Platform is intended for
        eligible users aged 18 or older unless a service expressly provides otherwise lawfully. We
        do not knowingly register ineligible children for ordinary accounts.
      </p>

      <h2>13. Breaches and policy changes</h2>
      <p>
        If we become aware of a personal-data incident, we will investigate, contain and notify
        people or authorities where legally required. We may update this policy as the Platform
        changes and will update the date and provide notice where required.
      </p>

      <h2>14. Contact</h2>
      <p>
        Privacy requests and questions: {SUPPORT_EMAIL}. Operating entity: <strong>[FULL LEGAL
        COMPANY NAME]</strong>. Address: <strong>[REGISTERED ADDRESS]</strong>, Zambia.
      </p>
    </LegalDocument>
  );
}
