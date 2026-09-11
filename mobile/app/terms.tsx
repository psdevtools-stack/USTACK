import { ScrollView, Text, StyleSheet } from "react-native";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "@/constants/colors";
import { APP_NAME, SUPPORT_EMAIL } from "@/constants/brand";

export default function TermsScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Colors.background }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }}
    >
      <Text style={styles.title}>Terms of Service</Text>
      <Text style={styles.meta}>Last updated 27 August 2026</Text>
      <Text style={styles.notice}>Legal entity, registration and address details must be completed before public launch. This is a draft for legal review.</Text>
      <Section title="1. What UStack is">{APP_NAME} is a custodial Bitcoin savings platform for eligible users. Depending on your location and account status, it may provide Mobile Money and Lightning deposits and withdrawals, Stack and HODL vaults, notifications and Price Protection.</Section>
      <Section title="2. Custody and risk">Bitcoin used to settle UStack balances is held in wallets operated through Blink. You do not control those private keys. Your balance is an internal ledger obligation, not a personal wallet or bank deposit. UStack is not a bank, investment product, insurer or guaranteed-return service. Bitcoin can lose substantial or all of its value.</Section>
      <Section title="3. Eligibility and security">You must generally be at least 18 and legally eligible to use the service. Keep your email, PIN, login codes and device secure. Do not impersonate anyone, share your account, bypass controls, or use UStack unlawfully.</Section>
      <Section title="4. Deposits and withdrawals">Deposits become available after provider confirmation and ledger reconciliation. Withdrawals may be delayed or refused because of provider outages, network or routing problems, liquidity, security review, inaccurate recipient details, legal duties or compliance controls. Check all payment details carefully; incorrect transactions may be irreversible. Fees, rates, limits and HODL penalties are shown where reasonably practicable before confirmation.</Section>
      <Section title="5. Verification">Transactions below the configured threshold may be available without identity verification. Transactions above either $600 or 12,000 ZMW, whichever is reached first, require verification. UStack may request age, identity, residency or source-of-funds information at any time for fraud prevention, provider rules, applicable law or risk management. Activity may be paused or frozen during review.</Section>
      <Section title="6. Vaults and Price Protection">Stack helps you save toward a goal but does not guarantee its value. HODL may lock funds until maturity and may charge the early-withdrawal penalty shown before confirmation. Price Protection is experimental rule-based treasury management, not insurance, a prediction, financial advice or a guarantee against Bitcoin losses.</Section>
      <Section title="7. Prohibited use and suspension">Do not use UStack for fraud, theft, scams, money laundering, terrorist financing, sanctions evasion, unlawful gambling, cyberattacks or other illegal activity. We may restrict, suspend or close accounts where required by law or reasonably necessary to protect users, providers or UStack.</Section>
      <Section title="8. Account closure and complaints">Request deletion in the app or by emailing {SUPPORT_EMAIL}. Accounts with balances must be resolved before deletion, and some records may be retained for legal, accounting, fraud, dispute or security reasons. Contact {SUPPORT_EMAIL} with complaints.</Section>
      <Section title="9. Availability and liability">The Platform may change, be unavailable or be discontinued. To the maximum extent permitted by Zambian law, UStack is not responsible for losses caused by Bitcoin volatility, incorrect instructions, compromised devices, network failures, provider outages, regulatory changes or events outside its reasonable control. Nothing limits liability that cannot legally be limited.</Section>
      <Section title="10. Governing law">These Terms are governed by the laws of the Republic of Zambia, subject to mandatory consumer rights. Privacy practices are described in the Privacy Policy.</Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { color: Colors.foreground, fontSize: 28, fontWeight: "800", letterSpacing: -0.8 },
  meta: { color: Colors.mutedForeground, fontSize: 13, marginTop: 8, marginBottom: 20 },
  notice: { color: Colors.accent, backgroundColor: Colors.card, borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 19, marginBottom: 8 },
  heading: { color: Colors.foreground, fontSize: 16, fontWeight: "700", marginTop: 16, marginBottom: 6 },
  body: { color: Colors.mutedForeground, fontSize: 15, lineHeight: 22, marginBottom: 16 },
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <>
    <Text style={styles.heading}>{title}</Text>
    <Text style={styles.body}>{children}</Text>
  </>;
}
