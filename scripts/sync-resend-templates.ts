/**
 * Render local email templates and publish them to Resend.
 *
 * Usage:
 *   npx tsx scripts/sync-resend-templates.ts
 *
 * Uses the logged-in Resend CLI profile. Unset a send-only RESEND_API_KEY first
 * if the CLI would otherwise pick that up.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  EMAIL_TEMPLATE_DEFINITIONS,
  renderTemplateHtml,
  renderTemplateText,
} from "../src/lib/email/catalog";

const outDir = path.join(process.cwd(), "emails");

function runCli(args: string[]): { ok: boolean; stdout: string; stderr: string } {
  const env = { ...process.env };
  delete env.RESEND_API_KEY;
  const result = spawnSync("npx", ["--yes", "resend-cli@latest", ...args, "-q"], {
    encoding: "utf8",
    env,
  });
  return {
    ok: result.status === 0,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function varFlags(template: (typeof EMAIL_TEMPLATE_DEFINITIONS)[number]): string[] {
  return template.variables.flatMap((variable) => {
    const value =
      variable.fallbackValue === undefined
        ? `${variable.key}:${variable.type}`
        : `${variable.key}:${variable.type}:${variable.fallbackValue}`;
    return ["--var", value];
  });
}

function main() {
  mkdirSync(outDir, { recursive: true });

  for (const template of EMAIL_TEMPLATE_DEFINITIONS) {
    const html = renderTemplateHtml(template.alias);
    const text = renderTemplateText(template.alias);
    const htmlPath = path.join(outDir, `${template.alias}.html`);
    const textPath = path.join(outDir, `${template.alias}.txt`);
    writeFileSync(htmlPath, html);
    writeFileSync(textPath, text);

    const existing = runCli(["templates", "get", template.alias]);
    const common = [
      "--name",
      template.name,
      "--subject",
      template.subject,
      "--from",
      template.from,
      "--reply-to",
      template.replyTo,
      "--html-file",
      htmlPath,
      "--text-file",
      textPath,
      ...varFlags(template),
    ];

    const write = existing.ok
      ? runCli(["templates", "update", template.alias, ...common])
      : runCli(["templates", "create", "--alias", template.alias, ...common]);

    if (!write.ok) {
      console.error(`[email] failed to write ${template.alias}`);
      console.error(write.stderr || write.stdout);
      process.exitCode = 1;
      continue;
    }

    const published = runCli(["templates", "publish", template.alias]);
    if (!published.ok) {
      console.error(`[email] failed to publish ${template.alias}`);
      console.error(published.stderr || published.stdout);
      process.exitCode = 1;
      continue;
    }

    console.info(`[email] published ${template.alias}`);
  }
}

main();
