import {
  renderEmailHtml,
  renderEmailText,
  resendVar,
  type EmailLayoutInput,
} from "@/lib/email/layout";
import { productionEmailUrl } from "@/lib/email/origin";

export type EmailTemplateVariable = {
  key: string;
  type: "string" | "number";
  fallbackValue?: string | number;
};

export type EmailTemplateDefinition = {
  alias: string;
  name: string;
  subject: string;
  from: string;
  replyTo: string;
  variables: EmailTemplateVariable[];
  content: EmailLayoutInput;
};

const FROM_INFO = "BeyondxG <info@beyondxg.com>";
const REPLY_SUPPORT = "BeyondxG Support <support@beyondxg.com>";

const USER_NAME = resendVar("USER_NAME");
const COMPLETE_URL = resendVar("COMPLETE_URL");
const RESET_URL = resendVar("RESET_URL");
const PLAN_NAME = resendVar("PLAN_NAME");
const AMOUNT = resendVar("AMOUNT");
const RECEIPT_ID = resendVar("RECEIPT_ID");
const PREFERENCES_URL = resendVar("PREFERENCES_URL");

export const EMAIL_TEMPLATE_DEFINITIONS: EmailTemplateDefinition[] = [
  {
    alias: "complete-registration",
    name: "Complete registration",
    subject: "Finish creating your BeyondxG account",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [
      { key: "USER_NAME", type: "string", fallbackValue: "there" },
      { key: "COMPLETE_URL", type: "string" },
    ],
    content: {
      preview: "Choose a username and password. This setup link expires in 7 days.",
      eyebrow: "Account setup",
      title: "Finish creating your account",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        "Your BeyondxG beta request is in. The last step is choosing a username and password. After that you can open the research tools.",
        "This link is personal to you. It expires in 7 days.",
      ],
      primaryCta: { href: COMPLETE_URL, label: "Complete account setup" },
      secondaryCta: { href: productionEmailUrl("/methodology"), label: "Read the methodology" },
      details: [
        { label: "Link expires", value: "7 days" },
        { label: "If this was not you", value: "You can ignore this email" },
      ],
      steps: [
        {
          title: "Open the setup link",
          body: "Use the button above to confirm this email address.",
        },
        {
          title: "Choose your sign-in details",
          body: "Pick a username and a password of at least 8 characters.",
        },
        {
          title: "Open the research hub",
          body: "Sign in to view league fixtures, model probabilities, and fair-odds comparisons.",
        },
      ],
      fallbackUrl: COMPLETE_URL,
      note: "No account is created until setup is finished. BeyondxG publishes research estimates, not betting advice.",
    },
  },
  {
    alias: "welcome",
    name: "Welcome",
    subject: "Your BeyondxG account is ready",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [{ key: "USER_NAME", type: "string", fallbackValue: "there" }],
    content: {
      preview: "Your account is active. Sign in to open the research tools.",
      eyebrow: "Account ready",
      title: "Welcome to BeyondxG",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        "Your account is active. Sign in to open league hubs, model probabilities, expected goals context, and fair-odds comparisons.",
        "BeyondxG is built for adults who research football markets carefully. The numbers are estimates for research and entertainment, not tips or stake advice.",
      ],
      primaryCta: {
        href: productionEmailUrl("/login?next=/home"),
        label: "Sign in to BeyondxG",
      },
      secondaryCta: { href: productionEmailUrl("/guides"), label: "Browse the guides" },
      steps: [
        {
          title: "Open the app home",
          body: "Start with upcoming fixtures and the leagues you follow.",
        },
        {
          title: "Read one match card",
          body: "Check the score story, 1X2, BTTS, and over/under lines together.",
        },
        {
          title: "Compare with your own prices",
          body: "Use fair odds as a research reference, not as an instruction to bet.",
        },
      ],
      note: "Keep your password private. If you did not create this account, contact support straight away.",
    },
  },
  {
    alias: "waitlist-confirmation",
    name: "Waitlist confirmation",
    subject: "You are on the BeyondxG waitlist",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [
      { key: "USER_NAME", type: "string", fallbackValue: "there" },
      { key: "PLAN_NAME", type: "string", fallbackValue: "Edge" },
      { key: "PREFERENCES_URL", type: "string", fallbackValue: productionEmailUrl("/beta") },
    ],
    content: {
      preview: "We saved your interest. Beta access starts with a short account setup.",
      eyebrow: "Waitlist",
      title: "You are on the waitlist",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        `Thanks for registering interest in BeyondxG, including the ${PLAN_NAME} plan. We will use this email for access updates.`,
        "If you want to start sooner, join the beta. We will email a setup link so you can create your account.",
      ],
      primaryCta: { href: productionEmailUrl("/beta"), label: "Join the beta" },
      secondaryCta: { href: productionEmailUrl("/pricing"), label: "View pricing" },
      unsubscribeUrl: PREFERENCES_URL,
      note: "You can unsubscribe from marketing emails at any time. Transactional account emails will still be sent when needed.",
    },
  },
  {
    alias: "beta-confirmation",
    name: "Beta request confirmation",
    subject: "We received your BeyondxG beta request",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [{ key: "USER_NAME", type: "string", fallbackValue: "there" }],
    content: {
      preview: "Check your inbox for a separate email with your account setup link.",
      eyebrow: "Beta request",
      title: "We received your beta request",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        "Thanks for applying. A separate email contains the link to finish creating your username and password.",
        "If that setup email is not in your inbox, check spam, then submit the beta form again.",
      ],
      primaryCta: { href: productionEmailUrl("/beta"), label: "Return to Join Beta" },
      secondaryCta: { href: productionEmailUrl("/faq"), label: "Read the FAQ" },
    },
  },
  {
    alias: "account-exists",
    name: "Account already exists",
    subject: "You already have a BeyondxG account",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [{ key: "USER_NAME", type: "string", fallbackValue: "there" }],
    content: {
      preview: "Sign in with your existing username or email to open the research tools.",
      eyebrow: "Account",
      title: "You already have an account",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        "Someone used this email address on the BeyondxG beta form. An account already exists, so there is nothing new to set up.",
        "Sign in with your username or email. If you have forgotten your password, you can reset it from the sign-in page.",
      ],
      primaryCta: { href: productionEmailUrl("/login?next=/home"), label: "Sign in" },
      secondaryCta: {
        href: productionEmailUrl("/forgot-password"),
        label: "Reset password",
      },
      note: "If you did not try to join the beta, you can ignore this email. Your account stays unchanged.",
    },
  },
  {
    alias: "password-reset",
    name: "Password reset",
    subject: "Reset your BeyondxG password",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [
      { key: "USER_NAME", type: "string", fallbackValue: "there" },
      { key: "RESET_URL", type: "string" },
    ],
    content: {
      preview: "This reset link expires in 1 hour. Ignore this email if you did not request it.",
      eyebrow: "Security",
      title: "Reset your password",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        "We received a request to reset the password for your BeyondxG account. Use the button below to choose a new password.",
        "This link expires in 1 hour and can be used once.",
      ],
      primaryCta: { href: RESET_URL, label: "Reset password" },
      details: [
        { label: "Link expires", value: "1 hour" },
        { label: "If this was not you", value: "Ignore this email" },
      ],
      fallbackUrl: RESET_URL,
      note: "If you did not request a reset, your password stays the same. Contact support if you are concerned about account access.",
    },
  },
  {
    alias: "password-changed",
    name: "Password changed",
    subject: "Your BeyondxG password was changed",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [{ key: "USER_NAME", type: "string", fallbackValue: "there" }],
    content: {
      preview: "If you did not change your password, reset it and contact support.",
      eyebrow: "Security",
      title: "Your password was changed",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        "The password for your BeyondxG account was changed. For security, other signed-in sessions were closed.",
        "If you made this change, no further action is needed.",
      ],
      primaryCta: { href: productionEmailUrl("/login?next=/home"), label: "Sign in" },
      secondaryCta: {
        href: productionEmailUrl("/forgot-password"),
        label: "Reset password",
      },
      note: "If you did not change your password, reset it immediately and contact support@beyondxg.com.",
    },
  },
  {
    alias: "payment-receipt",
    name: "Payment receipt",
    subject: "Your BeyondxG payment receipt",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [
      { key: "USER_NAME", type: "string", fallbackValue: "there" },
      { key: "PLAN_NAME", type: "string" },
      { key: "AMOUNT", type: "string" },
      { key: "RECEIPT_ID", type: "string" },
    ],
    content: {
      preview: "We received your payment. Keep this receipt for your records.",
      eyebrow: "Billing",
      title: "Payment received",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        `We received your payment of ${AMOUNT} for ${PLAN_NAME}. This email is your receipt.`,
      ],
      primaryCta: { href: productionEmailUrl("/billing"), label: "View billing" },
      secondaryCta: { href: productionEmailUrl("/home"), label: "Open the app" },
      details: [
        { label: "Plan", value: PLAN_NAME },
        { label: "Amount", value: AMOUNT },
        { label: "Receipt ID", value: RECEIPT_ID },
      ],
      note: "Billing questions can go to support@beyondxg.com. Keep this email for your records.",
    },
  },
  {
    alias: "payment-failed",
    name: "Payment failed",
    subject: "Your BeyondxG payment did not go through",
    from: FROM_INFO,
    replyTo: REPLY_SUPPORT,
    variables: [
      { key: "USER_NAME", type: "string", fallbackValue: "there" },
      { key: "PLAN_NAME", type: "string", fallbackValue: "BeyondxG subscription" },
      { key: "AMOUNT", type: "string", fallbackValue: "the outstanding amount" },
    ],
    content: {
      preview: "Update your payment method to keep billing in good standing.",
      eyebrow: "Billing",
      title: "Payment did not go through",
      greeting: `Hi ${USER_NAME},`,
      paragraphs: [
        `We could not collect ${AMOUNT} for ${PLAN_NAME}. This can happen if a card expired or the bank declined the charge.`,
        "Update your payment method from the billing page. If the payment already succeeded, you can ignore this email.",
      ],
      primaryCta: { href: productionEmailUrl("/billing"), label: "Update payment method" },
      details: [
        { label: "Plan", value: PLAN_NAME },
        { label: "Amount", value: AMOUNT },
      ],
      note: "If you need help, reply to this email or write to support@beyondxg.com.",
    },
  },
];

export function getEmailTemplateDefinition(alias: string): EmailTemplateDefinition {
  const found = EMAIL_TEMPLATE_DEFINITIONS.find((item) => item.alias === alias);
  if (!found) {
    throw new Error(`Unknown email template: ${alias}`);
  }
  return found;
}

export function renderTemplateHtml(alias: string): string {
  return renderEmailHtml(getEmailTemplateDefinition(alias).content);
}

export function renderTemplateText(alias: string): string {
  return renderEmailText(getEmailTemplateDefinition(alias).content);
}
