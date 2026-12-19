/**
 * Uncracked — Content Script Bridge
 *
 * Runs in the isolated extension world. Listens for read-only messages emitted
 * by interceptor.ts and forwards them to the background service worker.
 */

const SOURCE_TAG = "uncracked-interceptor";
const FLAG = "__uncrackedContentBridgeInstalled";

if (!(window as unknown as Record<string, boolean>)[FLAG]) {
  (window as unknown as Record<string, boolean>)[FLAG] = true;

  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;

    const data = event.data as { source?: string; type?: string; payload?: unknown } | null;
    if (!data || data.source !== SOURCE_TAG || !data.type) return;

    if (data.type === "SUBMISSION_CAPTURED" || data.type === "PROBLEM_META") {
      chrome.runtime.sendMessage({ type: data.type, payload: data.payload }).catch(() => {
        // Side panel or service worker may be waking up; ignore transient errors.
      });
    }
  });
}

export {};
