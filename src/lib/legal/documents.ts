import {
  LEGAL_ADDRESS_LINE,
  LEGAL_CONTACT_EMAIL,
  LEGAL_ENTITY_NAME,
  LEGAL_GOVERNING_LAW,
  LEGAL_KVK_NUMBER,
  LEGAL_SUPERVISOR,
  LEGAL_VENUE,
  legalIdentityLine,
} from "@/lib/legal/identity";
import {
  COOKIES_VERSION,
  DISCLAIMER_VERSION,
  PRIVACY_VERSION,
  TERMS_VERSION,
  type LegalDocumentSlug,
} from "@/lib/legal/versions";

export type LegalBlock =
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "h2"; text: string }
  | { type: "table"; headers: string[]; rows: string[][] };

export type LegalDocument = {
  slug: LegalDocumentSlug;
  title: string;
  version: string;
  updatedLabel: string;
  downloadName: string;
  blocks: LegalBlock[];
};

const identity = legalIdentityLine();

export const TERMS_DOCUMENT: LegalDocument = {
  slug: "terms",
  title: "Terms of Use",
  version: TERMS_VERSION,
  updatedLabel: `Version ${TERMS_VERSION}. Effective for beta access, accounts, and paid plans. Counsel review is recommended before paid launch.`,
  downloadName: `beyondxg-terms-${TERMS_VERSION}.html`,
  blocks: [
    {
      type: "p",
      text: `These Terms of Use govern access to ${LEGAL_ENTITY_NAME} websites, applications, and related services (the "Service"). The Service is operated by ${identity}. Contact: ${LEGAL_CONTACT_EMAIL}.`,
    },
    {
      type: "p",
      text: "You accept these Terms by ticking the unchecked agreement box on the beta form, when you finish creating an account, on first sign-in, or at checkout, and by downloading or printing a copy for your records. Browsing public pages alone does not create a paid contract. If you do not agree, do not join the beta, create an account, sign in, or pay.",
    },
    { type: "h2", text: "1. Who we are and what the Service is" },
    {
      type: "p",
      text: `${LEGAL_ENTITY_NAME} is a statistical modelling and sports analytics tool. We publish probabilities, expected-goals style estimates, fair-odds comparisons, and related research outputs. We do not accept wagers, operate a sportsbook, broker bets, hold player funds, or provide financial, investment, or betting advice. Nothing in the Service is a recommendation to stake money.`,
    },
    { type: "h2", text: "2. Eligibility and local law" },
    {
      type: "p",
      text: "You must be at least 18 years old, or the legal age of majority in your country if that age is higher, and able to enter a binding agreement. You warrant that using sports-odds analytics is lawful where you live. The Service is not directed to minors. We may refuse, suspend, or end access if these conditions are not met.",
    },
    { type: "h2", text: "3. Informational outputs, backtests, and no guarantee" },
    {
      type: "p",
      text: "Model probabilities, fair odds, value filters, walk-forward backtests, historical simulations, calibration tables, and xG projections are hypothetical research outputs. They are subject to model drift, sample limits, and changing data. Past or simulated results do not guarantee future performance, profit, or accuracy. You remain solely responsible for any decision you make, including any wager placed with a third-party sportsbook.",
    },
    { type: "h2", text: "4. Third-party data, latency, and feed errors" },
    {
      type: "p",
      text: "Live scores, lineups, injuries, weather, and odds come from third-party feeds. Those feeds can lag, break, omit events, or contain upstream errors. We do not warrant that any price, lineup, injury, or statistic is complete, current, or accurate. We are not liable for stale odds, delayed team news, or inaccurate third-party stats, except where Dutch or EU law does not allow that exclusion.",
    },
    { type: "h2", text: "5. Beta access and accounts" },
    {
      type: "ul",
      items: [
        "Access is in beta. You start on the beta form, then finish creating a username and password from the email we send. After that, beta access opens. Beta access is free.",
        "The Service is provided as-is and as-available during beta. We may modify models, reset or migrate databases, change coverage, change pricing for future periods, or end beta access at any time, without compensation, except where mandatory law requires otherwise.",
        "You must keep login credentials confidential. You may not share an account.",
        "A personal account may be used on at most 2 devices at the same time. A third sign-in ends the oldest session.",
        "There is no public API. Any machine, scripted, or bulk access requires a separate written licence.",
        "If you send bug reports, feature requests, or model suggestions, you grant us a perpetual, royalty-free, irrevocable, worldwide licence to use, adapt, and commercialise that feedback without obligation to you. You keep any rights you already hold in your own pre-existing materials.",
      ],
    },
    { type: "h2", text: "6. Subscriptions, free trial, withdrawal, and cancellation" },
    {
      type: "ul",
      items: [
        "After you finish account setup from the emailed link, a 14-day Oracle trial starts. The trial does not require a payment method and does not auto-renew into a paid plan. Accounts that already exist when paid billing starts receive a fresh 14-day trial on the first signed-in visit after launch. You can choose Pulse, Edge, or Oracle during the trial or after it ends. After the trial ends, Home stays available until you choose a plan, and other app pages stay locked.",
        "Standard prices, including VAT, are Pulse €14.99 a month or €149.90 a year, Edge €39.99 a month or €399.90 a year, and Oracle €99.99 a month or €999.90 a year. Prices, billing interval, renewal, and the cancel path are shown before checkout.",
        "Monthly plans renew each month until you cancel. Annual plans renew each year at the annual price. We email annual customers 28 days and 14 days before renewal. Cancel from the billing page. During the first annual year, cancellation takes effect at the end of that year. After the first year, you can cancel at any time and receive a refund for the unused part of the year already paid.",
        "If a renewal payment fails, the plan stays available for 72 hours. After 72 hours, access pauses until the payment succeeds. We email you when the charge fails and again before access pauses.",
        "A cancellation may include a one-time save offer: 25% off the next 3 monthly payments, or 25% off the next annual renewal. Accepting the offer keeps the subscription. Refund requests are reviewed by support. A full refund or a lost payment dispute ends access for that payment.",
        "A limited post-trial or cancel offer, if shown to you in the app or in a trial reminder, is not a public list price. An offer already used by the account, the card, or the email is not applied again.",
        "If you are an EU consumer, you normally have 14 days to withdraw from a distance contract. Because the Service is digital content supplied immediately, checkout requires an express request that access starts at once and an acknowledgement that you lose the 14-day withdrawal right once access begins. If you do not give that acknowledgement, we will not start paid access.",
        "Statutory rights that cannot be waived, including rights that survive a valid withdrawal waiver where the digital content is not as described, remain unaffected.",
      ],
    },
    { type: "h2", text: "7. Acceptable use" },
    {
      type: "p",
      text: "You may use the Service only for your own personal research. You may not:",
    },
    {
      type: "ul",
      items: [
        "Scrape, crawl, harvest, mirror, or bulk-download the Service, fair odds, value outputs, probabilities, ratings, or compiled datasets.",
        "Use bots, headless browsers, unofficial clients, or reverse-engineered endpoints to extract Service outputs.",
        "Abuse APIs, overload infrastructure, bypass rate limits, session caps, paywalls, or other technical protection measures.",
        "Reverse engineer models, coefficients, training recipes, or non-public calibration data.",
        "Pipe our outputs into automated betting bots, tipster syndication, or competing models.",
        "Share one login among a syndicate, Discord or Telegram group, agency, employer, client, or other third parties.",
        "Resell, republish, sublicense, or commercially exploit picks, fair odds, value boards, or other Service outputs without a separate written commercial licence.",
        "Use the Service for unlawful gambling operations or to target people who are not allowed to use sports-odds analytics.",
      ],
    },
    {
      type: "p",
      text: "Ordinary personal browsing and private notes are allowed. Systematic extraction is not. We may suspend or end access for suspected sharing, scraping, or other misuse, and we may refuse future access.",
    },
    { type: "h2", text: "8. Intellectual property" },
    {
      type: "p",
      text: `The Service, branding, UI, proprietary xG and rating models, Bayesian and related algorithms, documentation, and compiled datasets are owned by ${LEGAL_ENTITY_NAME} or its licensors. This includes copyright in original software, UI, and documentation, and EU and UK sui generis database rights in structured collections, including protection against systematic extraction of insubstantial parts. You receive a limited, personal, non-exclusive, non-transferable, revocable right to use the Service as these Terms allow. Third-party data remains subject to provider terms. You get no rights in those feeds. You may not copy the Service to build a competing product. Feedback does not transfer ownership of the Service to you.`,
    },
    { type: "h2", text: "9. Disclaimers" },
    {
      type: "p",
      text: "To the extent permitted by law, the Service is provided as is and as available. We do not warrant uninterrupted availability, error-free data, or that any estimate will be accurate, complete, or profitable. Mandatory consumer rights remain in place.",
    },
    { type: "h2", text: "10. Limitation of liability" },
    {
      type: "p",
      text: "Nothing in these Terms excludes or limits liability for intent or conscious recklessness (opzet of bewuste roekeloosheid), or any other liability that cannot be excluded or limited under Dutch or EU law, including mandatory consumer rights.",
    },
    {
      type: "p",
      text: "Subject to that carve-out, we are not liable for indirect or consequential loss, including betting losses, lost wagers, lost profits, lost data, or lost goodwill, arising from use of or reliance on the Service.",
    },
    {
      type: "p",
      text: "Subject to the same carve-out, our total liability for direct damages arising from the Service is limited to the fees you paid us for the Service in the 12 months before the claim, or €0 if you paid nothing.",
    },
    {
      type: "p",
      text: "If a court holds any part of this clause unenforceable, the remaining parts continue to apply, including the cap and the exclusion of betting losses, to the maximum extent permitted.",
    },
    { type: "h2", text: "11. Suspension and enforcement" },
    {
      type: "p",
      text: "If we reasonably suspect scraping, API abuse, account sharing, resale, or another breach of these Terms, we may suspend or terminate access, revoke sessions, and seek injunctive relief and recovery of losses caused by the misuse, to the extent permitted by law.",
    },
    { type: "h2", text: "12. Indemnity for business users" },
    {
      type: "p",
      text: "If you use the Service in the course of a business, you will indemnify us against claims arising from your misuse of the Service or your breach of these Terms. This indemnity does not apply to consumers except to the extent mandatory law allows.",
    },
    { type: "h2", text: "13. Changes" },
    {
      type: "p",
      text: "We may update features, coverage, pricing for future periods, and these Terms. Material Terms changes take effect after we publish a new version and, where required, after you accept that version at sign-in or checkout. Continued browsing of public pages is not acceptance of a new paid contract.",
    },
    { type: "h2", text: "14. Governing law and venue" },
    {
      type: "p",
      text: `These Terms are governed by ${LEGAL_GOVERNING_LAW}. Disputes are submitted to ${LEGAL_VENUE}. If you are an EU consumer, you keep mandatory protections of your country of residence and may also bring proceedings in your home courts under the Brussels I bis Regulation.`,
    },
    { type: "h2", text: "15. Severability and contact" },
    {
      type: "p",
      text: `If any provision is held invalid, the rest remains in force. Questions: ${LEGAL_CONTACT_EMAIL}. Also see the Privacy policy, Cookie notice, and Disclaimer.`,
    },
  ],
};

