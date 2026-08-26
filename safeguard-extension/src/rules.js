(function registerSafeguardRules(globalScope) {
  const SEVERITY_WEIGHT = {
    critical: 22,
    high: 16,
    medium: 10,
    low: 5,
    info: 0,
  };

  const normalizeHeaders = (headers = []) => {
    const normalized = new Map();

    for (const header of headers) {
      const name = String(header.name || "").toLowerCase();
      const value = String(header.value || "");

      if (!name) {
        continue;
      }

      const existing = normalized.get(name);
      normalized.set(name, existing ? `${existing}; ${value}` : value);
    }

    return normalized;
  };

  const hasDirective = (headerValue, directive) =>
    String(headerValue || "")
      .toLowerCase()
      .split(";")
      .some((part) => part.trim().startsWith(directive));

  const uniqueHosts = (urls = []) => {
    const hosts = new Set();

    for (const url of urls) {
      try {
        hosts.add(new URL(url).host);
      } catch {
        continue;
      }
    }

    return Array.from(hosts);
  };

  const createFinding = ({
    id,
    category,
    severity,
    title,
    evidence,
    recommendation,
  }) => ({
    id,
    category,
    severity,
    title,
    evidence,
    recommendation,
    weight: SEVERITY_WEIGHT[severity] ?? SEVERITY_WEIGHT.low,
  });

  const evaluate = ({ headers: rawHeaders = [], dom = {}, url = "" }) => {
    const headers = normalizeHeaders(rawHeaders);
    const targetUrl = url || dom.url || "";
    const findings = [];
    const getHeader = (name) => headers.get(name.toLowerCase()) || "";
    const csp = getHeader("content-security-policy") || (dom.hasMetaCsp ? "meta-csp-present" : "");
    const hsts = getHeader("strict-transport-security");
    const xFrameOptions = getHeader("x-frame-options");
    const referrerPolicy = getHeader("referrer-policy");
    const permissionsPolicy = getHeader("permissions-policy");
    const setCookie = getHeader("set-cookie");
    const server = getHeader("server");
    const poweredBy = getHeader("x-powered-by");

    if (targetUrl.startsWith("http://")) {
      findings.push(
        createFinding({
          id: "transport-http",
          category: "Transport",
          severity: "critical",
          title: "Page is loaded over plain HTTP",
          evidence: targetUrl,
          recommendation: "Serve the page over HTTPS and redirect HTTP traffic permanently.",
        })
      );
    }

    if (targetUrl.startsWith("https://") && !hsts) {
      findings.push(
        createFinding({
          id: "missing-hsts",
          category: "Transport",
          severity: "high",
          title: "Missing Strict-Transport-Security",
          evidence: "No Strict-Transport-Security response header was captured.",
          recommendation: "Add HSTS with a long max-age after verifying HTTPS works across subdomains.",
        })
      );
    }

    if (!csp) {
      findings.push(
        createFinding({
          id: "missing-csp",
          category: "Content Security Policy",
          severity: "high",
          title: "Missing Content-Security-Policy",
          evidence: "No CSP response header or CSP meta tag was found.",
          recommendation: "Start with a report-only policy, then enforce script-src, object-src, base-uri, and frame-ancestors.",
        })
      );
    } else {
      const lowerCsp = csp.toLowerCase();

      if (lowerCsp.includes("'unsafe-inline'") || lowerCsp.includes("unsafe-eval")) {
        findings.push(
          createFinding({
            id: "weak-csp-script-policy",
            category: "Content Security Policy",
            severity: "medium",
            title: "CSP allows unsafe script execution",
            evidence: csp,
            recommendation: "Prefer nonces or hashes for inline scripts and remove unsafe-eval unless a dependency requires it.",
          })
        );
      }

      if (!hasDirective(csp, "frame-ancestors")) {
        findings.push(
          createFinding({
            id: "missing-frame-ancestors",
            category: "Clickjacking",
            severity: "medium",
            title: "CSP does not define frame-ancestors",
            evidence: csp,
            recommendation: "Use frame-ancestors to control which origins can embed this page.",
          })
        );
      }
    }

    if (!xFrameOptions && !hasDirective(csp, "frame-ancestors")) {
      findings.push(
        createFinding({
          id: "missing-frame-protection",
          category: "Clickjacking",
          severity: "medium",
          title: "No legacy frame protection was captured",
          evidence: "Neither X-Frame-Options nor CSP frame-ancestors is present.",
          recommendation: "Use CSP frame-ancestors. Add X-Frame-Options for older browser coverage when compatible.",
        })
      );
    }

    if (!referrerPolicy) {
      findings.push(
        createFinding({
          id: "missing-referrer-policy",
          category: "Privacy",
          severity: "low",
          title: "Missing Referrer-Policy",
          evidence: "No Referrer-Policy response header was captured.",
          recommendation: "Use strict-origin-when-cross-origin or a stricter policy for sensitive pages.",
        })
      );
    }

    if (!permissionsPolicy) {
      findings.push(
        createFinding({
          id: "missing-permissions-policy",
          category: "Browser Capabilities",
          severity: "low",
          title: "Missing Permissions-Policy",
          evidence: "No Permissions-Policy response header was captured.",
          recommendation: "Deny unused browser capabilities such as camera, microphone, geolocation, and payment.",
        })
      );
    }

    if (setCookie) {
      const lowerCookie = setCookie.toLowerCase();

      if (!lowerCookie.includes("secure") || !lowerCookie.includes("httponly") || !lowerCookie.includes("samesite")) {
        findings.push(
          createFinding({
            id: "weak-cookie-attributes",
            category: "Cookies",
            severity: "medium",
            title: "Cookie security attributes look incomplete",
            evidence: "At least one Set-Cookie header is missing Secure, HttpOnly, or SameSite.",
            recommendation: "Set Secure, HttpOnly, and SameSite explicitly for session and identity cookies.",
          })
        );
      }
    }

    if (server || poweredBy) {
      findings.push(
        createFinding({
          id: "technology-disclosure",
          category: "Information Disclosure",
          severity: "low",
          title: "Server technology is disclosed",
          evidence: [server && `Server: ${server}`, poweredBy && `X-Powered-By: ${poweredBy}`].filter(Boolean).join(" | "),
          recommendation: "Remove or minimize technology banners unless your observability or infrastructure requires them.",
        })
      );
    }

    if ((dom.mixedContent || []).length > 0) {
      findings.push(
        createFinding({
          id: "mixed-content",
          category: "Transport",
          severity: "high",
          title: "HTTPS page references HTTP resources",
          evidence: dom.mixedContent.slice(0, 3).join(", "),
          recommendation: "Serve all subresources over HTTPS and enable CSP upgrade-insecure-requests when safe.",
        })
      );
    }

    if (dom.inlineScriptCount > 0 || dom.inlineEventHandlerCount > 0) {
      findings.push(
        createFinding({
          id: "inline-script-surface",
          category: "XSS Surface",
          severity: "medium",
          title: "Inline script execution surface was detected",
          evidence: `${dom.inlineScriptCount || 0} inline scripts, ${dom.inlineEventHandlerCount || 0} inline event handlers.`,
          recommendation: "Move handlers to bundled code and use CSP nonces or hashes for any unavoidable inline script.",
        })
      );
    }

    if (dom.javascriptUrlCount > 0) {
      findings.push(
        createFinding({
          id: "javascript-url",
          category: "XSS Surface",
          severity: "medium",
          title: "javascript: URLs were detected",
          evidence: `${dom.javascriptUrlCount} javascript: URL references.`,
          recommendation: "Replace javascript: URLs with real buttons or links wired through event listeners.",
        })
      );
    }

    if (dom.dangerousSinkSignals > 0) {
      findings.push(
        createFinding({
          id: "dangerous-dom-sinks",
          category: "XSS Surface",
          severity: "high",
          title: "Potentially dangerous DOM sinks appear in inline scripts",
          evidence: `${dom.dangerousSinkSignals} inline script blocks reference risky DOM write APIs.`,
          recommendation: "Audit these sinks, sanitize untrusted input, and prefer safe DOM APIs such as textContent.",
        })
      );
    }

    if (dom.iframeWithoutSandboxCount > 0) {
      findings.push(
        createFinding({
          id: "iframe-sandbox",
          category: "Embedding",
          severity: "medium",
          title: "Iframes without sandbox were found",
          evidence: `${dom.iframeWithoutSandboxCount} of ${dom.iframeCount || 0} iframes do not use sandbox.`,
          recommendation: "Add sandbox attributes to third-party iframes and grant only required capabilities.",
        })
      );
    }

    if ((dom.insecureFormActions || []).length > 0) {
      findings.push(
        createFinding({
          id: "insecure-form-action",
          category: "Forms",
          severity: "high",
          title: "Forms submit to HTTP endpoints",
          evidence: dom.insecureFormActions.slice(0, 3).join(", "),
          recommendation: "Submit forms to HTTPS endpoints only.",
        })
      );
    }

    if (dom.passwordAutocompleteGaps > 0) {
      findings.push(
        createFinding({
          id: "password-autocomplete",
          category: "Forms",
          severity: "low",
          title: "Password inputs do not declare autocomplete",
          evidence: `${dom.passwordAutocompleteGaps} password fields are missing autocomplete hints.`,
          recommendation: "Use current-password or new-password to improve password manager behavior.",
        })
      );
    }

    if (dom.sourceMapSignals > 0) {
      findings.push(
        createFinding({
          id: "source-map-exposure",
          category: "Source Exposure",
          severity: "medium",
          title: "Source map exposure signals were found",
          evidence: `${dom.sourceMapSignals} script references or inline comments mention source maps.`,
          recommendation: "Avoid publishing production source maps publicly unless they are intentionally accessible.",
        })
      );
    }

    const thirdPartyHosts = uniqueHosts(dom.externalScripts);

    if (thirdPartyHosts.length >= 5) {
      findings.push(
        createFinding({
          id: "third-party-script-load",
          category: "Supply Chain",
          severity: "medium",
          title: "High third-party script surface",
          evidence: thirdPartyHosts.slice(0, 8).join(", "),
          recommendation: "Review third-party scripts, pin trusted origins in CSP, and remove unused tags.",
        })
      );
    }

    const penalty = findings.reduce((total, finding) => total + finding.weight, 0);
    const score = Math.max(0, Math.min(100, 100 - penalty));

    return {
      score,
      grade: score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F",
      findings: findings.sort((a, b) => b.weight - a.weight),
      stats: {
        responseHeaderCount: rawHeaders.length,
        externalScriptCount: dom.externalScriptCount || 0,
        inlineScriptCount: dom.inlineScriptCount || 0,
        iframeCount: dom.iframeCount || 0,
        mixedContentCount: (dom.mixedContent || []).length,
      },
    };
  };

  globalScope.SafeguardRules = {
    evaluate,
    normalizeHeaders,
  };
})(globalThis);
