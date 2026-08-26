# Safeguard

Safeguard is a Chrome/Chromium extension for frontend security review. It audits the active tab from inside the browser instead of asking users to paste URLs into a website.

## Why this is an extension

A website cannot reliably inspect another site's response headers, cookies, DOM, iframes, mixed content, or runtime script surface because of browser security boundaries. A browser extension can work with the active tab and capture main-document response headers through Manifest V3 APIs, so the feedback is closer to how frontend engineers actually debug a page.

## Current MVP

- Captures main-document response headers with `chrome.webRequest`.
- Reviews the active tab DOM with a content script.
- Checks HTTPS, HSTS, CSP, frame protection, Referrer-Policy, Permissions-Policy, cookie attribute signals, mixed content, third-party scripts, inline script surface, `javascript:` URLs, iframe sandbox gaps, insecure form actions, and source map exposure signals.
- Scores the page locally and shows evidence plus remediation guidance in the popup.
- Does not upload page content or browsing data.

## Load locally

1. Open Chrome or Edge.
2. Go to `chrome://extensions`.
3. Enable Developer mode.
4. Click **Load unpacked**.
5. Select this `safeguard-extension` folder.
6. Open any HTTP or HTTPS site and click the Safeguard extension icon.

## Limits

This is not a penetration-testing tool. It is a frontend security review assistant for first-pass checks. Some signals depend on browser extension API visibility and page timing. Findings should be confirmed manually before being treated as production security issues.