export const PRIVACY_DOCUMENT: LegalDocument = {
  slug: "privacy",
  title: "Privacy policy",
  version: PRIVACY_VERSION,
  updatedLabel: `Version ${PRIVACY_VERSION}. GDPR / Dutch AVG notice for beta, accounts, billing, and product use.`,
  downloadName: `beyondxg-privacy-${PRIVACY_VERSION}.html`,
  blocks: [
    {
      type: "p",
      text: `This Privacy policy explains how ${LEGAL_ENTITY_NAME} ("we", "us") processes personal data. The controller is ${identity}. Privacy contact: ${LEGAL_CONTACT_EMAIL}. If you are in the Netherlands or elsewhere in the EU / EEA, the GDPR and the Dutch AVG apply.`,
    },
    { type: "h2", text: "1. What we collect" },
    {
      type: "ul",
      items: [
        "Beta registration details: email, optional name or handle, country, research profile answers, 18+ confirmation, Terms acceptance, privacy acknowledgement, optional marketing preference, and a one-time completion token sent by email.",
        "Account details: username, email, password hash, name, optional phone, country, preferred plan, role, marketing preference, and legal-acceptance records.",
        "Earlier waitlist details, where those were collected: email, optional name, preferred plan, and marketing preference.",
        "Billing records if you pay: Stripe customer and subscription identifiers, plan, invoices, trial window timestamps, and abuse signals such as a normalised email.",
        "Technical and security data: IP address, user agent, session cookie, session records, device or browser details, API usage logs, hashed network signals used for abuse prevention, and acceptance timestamps.",
        "Product data you create: follows, portfolio notes, and prediction history inside your account.",
        "Support emails you send us.",
        "Public professional football statistics used to build match models. Those datasets can include player names and performance figures that are already published by clubs, competitions, and data providers.",
      ],
    },
    { type: "h2", text: "2. Purposes and lawful bases" },
    {
      type: "table",
      headers: ["Data", "Purpose", "Lawful basis"],
      rows: [
        [
          "Beta email and required confirmations",
          "Start registration, send the completion email, and create the beta account",
          "Contract and pre-contractual steps",
        ],
        [
          "Optional beta profile answers",
          "Cohort research and product planning",
          "Legitimate interest, or consent where a question is optional research",
        ],
        [
          "Account email, username, password hash",
          "Provide the Service and authenticate sign-in",
          "Contract",
        ],
        [
          "Legal-acceptance logs, IP, user agent",
          "Prove Terms acceptance and protect the Service",
          "Legal obligation and legitimate interest in contract formation and security",
        ],
        [
          "Billing and invoice records, cancellation reasons, refund requests, and card fingerprints",
          "Take payment, record cancellation and refund requests, prevent repeat use of a limited discount, and keep tax records",
          "Contract and legitimate interest",
        ],
        [
          "Marketing opt-in",
          "Send optional product updates",
          "Consent, which you can withdraw at any time",
        ],
        [
          "Session cookie, session records, and security logs",
          "Keep you signed in, enforce the device limit, detect scraping or account sharing, and secure the Service",
          "Contract and legitimate interest",
        ],
        [
          "Optional Google Analytics cookies and page-use data",
          "See which pages are used so we can improve the Service",
          "Consent, which you can refuse or withdraw on the Cookie notice",
        ],
        [
          "API usage logs and hashed network signals",
          "Rate-limit abuse, investigate extraction, and protect compiled datasets",
          "Legitimate interest in security and database-right protection",
        ],
        [
          "Public footballer performance statistics",
          "Sports analytics and research publishing",
          "Legitimate interest in statistical reporting, balanced against the public nature of professional match data",
        ],
      ],
    },
    {
      type: "p",
      text: "We do not sell personal data. We do not use account data to make decisions about your credit, employment, or similar personal legal effects. Model scores evaluate football matches, not a personal profile of you.",
    },
    { type: "h2", text: "3. Processors and other recipients" },
    {
      type: "p",
      text: "We use processors who host, store, bill, or support the Service:",
    },
    {
      type: "ul",
      items: [
        "Vercel: application hosting, edge delivery, and related operational logs.",
        "Supabase: database, storage, and related backend services.",
        "GitHub: source control and CI/CD, which can process operational metadata.",
        "Stripe: payment processing, invoices, and the customer billing portal.",
        "Resend: transactional email such as account-completion links, welcome messages, receipts, and support mail at support@beyondxg.com.",
        "Google Search Console: search-performance reporting for the public marketing site. It does not receive your account password.",
        "Google Analytics: optional website analytics after you accept analytics cookies. Google receives page, device, and approximate location data. Advertising cookies stay off.",
        "Football, odds, and weather providers listed on the Sources page. They supply match data. We do not send them your password.",
      ],
    },
    {
      type: "p",
      text: "We may disclose data if the law requires it. Marketing mail is sent only to people who opted in. If we add another email-marketing platform, we will update this policy first.",
    },
    { type: "h2", text: "4. International transfers" },
    {
      type: "p",
      text: "Some processors may store or process personal data in the United States or other countries outside the EEA. Where required, we rely on the EU-US Data Privacy Framework for certified organisations and/or Standard Contractual Clauses, plus vendor data-processing terms. Hosting and subprocessors can change; this section will be updated when they do.",
    },
    { type: "h2", text: "5. Retention" },
    {
      type: "ul",
      items: [
        "Active account data: kept while the account is active, then deleted or anonymised after closure unless a longer period is required for a legal claim or tax rule.",
        "Beta registration records that never become an account, and earlier waitlist leads: kept for the beta programme, then deleted or anonymised after 12 months of inactivity, or sooner on request where we have no overriding legal need.",
        "Legal-acceptance logs: kept for as long as needed to prove contract formation, typically the life of the account plus a limitation period.",
        "Financial and invoice records: kept for 7 years under Dutch tax law.",
        "Trial anti-abuse records: kept for up to about 3 years after the trial or account closure so the same identity cannot repeatedly claim a free trial.",
        "Discount-use records, including card fingerprints and a normalised email: kept for up to about 3 years after the discount is used, so the same card or email cannot claim a limited offer again. A card fingerprint is Stripe's identifier for the card, not the card number.",
        "Cancellation reasons, optional notes, and refund requests: kept for up to 3 years, or longer where needed for a billing dispute.",
        "Pending email-change links: kept until the link is used or expires, then deleted.",
        "Session records and security or API usage logs: kept only as long as needed for abuse prevention, device-limit enforcement, and incident handling, then deleted or anonymised.",
        "Google Analytics data, if you accept analytics cookies: kept according to the Analytics property retention setting.",
      ],
    },
    { type: "h2", text: "6. Cookies and similar storage" },
    {
      type: "p",
      text: "We use a strictly necessary httpOnly session cookie (mp_session) to keep signed-in users signed in. Theme preference is stored in localStorage on your device. Optional Google Analytics cookies are set only if you accept analytics. Advertising cookies stay off. See the Cookie notice for details.",
    },
    { type: "h2", text: "7. Automated processing and AI-assisted text" },
    {
      type: "p",
      text: "Our models estimate match probabilities. They do not make solely automated decisions that produce legal or similarly significant effects about you. Narrative league-run or post-match reports may be AI-assisted or AI-generated. Those reports are labelled as such and remain research text, not betting advice.",
    },
    { type: "h2", text: "8. Security" },
    {
      type: "p",
      text: "We use hashed passwords, access controls, and service-role database writes. No method of transmission or storage is fully secure.",
    },
    { type: "h2", text: "9. Your rights" },
    {
      type: "p",
      text: `You may request access, rectification, erasure, restriction, portability, and objection, and you may withdraw marketing consent without affecting processing that does not rely on that consent. Email ${LEGAL_CONTACT_EMAIL}. You may also lodge a complaint with the Dutch ${LEGAL_SUPERVISOR} or your local supervisory authority.`,
    },
    { type: "h2", text: "10. Children" },
    {
      type: "p",
      text: "The Service is for users 18+. We do not knowingly collect data from minors.",
    },
    { type: "h2", text: "11. Changes" },
    {
      type: "p",
      text: "We may update this policy and will publish a new version date. Where a change is material, we will ask signed-in users to review the current legal documents.",
    },
  ],
};

