import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalDocument } from "@/components/ustack/LegalDocument";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/brand";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: `Terms of Service - ${APP_NAME}` },
      { name: "description", content: `Terms for using ${APP_NAME} Bitcoin savings.` },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalDocument title="Terms of Service" updated="27 August 2026">
      <p>
        These Terms govern your use of the {APP_NAME} website, mobile application, account and
        related services. By creating an account or using the Platform, you agree to these Terms.
      </p>
      <p className="border border-amber-500/30 bg-amber-500/10 p-4">
        <strong>Before public launch:</strong> replace the legal-entity and address placeholders and
        have a Zambian lawyer review this draft against the final product and licensing position.
      </p>
      <h2>1. What {APP_NAME} is</h2>
      <p>
        {APP_NAME} is a custodial Bitcoin savings platform, designed primarily for students and other
        eligible users. It may provide Mobile Money and Lightning deposits and withdrawals, Stack and
        HODL vaults, notifications and Price Protection, subject to availability.
      </p>
      <h2>2. Custody and balances</h2>
      <p>
        Bitcoin used to settle the Platform is held in wallets operated through Blink. You do not
        control those private keys. Your balance is an internal ledger record, not a personal wallet,
        bank deposit, insurance policy or guarantee. We may correct duplicate credits, failed
        settlements and ledger errors, subject to applicable law.
      </p>
      <h2>3. Risk and eligibility</h2>
      <p>
        {APP_NAME} is not a bank, investment fund, exchange, insurer or guaranteed-return product.
        Bitcoin can lose substantial or all of its value. You must generally be at least 18 and
        legally eligible to use the relevant service. Keep your email, PIN, login codes and device
        secure; do not impersonate anyone, bypass controls or use the Platform unlawfully.
      </p>
      <h2>4. Deposits and withdrawals</h2>
      <p>
        Deposits become available after provider confirmation and reconciliation. Withdrawals may be
        delayed or refused because of provider outages, network or routing problems, liquidity,
        security review, inaccurate recipient details, legal duties or compliance controls. Incorrect
        Lightning, Bitcoin or Mobile Money transactions may be irreversible. Fees, rates, limits,
        processing times and vault penalties are shown where reasonably practicable before confirmation.
      </p>
      <h2>5. Verification and monitoring</h2>
      <p>
        Transactions above either $600 or 12,000 ZMW, whichever threshold is reached first, require
        account verification. Lower transactions may be available without verification. We may request
        age, identity, residency or source-of-funds information for fraud prevention, provider rules,
        applicable law or risk management, and may pause or freeze activity during review.
      </p>
      <h2>6. Vaults and Price Protection</h2>
      <p>
        Stack helps you save toward a goal but does not guarantee its value. HODL may lock funds until
        maturity and may apply the early-withdrawal penalty shown before confirmation. Price Protection
        is an experimental, treasury-level rule. It is not insurance, financial advice or a guarantee
        against Bitcoin losses, and it may fail because of price movement, slippage, fees, liquidity,
        provider failure or technical issues.
      </p>
      <h2>7. Prohibited use and suspension</h2>
      <p>
        Do not use {APP_NAME} for fraud, theft, scams, money laundering, terrorist financing,
        sanctions evasion, unlawful gambling, cyberattacks or other illegal activity. We may restrict,
        suspend or close accounts where required by law or reasonably necessary to protect users,
        providers or the Platform.
      </p>
      <h2>8. Account closure and complaints</h2>
      <p>
        Request account deletion in the app or by contacting {SUPPORT_EMAIL}. Accounts with balances
        must be resolved before deletion. Some transaction, accounting, security and compliance
        records may be retained. Send complaints to {SUPPORT_EMAIL}.
      </p>
      <h2>9. Availability, liability and law</h2>
      <p>
        The Platform may change, be unavailable or be discontinued. To the maximum extent permitted
        by Zambian law, we are not responsible for losses caused by volatility, incorrect instructions,
        compromised devices, network or provider failures, regulatory changes or events outside our
        reasonable control. Nothing limits liability that cannot legally be limited. These Terms are
        governed by the laws of the Republic of Zambia, subject to mandatory consumer rights.
      </p>
      <p>
        Privacy practices are described in the <Link to="/privacy">Privacy Policy</Link>.
      </p>
    </LegalDocument>
  );
}
