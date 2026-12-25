import { EMAIL_INSTAGRAM_URL, EMAIL_SITE_ORIGIN, productionEmailUrl } from "@/lib/email/origin";

export function resendVar(name: string): string {
  return `{{{${name}}}}`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type Button = {
  href: string;
  label: string;
};

type Detail = {
  label: string;
  value: string;
};

type Step = {
  title: string;
  body: string;
};

export type EmailLayoutInput = {
  preview: string;
  eyebrow: string;
  title: string;
  greeting?: string;
  paragraphs: string[];
  primaryCta?: Button;
  secondaryCta?: Button;
  details?: Detail[];
  steps?: Step[];
  fallbackUrl?: string;
  note?: string;
  unsubscribeUrl?: string;
};

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function buttonHtml(button: Button, variant: "primary" | "secondary"): string {
  const primary = variant === "primary";
  const bg = primary ? "#f8fafc" : "#111827";
  const color = primary ? "#0b0d12" : "#e2e8f0";
  const border = primary ? "#f8fafc" : "#334155";
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0;">
    <tr>
      <td style="border-radius:999px;background:${bg};border:1px solid ${border};">
        <a href="${button.href}" style="display:inline-block;padding:13px 22px;font-family:${FONT};font-size:14px;font-weight:700;line-height:1.2;color:${color};text-decoration:none;">
          ${escapeHtml(button.label)}
        </a>
      </td>
    </tr>
  </table>`;
}

function detailsHtml(details: Detail[]): string {
  const cells = details
    .map((detail, index) => {
      const border = index === 0 ? "" : "border-left:1px solid #1f2937;padding-left:16px;";
      return `<td width="${Math.floor(100 / details.length)}%" valign="top" style="padding:0 12px 0 0;${border}">
        <div style="font-family:${FONT};font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#94a3b8;">${escapeHtml(detail.label)}</div>
        <div style="margin-top:6px;font-family:${FONT};font-size:15px;font-weight:700;line-height:1.4;color:#f8fafc;">${detail.value}</div>
      </td>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#0f141c;border:1px solid #1f2937;border-radius:14px;">
    <tr>
      <td style="padding:18px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tr>${cells}</tr>
        </table>
      </td>
    </tr>
  </table>`;
}

function stepsHtml(steps: Step[]): string {
  const rows = steps
    .map((step, index) => {
      const n = String(index + 1).padStart(2, "0");
      return `<tr>
        <td valign="top" width="44" style="padding:0 12px 16px 0;">
          <div style="width:32px;height:32px;border-radius:999px;background:#10202a;border:1px solid #155e75;font-family:${FONT};font-size:11px;font-weight:700;line-height:32px;text-align:center;color:#67e8f9;">${n}</div>
        </td>
        <td valign="top" style="padding:0 0 16px 0;">
          <div style="font-family:${FONT};font-size:14px;font-weight:700;color:#f8fafc;">${escapeHtml(step.title)}</div>
          <div style="margin-top:4px;font-family:${FONT};font-size:13px;line-height:1.55;color:#94a3b8;">${escapeHtml(step.body)}</div>
        </td>
      </tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows}</table>`;
}

export function renderEmailHtml(input: EmailLayoutInput): string {
  const paragraphs = input.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:15px;line-height:1.65;color:#cbd5e1;">${paragraph}</p>`
    )
    .join("");

  const ctas =
    input.primaryCta || input.secondaryCta
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 0 0;">
          <tr>
            ${input.primaryCta ? `<td style="padding:0 10px 0 0;">${buttonHtml(input.primaryCta, "primary")}</td>` : ""}
            ${input.secondaryCta ? `<td>${buttonHtml(input.secondaryCta, "secondary")}</td>` : ""}
          </tr>
        </table>`
      : "";

  const fallback = input.fallbackUrl
    ? `<p style="margin:22px 0 8px 0;font-family:${FONT};font-size:12px;letter-spacing:0.04em;text-transform:uppercase;color:#94a3b8;">If the button does not open, paste this link</p>
       <p style="margin:0;padding:12px 14px;background:#0f141c;border:1px solid #1f2937;border-radius:10px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;line-height:1.5;color:#67e8f9;word-break:break-all;">${input.fallbackUrl}</p>`
    : "";

  const unsubscribe = input.unsubscribeUrl
    ? `<p style="margin:12px 0 0 0;font-family:${FONT};font-size:12px;line-height:1.55;color:#64748b;">
        You asked to hear from BeyondxG.
        <a href="${input.unsubscribeUrl}" style="color:#94a3b8;text-decoration:underline;">Unsubscribe from marketing emails</a>
      </p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>${escapeHtml(input.title)}</title>
