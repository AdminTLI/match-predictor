#!/usr/bin/env node
/**
 * Export the Value board weekly review HTML to A4 PDF.
 *
 *   node scripts/export-value-board-weekly-review-pdf.mjs
 */
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const HTML_PATH = path.join(
  ROOT,
  "export",
  "value-board-weekly-review-2026-12-13.html"
);
const OUTPUT_PATH = path.join(
  ROOT,
  "data",
  "reports",
  "value-board-weekly-review-2026-12-13.pdf"
);
const OUTPUT_COPY = path.join(
  ROOT,
  "export",
  "value-board-weekly-review-2026-12-13.pdf"
);

const CHROME_PATHS = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

function resolveChrome() {
  for (const p of CHROME_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function loadPackage(name, installSpec) {
  const require = createRequire(import.meta.url);
  try {
    return require(name);
  } catch {
    execSync(`npm install --no-save ${installSpec}`, {
      cwd: ROOT,
      stdio: "inherit",
    });
    return require(name);
  }
}

async function main() {
  if (!fs.existsSync(HTML_PATH)) {
    console.error(`Missing HTML source: ${HTML_PATH}`);
    process.exit(1);
  }

  const chromePath = resolveChrome();
  if (!chromePath) {
    console.error(
      "Chrome/Chromium not found. Install Google Chrome or set CHROME_PATH."
    );
    process.exit(1);
  }

  const puppeteer = loadPackage("puppeteer-core", "puppeteer-core@23");
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || chromePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();
    await page.goto(`file://${HTML_PATH}`, {
      waitUntil: "load",
      timeout: 60_000,
    });
    await new Promise((r) => setTimeout(r, 400));

    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    const pdfOpts = {
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      margin: {
        top: "18mm",
        right: "16mm",
        bottom: "22mm",
        left: "16mm",
      },
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `
        <div style="width:100%;font-size:8pt;color:#666;font-family:Helvetica,Arial,sans-serif;
          padding:0 16mm;display:flex;justify-content:space-between;">
          <span>Value board weekly review · 13 Dec 2026</span>
          <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
        </div>`,
    };
    await page.pdf({ path: OUTPUT_PATH, ...pdfOpts });
    fs.copyFileSync(OUTPUT_PATH, OUTPUT_COPY);
    const stat = fs.statSync(OUTPUT_PATH);
    console.log(`Wrote ${OUTPUT_PATH} (${Math.round(stat.size / 1024)} KB)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
