import { ScrollView, Text, StyleSheet } from "react-native";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "@/constants/colors";
import { APP_NAME, SUPPORT_EMAIL } from "@/constants/brand";

export default function PrivacyScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Colors.background }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }}
    >
      <Text style={styles.title}>Privacy Policy</Text>
      <Text style={styles.meta}>Last updated 27 August 2026</Text>
      <Text style={styles.notice}>Legal entity, registered address and privacy contact details must be completed before public launch. This is a draft for legal review.</Text>
      <Section title="1. Who is responsible">{APP_NAME} is operated by [FULL LEGAL COMPANY NAME], trading as UStack, at [REGISTERED ADDRESS], Zambia. Privacy requests: {SUPPORT_EMAIL}.</Section>
      <Section title="2. Information we collect">We may collect your email, username, profile details, balances, vaults, goals, transaction history, Mobile Money phone number and provider references, Lightning invoices and hashes, hashed PIN, push token, device and session details, diagnostics, support messages, and identity or source-of-funds information when verification is required.</Section>
      <Section title="3. How we use it">We use information to create and secure accounts, send OTP codes, process and reconcile payments, maintain the ledger, operate vaults and Price Protection, provide support, prevent fraud and account takeover, apply limits and verification, and comply with applicable law.</Section>
      <Section title="4. Providers">We may share necessary information with Resend for email, Blink for Bitcoin infrastructure, Lipila for Mobile Money, hosting and database providers, price-data and security services, professional advisers, verification providers, and competent authorities where legally required. We do not sell personal information.</Section>
      <Section title="5. Blockchain and custody">Bitcoin and Lightning transactions may create records held by public networks or providers that UStack cannot erase. UStack currently uses custodial wallets operated through Blink and maintains an internal account ledger.</Section>
      <Section title="6. Security">We use reasonable safeguards such as access controls, signed sessions, hashed PINs, webhook verification, logging, backups and encryption in transit where supported. No online system is completely secure. Never send UStack your OTP, PIN, private key or seed phrase.</Section>
      <Section title="7. Retention and deletion">We retain information only as long as reasonably necessary, unless legal, accounting, fraud, dispute, security or compliance requirements require longer. You may request deletion in the app or by emailing {SUPPORT_EMAIL}. Balances must be resolved first, and public blockchain records cannot be deleted by UStack.</Section>
      <Section title="8. Your rights">Subject to applicable law, you may request access, correction, erasure, restriction, objection, portability or withdrawal of consent. Email {SUPPORT_EMAIL}; we may verify your identity before responding.</Section>
      <Section title="9. Automated rules">We may use automated rules for fraud detection, transaction limits, account security and Price Protection. These are not personalised financial advice.</Section>
      <Section title="10. Changes and contact">We may update this policy as the Platform changes and will update the date when required. Privacy questions: {SUPPORT_EMAIL}. Operating entity: [FULL LEGAL COMPANY NAME].</Section>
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