export const DISCLAIMER_DOCUMENT: LegalDocument = {
  slug: "disclaimer",
  title: "Disclaimer",
  version: DISCLAIMER_VERSION,
  updatedLabel: `Version ${DISCLAIMER_VERSION}. Research estimates only. 18+.`,
  downloadName: `beyondxg-disclaimer-${DISCLAIMER_VERSION}.html`,
  blocks: [
    {
      type: "p",
      text: `Please read this Disclaimer together with the Terms of Use and Privacy policy. ${LEGAL_ENTITY_NAME} is operated by ${identity}.`,
    },
    { type: "h2", text: "1. Research software, not a bookmaker" },
    {
      type: "p",
      text: "All probabilities, expected-goals style estimates, market lines, fair odds, value indicators, triage labels, insights, and any AI-assisted reports are statistical or informational estimates. They are not guarantees, not betting advice, not financial advice, and not a call to stake money.",
    },
    { type: "h2", text: "2. Hypothetical performance figures" },
    {
      type: "p",
      text: "Hit rates, calibration statistics, walk-forward backtests, and value-filter simulations are locked research samples. They are hypothetical, can drift as models and data change, and are not typical subscriber results or a promise of future profit.",
    },
    { type: "h2", text: "3. Data latency and third-party errors" },
    {
      type: "p",
      text: "Live scores, lineups, injuries, weather, and odds can lag or contain upstream errors. Do not treat any displayed price or team-news item as a live trading instruction.",
    },
    { type: "h2", text: "4. Your responsibility" },
    {
      type: "p",
      text: "Any decision you make on a third-party sportsbook is solely at your own risk. Betting involves a substantial risk of loss. Do not use money you cannot afford to lose. If gambling is a problem, stop and seek local help.",
    },
    { type: "h2", text: "5. No bookmaker referral" },
    {
      type: "p",
      text: "We display market odds only for statistical comparison. We do not operate affiliate banners, unlicensed bookmaker links, or bet-now buttons.",
    },
    { type: "h2", text: "6. Beta software" },
    {
      type: "p",
      text: "During beta, features may change, break, or be withdrawn. Approval of an account does not guarantee ongoing access.",
    },
    { type: "h2", text: "7. Age restriction" },
    {
      type: "p",
      text: `You must be 18 or older to use ${LEGAL_ENTITY_NAME}. Contact: ${LEGAL_CONTACT_EMAIL}.`,
    },
  ],
};

