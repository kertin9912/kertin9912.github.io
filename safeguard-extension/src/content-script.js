const ABSOLUTE_URL_PATTERN = /^https?:\/\//i;
const DANGEROUS_SINK_PATTERN =
  /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|dangerouslySetInnerHTML)\b/;

const toUrl = (value) => {
  try {
    return new URL(value, window.location.href);
  } catch {
    return null;
  }
};

const getHost = (value) => {
  const parsed = toUrl(value);
  return parsed?.host || "";
};

const countInlineEventHandlers = () => {
  let count = 0;

  for (const element of document.querySelectorAll("*")) {
    for (const attribute of element.attributes) {
      if (attribute.name.toLowerCase().startsWith("on")) {
        count += 1;
      }
    }
  }

  return count;
};

const collectScriptSignals = () => {
  const pageHost = window.location.host;
  const externalScripts = [];
  let sourceMapSignals = 0;
  let dangerousSinkSignals = 0;

  for (const script of document.scripts) {
    if (script.src) {
      const scriptHost = getHost(script.src);

      if (scriptHost && scriptHost !== pageHost) {
        externalScripts.push(script.src);
      }

      if (script.src.includes(".map") || script.src.includes("sourceMappingURL")) {
        sourceMapSignals += 1;
      }

      continue;
    }

    const text = script.textContent || "";

    if (text.includes("sourceMappingURL")) {
      sourceMapSignals += 1;
    }

    if (DANGEROUS_SINK_PATTERN.test(text)) {
      dangerousSinkSignals += 1;
    }
  }

  return {
    externalScripts,
    inlineScriptCount: Array.from(document.scripts).filter((script) => !script.src).length,
    sourceMapSignals,
    dangerousSinkSignals,
  };
};

const collectFormSignals = () => {
  const insecureActions = [];
  let passwordFormCount = 0;
  let passwordAutocompleteGaps = 0;

  for (const form of document.forms) {
    const actionUrl = toUrl(form.getAttribute("action") || window.location.href);
    const hasPassword = Boolean(form.querySelector('input[type="password"]'));

    if (actionUrl?.protocol === "http:") {
      insecureActions.push(actionUrl.href);
    }

    if (hasPassword) {
      passwordFormCount += 1;

      if (!form.querySelector('input[type="password"][autocomplete]')) {
        passwordAutocompleteGaps += 1;
      }
    }
  }

  return {
    insecureFormActions: insecureActions,
    passwordFormCount,
    passwordAutocompleteGaps,
  };
};

const collectMixedContent = () => {
  if (window.location.protocol !== "https:") {
    return [];
  }

  const attributes = ["src", "href", "poster", "action"];
  const matches = [];

  for (const element of document.querySelectorAll("[src], [href], [poster], [action]")) {
    for (const attributeName of attributes) {
      const value = element.getAttribute(attributeName);

      if (value && ABSOLUTE_URL_PATTERN.test(value) && value.startsWith("http://")) {
        matches.push(value);
      }
    }
  }

  return Array.from(new Set(matches)).slice(0, 25);
};

const collectDomSignals = () => {
  const scripts = collectScriptSignals();
  const forms = collectFormSignals();
  const iframes = Array.from(document.querySelectorAll("iframe"));

  return {
    url: window.location.href,
    protocol: window.location.protocol,
    host: window.location.host,
    title: document.title,
    hasMetaCsp: Boolean(document.querySelector('meta[http-equiv="Content-Security-Policy" i]')),
    externalScripts: scripts.externalScripts.slice(0, 25),
    externalScriptCount: scripts.externalScripts.length,
    inlineScriptCount: scripts.inlineScriptCount,
    inlineEventHandlerCount: countInlineEventHandlers(),
    javascriptUrlCount: document.querySelectorAll('a[href^="javascript:" i], form[action^="javascript:" i]').length,
    mixedContent: collectMixedContent(),
    iframeCount: iframes.length,
    iframeWithoutSandboxCount: iframes.filter((iframe) => !iframe.hasAttribute("sandbox")).length,
    sourceMapSignals: scripts.sourceMapSignals,
    dangerousSinkSignals: scripts.dangerousSinkSignals,
    insecureFormActions: forms.insecureFormActions.slice(0, 10),
    passwordFormCount: forms.passwordFormCount,
    passwordAutocompleteGaps: forms.passwordAutocompleteGaps,
  };
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "SAFEGUARD_COLLECT_DOM") {
    return false;
  }

  sendResponse(collectDomSignals());
  return false;
});
