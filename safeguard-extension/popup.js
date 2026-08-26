const statusElement = document.getElementById("status");
const scoreElement = document.getElementById("score");
const metricsElement = document.getElementById("metrics");
const findingsElement = document.getElementById("findings");

const sendMessage = (tabId, message) =>
  new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      const error = chrome.runtime.lastError;

      if (error) {
        reject(error);
        return;
      }

      resolve(response);
    });
  });

const runtimeMessage = (message) =>
  new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => {
      resolve(response);
    });
  });

const getActiveTab = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
};

const collectDom = async (tabId) => {
  try {
    return await sendMessage(tabId, { type: "SAFEGUARD_COLLECT_DOM" });
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["src/content-script.js"],
    });

    return sendMessage(tabId, { type: "SAFEGUARD_COLLECT_DOM" });
  }
};

const renderMetrics = (stats) => {
  const metrics = [
    ["Headers", stats.responseHeaderCount],
    ["3P Scripts", stats.externalScriptCount],
    ["Inline JS", stats.inlineScriptCount],
    ["Iframes", stats.iframeCount],
  ];

  metricsElement.innerHTML = metrics
    .map(
      ([label, value]) => `
        <div class="metric">
          <strong>${value}</strong>
          <span>${label}</span>
        </div>
      `
    )
    .join("");
};

const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const renderFindings = (findings) => {
  if (findings.length === 0) {
    findingsElement.innerHTML = `
      <div class="empty">
        No material issues found by the current rule set. This is not a full penetration test.
      </div>
    `;
    return;
  }

  findingsElement.innerHTML = findings
    .map(
      (finding) => `
        <article class="finding">
          <div class="findingHeader">
            <h2>${escapeHtml(finding.title)}</h2>
            <span class="badge ${finding.severity}">${finding.severity}</span>
          </div>
          <p class="category">${escapeHtml(finding.category)}</p>
          <p class="evidence">${escapeHtml(finding.evidence)}</p>
          <p class="recommendation">${escapeHtml(finding.recommendation)}</p>
        </article>
      `
    )
    .join("");
};

const renderError = (message) => {
  scoreElement.textContent = "--";
  statusElement.textContent = message;
  metricsElement.innerHTML = "";
  findingsElement.innerHTML = "";
};

const run = async () => {
  const tab = await getActiveTab();

  if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    renderError("Open an HTTP or HTTPS page before running Safeguard.");
    return;
  }

  statusElement.textContent = "Collecting DOM and response-header signals...";

  const [dom, headerCapture] = await Promise.all([
    collectDom(tab.id),
    runtimeMessage({ type: "SAFEGUARD_GET_HEADERS", tabId: tab.id }),
  ]);

  const result = globalThis.SafeguardRules.evaluate({
    url: tab.url,
    dom,
    headers: headerCapture?.headers || [],
  });

  scoreElement.textContent = `${result.grade}`;
  scoreElement.title = `${result.score}/100`;
  statusElement.textContent = `${tab.title || dom.title || "Current page"} · ${result.score}/100`;

  renderMetrics(result.stats);
  renderFindings(result.findings);
};

run().catch((error) => {
  renderError(error?.message || "Safeguard could not inspect this tab.");
});