export const COOKIES_DOCUMENT: LegalDocument = {
  slug: "cookies",
  title: "Cookie notice",
  version: COOKIES_VERSION,
  updatedLabel: `Version ${COOKIES_VERSION}. Necessary storage, plus optional analytics after consent.`,
  downloadName: `beyondxg-cookies-${COOKIES_VERSION}.html`,
  blocks: [
    {
      type: "p",
      text: `${LEGAL_ENTITY_NAME} (${identity}) uses storage that is needed to provide the Service you ask for, plus optional Google Analytics cookies if you accept them. We do not use advertising pixels. A cookie banner asks for analytics consent on first visit.`,
    },
    { type: "h2", text: "1. Strictly necessary session cookie" },
    {
      type: "ul",
      items: [
        "Name: mp_session",
        "Purpose: keep a signed-in user signed in after login, and enforce the 2-device session limit",
        "Type: httpOnly, first-party, SameSite=Lax",
        "Duration: 7 days, until logout, or until the session is revoked",
        "Legal basis: necessary to provide the requested signed-in Service",
      ],
    },
    { type: "h2", text: "2. Theme and cookie-choice storage" },
    {
      type: "p",
      text: "The site stores your light or dark theme choice in localStorage on your device (beyondxg-theme and legacy keys). Your analytics choice is stored as beyondxg-analytics-consent. These stay on your device and are not used for advertising.",
    },
    { type: "h2", text: "3. Optional Google Analytics cookies" },
    {
      type: "ul",
      items: [
        "The Google tag loads on every page. Analytics cookies are set only after you choose Accept analytics",
        "Typical cookies: _ga and _ga_ followed by the Analytics measurement ID",
        "Purpose: measure page use on BeyondxG",
        "Google tag ID: GTM-5WZZ6VCN",
        "Advertising cookies stay denied",
        "Legal basis: consent",
        "Change your choice with Change cookie settings on this page",
      ],
    },
    { type: "h2", text: "4. What we do not use" },
    {
      type: "ul",
      items: [
        "No Vercel Analytics script on the live site",
        "No advertising or social pixels",
        "No third-party marketing cookies",
      ],
    },
    { type: "h2", text: "5. Payment pages" },
    {
      type: "p",
      text: "If you start checkout, Stripe may set cookies on Stripe-hosted pages under Stripe's own terms. Those pages are not part of our marketing site.",
    },
    { type: "h2", text: "6. Contact" },
    {
      type: "p",
      text: `Questions: ${LEGAL_CONTACT_EMAIL}. See also the Privacy policy.`,
    },
  ],
};

