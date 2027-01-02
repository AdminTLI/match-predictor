# Register of Processing Activities (internal)

Controller: BeyondxG, KvK 97573337, Breda, The Netherlands.
Privacy contact: support@beyondxg.com

This register is an internal working document. It is not a public page.

## 1. Beta registration and waitlist leads

- Data: email, optional profile answers, 18+ confirmation, Terms/privacy acknowledgements, optional marketing opt-in, hashed completion token, IP and user agent in the acceptance log.
- Purpose: start beta registration, email a completion link, retain unfinished registrations, and honour deletion requests.
- Basis: pre-contractual steps; legitimate interest; consent for marketing.
- Retention: 12 months of inactivity, then delete or anonymise.
- Recipients: Supabase, Resend.

## 2. Beta accounts

- Data: username, email, password hash, name, optional phone, country, preferred plan, role, marketing preference, legal-acceptance records.
- Purpose: create the account, provide the Service, send welcome mail, and prove Terms acceptance.
- Basis: contract; legal obligation / legitimate interest for acceptance logs.
- Retention: while the account is active, then delete or anonymise unless a claim or tax rule requires longer.
- Recipients: Supabase, Vercel, Resend.

## 3. Billing

- Data: Stripe customer/subscription IDs, plan, invoices, intro-abuse fingerprint and normalised email, card fingerprints used to limit repeat discount use, cancellation reasons and notes, refund requests, pending email-change tokens.
- Purpose: take payment, record cancellation and refund requests, prevent repeat use of a limited discount, confirm a new email address, keep tax records.
- Basis: contract; legitimate interest; legal obligation.
- Retention: invoices 7 years; intro-abuse and discount-use records up to about 3 years; cancellation and refund records up to about 3 years; pending email-change links until used or expired.
- Recipients: Stripe, Supabase, Resend.

## 4. Product use

- Data: follows, portfolio notes, prediction history, session cookie.
- Purpose: provide requested product features and keep the user signed in.
- Basis: contract.
- Retention: while the account is active.
- Recipients: Supabase, Vercel.

## 5. Security logs

- Data: IP address, user agent, rate-limit keys.
- Purpose: prevent abuse and investigate incidents.
- Basis: legitimate interest.
- Retention: only as long as needed for security.
- Recipients: Vercel, application logs.

## 6. Public footballer statistics

- Data: professional player names and performance statistics from public match sources.
- Purpose: sports analytics and research publishing.
- Basis: legitimate interest (Art. 6(1)(f) GDPR) in statistical reporting. The data is already public in a professional sports context.
- Retention: kept as part of historical match datasets while the Service needs them for modelling.
- Recipients: internal modelling stack; not sold.

## 7. AI-assisted reports

- Data: match statistics and model outputs used to draft narrative reports.
- Purpose: research write-ups.
- Basis: legitimate interest.
- Note: published reports must disclose AI assistance. Reports are not betting advice.

## 8. SEO measurement

- Data: aggregated search performance in Google Search Console.
- Purpose: operate the public marketing site.
- Basis: legitimate interest.
- Recipients: Google.

## 9. Website analytics

- Data: pages viewed, device and browser details, approximate location, and Google Analytics cookies, only after the visitor accepts analytics cookies.
- Purpose: understand which public and product pages are used.
- Basis: consent. Visitors can refuse or later change the choice on the Cookie notice.
- Retention: Google Analytics property retention setting.
- Recipients: Google.

## Transfers

Vercel, GitHub, Stripe, Resend, Google, and possibly Supabase may process data outside the EEA. Use the EU-US Data Privacy Framework where the vendor is certified, otherwise Standard Contractual Clauses, plus a signed DPA.
