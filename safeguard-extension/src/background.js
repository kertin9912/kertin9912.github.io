const tabHeaders = new Map();

const normalizeResponseHeaders = (responseHeaders = []) =>
  responseHeaders.map((header) => ({
    name: String(header.name || "").toLowerCase(),
    value: String(header.value || ""),
  }));

chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (details.tabId < 0 || details.type !== "main_frame") {
      return;
    }

    tabHeaders.set(details.tabId, {
      capturedAt: Date.now(),
      statusCode: details.statusCode,
      url: details.url,
      headers: normalizeResponseHeaders(details.responseHeaders),
    });
  },
  { urls: ["<all_urls>"], types: ["main_frame"] },
  ["responseHeaders", "extraHeaders"]
);

chrome.tabs.onRemoved.addListener((tabId) => {
  tabHeaders.delete(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    tabHeaders.delete(tabId);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "SAFEGUARD_GET_HEADERS") {
    return false;
  }

  const tabId = Number(message.tabId ?? sender.tab?.id);
  sendResponse(tabHeaders.get(tabId) ?? null);
  return false;
});
