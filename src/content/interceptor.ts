/**
 * Uncracked — Main-World Submission Interceptor (Read-Only)
 *
 * Watches BOTH window.fetch AND XMLHttpRequest (LeetCode uses both depending
 * on the bundle/route) so every submission attempt is captured reliably.
 *
 * What it watches:
 * 1. POST /problems/<slug>/submit/         -> remembers submitted code & language by submission_id
 * 2. GET  /submissions/detail/<id>/check/  -> once state === "SUCCESS", emits verdict + failing test case
 * 3. SPA URL changes                       -> fetches problem title, difficulty, topic tags via /graphql
 */

const SOURCE_TAG = "uncracked-interceptor";

interface PendingSubmission {
  problemSlug: string;
  code: string;
  language: string;
  timestamp: number;
}

const pendingById = new Map<string, PendingSubmission>();
const emittedIds = new Set<string>();
let lastFetchedSlug: string | null = null;

function getProblemSlugFromUrl(url: string = window.location.href): string | null {
  const match = url.match(/leetcode\.com\/problems\/([^/?#]+)/);
  return match ? match[1] : null;
}

function stripHtml(html: string): string {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return (tmp.textContent || tmp.innerText || "").replace(/\s+/g, " ").trim();
}

function emit(type: string, payload: unknown): void {
  window.postMessage({ source: SOURCE_TAG, type, payload }, window.location.origin);
}

function recordSubmitRequest(url: string, bodyText: string | null | undefined): {
  slug: string;
  code: string;
  language: string;
} | null {
  const submitMatch = url.match(/\/problems\/([^/?#]+)\/submit\/?/);
  if (!submitMatch || !bodyText) return null;

  try {
    const body = JSON.parse(bodyText) as { typed_code?: string; lang?: string };
    if (typeof body.typed_code === "string" && typeof body.lang === "string") {
      return {
        slug: submitMatch[1],
        code: body.typed_code,
        language: body.lang,
      };
    }
  } catch {
    // Ignore non-JSON bodies
  }
  return null;
}

function recordSubmitResponse(
  submitMeta: { slug: string; code: string; language: string },
  data: { submission_id?: number | string } | null | undefined
): void {
  if (data?.submission_id === undefined) return;
  pendingById.set(String(data.submission_id), {
    problemSlug: submitMeta.slug,
    code: submitMeta.code,
    language: submitMeta.language,
    timestamp: Date.now(),
  });
}

function handleCheckResponse(url: string, data: Record<string, unknown> | null | undefined): void {
  const checkMatch = url.match(/\/submissions\/detail\/(\d+)\/check\/?/);
  if (!checkMatch || !data) return;

  const submissionId = checkMatch[1];
  if (emittedIds.has(submissionId)) return;

  const state = String(data.state || "").toUpperCase();
  if (state !== "SUCCESS") return;

  emittedIds.add(submissionId);
  const pending = pendingById.get(submissionId);

  const problemSlug =
    pending?.problemSlug ||
    getProblemSlugFromUrl() ||
    String(data.title_slug || "unknown-problem");

  const errorMessage =
    (typeof data.full_runtime_error === "string" && data.full_runtime_error) ||
    (typeof data.runtime_error === "string" && data.runtime_error) ||
    (typeof data.full_compile_error === "string" && data.full_compile_error) ||
    (typeof data.compile_error === "string" && data.compile_error) ||
    undefined;

  const failingInput =
    (typeof data.last_testcase === "string" && data.last_testcase) ||
    (typeof data.input_formatted === "string" && data.input_formatted) ||
    (typeof data.input === "string" && data.input) ||
    undefined;

  const verdict = String(data.status_msg || "Unknown");

  console.info("[Uncracked] Captured submission:", problemSlug, "→", verdict);

  emit("SUBMISSION_CAPTURED", {
    problemSlug,
    language: pending?.language || String(data.lang || "unknown"),
    code: pending?.code || "",
    verdict,
    failingInput,
    expectedOutput:
      typeof data.expected_output === "string" && data.expected_output
        ? data.expected_output
        : undefined,
    actualOutput:
      typeof data.code_output === "string" && data.code_output
        ? data.code_output
        : undefined,
    errorMessage,
    totalCorrect:
      typeof data.total_correct === "number" ? data.total_correct : undefined,
    totalTestcases:
      typeof data.total_testcases === "number" ? data.total_testcases : undefined,
    timestamp: pending?.timestamp || Date.now(),
  });

  pendingById.delete(submissionId);
}

async function fetchProblemMeta(originalFetch: typeof window.fetch, slug: string): Promise<void> {
  if (!slug || slug === lastFetchedSlug) return;
  lastFetchedSlug = slug;

  try {
    const query = `
      query questionData($titleSlug: String!) {
        question(titleSlug: $titleSlug) {
          title
          difficulty
          content
          topicTags { name }
        }
      }
    `;

    const res = await originalFetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ query, variables: { titleSlug: slug } }),
    });

    if (!res.ok) return;
    const json = await res.json();
    const q = json?.data?.question;
    if (!q) return;

    emit("PROBLEM_META", {
      slug,
      title: q.title,
      difficulty: q.difficulty || "Unknown",
      topicTags: Array.isArray(q.topicTags)
        ? q.topicTags.map((t: { name: string }) => t.name)
        : [],
      description: q.content ? stripHtml(q.content).slice(0, 1200) : undefined,
    });
  } catch {
    // Non-critical: title can still be derived from slug.
  }
}

const STATUS_CODE_MAP: Record<number, string> = {
  10: "Accepted",
  11: "Wrong Answer",
  12: "Memory Limit Exceeded",
  13: "Output Limit Exceeded",
  14: "Time Limit Exceeded",
  15: "Runtime Error",
  16: "Internal Error",
  20: "Compile Error",
};

function mapStatusCode(code: unknown, fallback?: unknown): string {
  if (typeof code === "number" && STATUS_CODE_MAP[code]) {
    return STATUS_CODE_MAP[code];
  }
  if (typeof fallback === "string" && fallback.trim()) {
    return fallback;
  }
  return "Unknown";
}

function getSubmissionIdFromUrl(url: string = window.location.href): string | null {
  const match = url.match(/leetcode\.com\/problems\/[^/?#]+\/submissions\/(\d+)/);
  return match ? match[1] : null;
}

const INSTALL_FLAG = "__uncrackedInterceptorInstalled";
const pendingRetries = new Set<string>();

async function fetchSubmissionDetailsById(
  originalFetch: typeof window.fetch,
  submissionId: string,
  fallbackSlug: string | null,
  attempt: number = 0
): Promise<void> {
  if (!submissionId || emittedIds.has(submissionId)) return;
  if (attempt === 0 && pendingRetries.has(submissionId)) return;
  pendingRetries.add(submissionId);

  try {
    // Only request fields confirmed to exist on LeetCode's SubmissionDetailsNode
    const query = `
      query submissionDetails($submissionId: Int!) {
        submissionDetails(submissionId: $submissionId) {
          code
          lang { name }
          statusCode
          timestamp
          lastTestcase
          runtimeError
          compileError
          question { titleSlug }
        }
      }
    `;

    const res = await originalFetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        query,
        variables: { submissionId: Number(submissionId) },
      }),
    });

    if (!res.ok) {
      console.warn("[Uncracked] GraphQL submissionDetails HTTP", res.status);
      if (attempt < 5) {
        setTimeout(
          () => void fetchSubmissionDetailsById(originalFetch, submissionId, fallbackSlug, attempt + 1),
          1500
        );
      } else {
        pendingRetries.delete(submissionId);
      }
      return;
    }

    const json = await res.json();
    if (json?.errors?.length) {
      console.warn("[Uncracked] GraphQL submissionDetails errors:", json.errors);
    }
    const d = json?.data?.submissionDetails;

    // Retry while LeetCode is still judging the submission
    if (!d || typeof d.statusCode !== "number") {
      if (attempt < 6 && !emittedIds.has(submissionId)) {
        setTimeout(
          () => void fetchSubmissionDetailsById(originalFetch, submissionId, fallbackSlug, attempt + 1),
          1500
        );
      } else {
        pendingRetries.delete(submissionId);
      }
      return;
    }

    if (emittedIds.has(submissionId)) {
      pendingRetries.delete(submissionId);
      return;
    }

    emittedIds.add(submissionId);
    pendingRetries.delete(submissionId);

    const problemSlug = d.question?.titleSlug || fallbackSlug || "unknown-problem";
    const verdict = mapStatusCode(d.statusCode);
    const errorMessage = d.runtimeError || d.compileError || undefined;

    console.info("[Uncracked] Captured submission via GraphQL:", problemSlug, "→", verdict);

    emit("SUBMISSION_CAPTURED", {
      problemSlug,
      language: d.lang?.name || "unknown",
      code: d.code || "",
      verdict,
      failingInput: d.lastTestcase || undefined,
      errorMessage,
      timestamp: typeof d.timestamp === "number" ? d.timestamp * 1000 : Date.now(),
    });
  } catch (err) {
    console.warn("[Uncracked] Failed to fetch submissionDetails:", err);
    if (attempt < 4 && !emittedIds.has(submissionId)) {
      setTimeout(
        () => void fetchSubmissionDetailsById(originalFetch, submissionId, fallbackSlug, attempt + 1),
        1500
      );
    } else {
      pendingRetries.delete(submissionId);
    }
  }
}