export const LEGAL_DOCUMENTS: Record<LegalDocumentSlug, LegalDocument> = {
  terms: TERMS_DOCUMENT,
  privacy: PRIVACY_DOCUMENT,
  disclaimer: DISCLAIMER_DOCUMENT,
  cookies: COOKIES_DOCUMENT,
};

export function getLegalDocument(slug: string): LegalDocument | null {
  if (slug === "terms" || slug === "privacy" || slug === "disclaimer" || slug === "cookies") {
    return LEGAL_DOCUMENTS[slug];
  }
  return null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderLegalDocumentHtml(doc: LegalDocument): string {
  const body = doc.blocks
    .map((block) => {
      if (block.type === "h2") return `<h2>${escapeHtml(block.text)}</h2>`;
      if (block.type === "p") return `<p>${escapeHtml(block.text)}</p>`;
      if (block.type === "ul") {
        return `<ul>${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
      }
      const head = `<tr>${block.headers.map((cell) => `<th>${escapeHtml(cell)}</th>`).join("")}</tr>`;
      const rows = block.rows
        .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
        .join("");
      return `<table>${head}${rows}</table>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title)} | ${escapeHtml(LEGAL_ENTITY_NAME)}</title>
  <style>
    body { font-family: Georgia, serif; max-width: 46rem; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; color: #0c1222; }
    h1, h2 { font-family: system-ui, sans-serif; }
    table { border-collapse: collapse; width: 100%; font-size: 0.95rem; }
    th, td { border: 1px solid #cbd5e1; padding: 0.4rem 0.5rem; vertical-align: top; text-align: left; }
    .meta { color: #52607a; font-size: 0.9rem; }
  </style>
</head>
<body>
  <p class="meta">${escapeHtml(LEGAL_ENTITY_NAME)} · KvK ${escapeHtml(LEGAL_KVK_NUMBER)} · ${escapeHtml(LEGAL_ADDRESS_LINE)}</p>
  <h1>${escapeHtml(doc.title)}</h1>
  <p class="meta">${escapeHtml(doc.updatedLabel)}</p>
  ${body}
  <p class="meta">Contact: ${escapeHtml(LEGAL_CONTACT_EMAIL)}</p>
</body>
</html>
`;
}