</head>
<body lang="en" dir="ltr" style="margin:0;padding:0;background:#0b0d12;color:#e2e8f0;-webkit-text-size-adjust:100%;">
  <div lang="en" dir="ltr" style="display:none;max-height:0;overflow:hidden;opacity:0;">
    ${escapeHtml(input.preview)}
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#0b0d12;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#12151c;border:1px solid #1f2937;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="height:3px;background:#22d3ee;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:24px 32px;border-bottom:1px solid #1f2937;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td valign="middle" width="40">
                    <a href="${EMAIL_SITE_ORIGIN}" style="text-decoration:none;">
                      <img src="${EMAIL_SITE_ORIGIN}/brand/logo-white.png" width="32" height="32" alt="BeyondxG home" style="display:block;border:0;outline:none;" />
                    </a>
                  </td>
                  <td valign="middle" style="padding-left:10px;font-family:${FONT};font-size:18px;font-weight:800;letter-spacing:-0.04em;color:#f8fafc;">
                    Beyond<span style="color:#22d3ee;">xG</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 32px 8px 32px;">
              <p style="margin:0 0 10px 0;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#22d3ee;">${escapeHtml(input.eyebrow)}</p>
              <h1 style="margin:0 0 16px 0;font-family:${FONT};font-size:28px;line-height:1.2;font-weight:700;letter-spacing:-0.03em;color:#ffffff;">${escapeHtml(input.title)}</h1>
              ${input.greeting ? `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:15px;line-height:1.65;color:#cbd5e1;">${input.greeting}</p>` : ""}
              ${paragraphs}
              ${ctas}
            </td>
          </tr>
          ${
            input.details?.length
              ? `<tr><td style="padding:20px 32px 0 32px;">${detailsHtml(input.details)}</td></tr>`
              : ""
          }
          ${
            input.steps?.length
              ? `<tr><td style="padding:24px 32px 0 32px;"><h2 style="margin:0 0 14px 0;font-family:${FONT};font-size:16px;color:#f8fafc;">What happens next</h2>${stepsHtml(input.steps)}</td></tr>`
              : ""
          }
          ${fallback ? `<tr><td style="padding:8px 32px 0 32px;">${fallback}</td></tr>` : ""}
          ${
            input.note
              ? `<tr><td style="padding:20px 32px 0 32px;"><p style="margin:0;font-family:${FONT};font-size:13px;line-height:1.6;color:#94a3b8;">${input.note}</p></td></tr>`
              : ""
          }
          <tr>
            <td style="padding:28px 32px 32px 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #1f2937;">
                <tr>
                  <td style="padding-top:20px;">
                    <p style="margin:0 0 10px 0;font-family:${FONT};font-size:13px;line-height:1.55;color:#94a3b8;">
                      Questions? Reply to this email or write to
                      <a href="mailto:support@beyondxg.com" style="color:#67e8f9;text-decoration:none;">support@beyondxg.com</a>.
                    </p>
                    <p style="margin:0 0 10px 0;font-family:${FONT};font-size:13px;line-height:1.55;color:#94a3b8;">
                      <a href="${EMAIL_INSTAGRAM_URL}" style="color:#67e8f9;text-decoration:none;">Instagram</a>
                      &nbsp;&nbsp;
                      <a href="${productionEmailUrl("/privacy")}" style="color:#94a3b8;text-decoration:underline;">Privacy</a>
                      &nbsp;&nbsp;
                      <a href="${productionEmailUrl("/terms")}" style="color:#94a3b8;text-decoration:underline;">Terms</a>
                      &nbsp;&nbsp;
                      <a href="${productionEmailUrl("/faq")}" style="color:#94a3b8;text-decoration:underline;">Help</a>
                    </p>
                    ${unsubscribe}
                    <p style="margin:12px 0 0 0;font-family:${FONT};font-size:11px;line-height:1.55;color:#64748b;">
                      BeyondxG, KvK 97573337, Breda, The Netherlands.<br />
                      Statistical estimates for research and entertainment only. Not betting or financial advice. 18+.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderEmailText(input: EmailLayoutInput): string {
  const lines = [
    input.title,
    "",
    input.greeting ?? "",
    ...input.paragraphs.map((paragraph) => paragraph.replace(/<[^>]+>/g, "")),
    "",
  ];
  if (input.primaryCta) {
    lines.push(`${input.primaryCta.label}: ${input.primaryCta.href}`);
  }
  if (input.secondaryCta) {
    lines.push(`${input.secondaryCta.label}: ${input.secondaryCta.href}`);
  }
  if (input.details?.length) {
    lines.push("");
    for (const detail of input.details) {
      lines.push(`${detail.label}: ${detail.value.replace(/<[^>]+>/g, "")}`);
    }
  }
  if (input.steps?.length) {
    lines.push("", "What happens next");
    input.steps.forEach((step, index) => {
      lines.push(`${index + 1}. ${step.title}: ${step.body}`);
    });
  }
  if (input.fallbackUrl) {
    lines.push("", `If the button does not open, paste this link: ${input.fallbackUrl}`);
  }
  if (input.note) {
    lines.push("", input.note.replace(/<[^>]+>/g, ""));
  }
  lines.push(
    "",
    "Questions? Reply to this email or write to support@beyondxg.com.",
    `Instagram: ${EMAIL_INSTAGRAM_URL}`,
    `Privacy: ${productionEmailUrl("/privacy")}`,
    `Terms: ${productionEmailUrl("/terms")}`
  );
  if (input.unsubscribeUrl) {
    lines.push(`Unsubscribe from marketing emails: ${input.unsubscribeUrl}`);
  }
  lines.push(
    "",
    "BeyondxG, KvK 97573337, Breda, The Netherlands.",
    "Statistical estimates for research and entertainment only. Not betting or financial advice. 18+."
  );
  return lines.filter((line, index, arr) => !(line === "" && arr[index - 1] === "")).join("\n");
}