function install(): void {
  if ((window as unknown as Record<string, boolean>)[INSTALL_FLAG]) return;
  (window as unknown as Record<string, boolean>)[INSTALL_FLAG] = true;

  const originalFetch = window.fetch.bind(window);
  let lastSeenUrl = "";

  // Watch initial page + SPA route changes between problems and submissions
  const checkRoute = () => {
    const currentUrl = window.location.href;
    if (currentUrl === lastSeenUrl) return;
    lastSeenUrl = currentUrl;

    const slug = getProblemSlugFromUrl(currentUrl);
    if (slug) void fetchProblemMeta(originalFetch, slug);

    const subId = getSubmissionIdFromUrl(currentUrl);
    if (subId && !emittedIds.has(subId)) {
      // Slight delay so LeetCode finishes saving the verdict after navigating to /submissions/<id>/
      setTimeout(() => void fetchSubmissionDetailsById(originalFetch, subId, slug, 0), 800);
    }
  };
  checkRoute();

  // Catch any SPA route update even if it bypasses history monkey-patching
  setInterval(checkRoute, 1000);

  const origPushState = history.pushState.bind(history);
  history.pushState = (...args) => {
    origPushState(...args);
    checkRoute();
  };
  const origReplaceState = history.replaceState.bind(history);
  history.replaceState = (...args) => {
    origReplaceState(...args);
    checkRoute();
  };
  window.addEventListener("popstate", checkRoute);

  // Hook 1: window.fetch
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    let bodyText: string | null = null;
    if (init?.body && typeof init.body === "string") {
      bodyText = init.body;
    } else if (input instanceof Request && /\/submit\/?/.test(url)) {
      bodyText = await input.clone().text().catch(() => null);
    }

    const submitMeta = recordSubmitRequest(url, bodyText);
    const response = await originalFetch(input, init);

    if (submitMeta) {
      response
        .clone()
        .json()
        .then((data) => recordSubmitResponse(submitMeta, data))
        .catch(() => {});
    }

    if (/\/submissions\/detail\/\d+\/check\/?/.test(url)) {
      response
        .clone()
        .json()
        .then((data) => handleCheckResponse(url, data))
        .catch(() => {});
    }

    return response;
  };

  // Hook 2: XMLHttpRequest (used by axios / older LeetCode clients)
  const xhrMeta = new WeakMap<XMLHttpRequest, { url: string }>();
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null
  ) {
    xhrMeta.set(this, { url: typeof url === "string" ? url : url.toString() });
    return origOpen.call(this, method, url, async ?? true, username, password);
  };

  XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
    const meta = xhrMeta.get(this);
    if (meta) {
      const url = meta.url;
      const bodyText = typeof body === "string" ? body : null;
      const submitMeta = recordSubmitRequest(url, bodyText);

      if (submitMeta || /\/submissions\/detail\/\d+\/check\/?/.test(url)) {
        this.addEventListener("load", () => {
          try {
            const text =
              this.responseType === "" || this.responseType === "text"
                ? this.responseText
                : typeof this.response === "object"
                  ? JSON.stringify(this.response)
                  : "";
            if (!text) return;
            const data = JSON.parse(text) as Record<string, unknown>;
            if (submitMeta) {
              recordSubmitResponse(
                submitMeta,
                data as { submission_id?: number | string }
              );
            }
            handleCheckResponse(url, data);
          } catch {
            // Ignore non-JSON responses
          }
        });
      }
    }
    return origSend.call(this, body);
  };
}

install();

export {};
