import type { Metadata } from "next";
import Link from "next/link";
import styles from "./safeguard.module.css";

export const metadata: Metadata = {
  title: "Safeguard | Browser Security Extension",
  description:
    "Safeguard is a Chrome extension for active-tab frontend security review, covering response headers, CSP, third-party scripts, mixed content, cookies, and DOM security risks.",
  alternates: {
    canonical: "/safeguard",
  },
};

export default function SafeguardPage() {
  return (
    <main className={styles.shell}>
      <section className={styles.hero}>
        <Link className={styles.backLink} href="/">
          ← Back to portfolio
        </Link>
        <p className={styles.eyebrow}>Browser Extension Project</p>
        <h1>Safeguard</h1>
        <p className={styles.lede}>
          Safeguard is a Chrome/Chromium extension for frontend security review. It inspects the active tab from inside the browser, combines DOM signals with captured response headers, and produces an actionable report without sending page data to a remote service.
        </p>
        <div className={styles.actions}>
          <a href="https://github.com/kertin9912/kertin9912.github.io/tree/main/safeguard-extension" target="_blank" rel="noopener noreferrer">
            Source Code
          </a>
          <a href="#load-extension">Load locally</a>
        </div>
      </section>

      <section className={styles.grid} aria-label="Safeguard extension capabilities">
        <article>
          <span>01</span>
          <h2>Header Capture</h2>
          <p>Uses Manifest V3 webRequest APIs to inspect main-document response headers such as CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy, Server, and X-Powered-By.</p>
        </article>
        <article>
          <span>02</span>
          <h2>DOM Review</h2>
          <p>Runs in the active tab to detect inline event handlers, javascript: URLs, unsafe forms, iframe sandbox gaps, third-party scripts, mixed content, and source map exposure signals.</p>
        </article>
        <article>
          <span>03</span>
          <h2>Local Report</h2>
          <p>Scores the active page and shows evidence, severity, and remediation guidance directly in the popup. The extension does not upload page content.</p>
        </article>
      </section>

      <section id="load-extension" className={styles.installPanel}>
        <div>
          <p className={styles.eyebrow}>Local MVP</p>
          <h2>How to run it</h2>
          <ol>
            <li>Open Chrome or Edge and go to <code>chrome://extensions</code>.</li>
            <li>Turn on Developer mode.</li>
            <li>Click Load unpacked.</li>
            <li>Select the repository folder <code>safeguard-extension</code>.</li>
            <li>Open any website and click the Safeguard extension icon.</li>
          </ol>
        </div>
        <div className={styles.scopeCard}>
          <h3>MVP scope</h3>
          <ul>
            <li>No backend service</li>
            <li>No data upload</li>
            <li>Active tab inspection</li>
            <li>Header and DOM rule engine</li>
            <li>Actionable remediation text</li>
          </ul>
        </div>
      </section>
    </main>
  );
}
