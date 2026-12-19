import type {
  AnalysisRecord,
  AttemptRecord,
  ChatMessage,
  HintEntry,
  ProblemRecord,
} from "./types";

const DB_NAME = "uncracked_db";
const DB_VERSION = 2;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("problems")) {
        db.createObjectStore("problems", { keyPath: "slug" });
      }

      if (!db.objectStoreNames.contains("attempts")) {
        const store = db.createObjectStore("attempts", { keyPath: "id" });
        store.createIndex("by_problem", "problemSlug", { unique: false });
      }

      if (!db.objectStoreNames.contains("hints")) {
        const store = db.createObjectStore("hints", { keyPath: "id" });
        store.createIndex("by_problem", "problemSlug", { unique: false });
      }

      if (!db.objectStoreNames.contains("analyses")) {
        db.createObjectStore("analyses", { keyPath: "problemSlug" });
      }

      if (!db.objectStoreNames.contains("chats")) {
        const store = db.createObjectStore("chats", { keyPath: "id" });
        store.createIndex("by_problem", "problemSlug", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function upsertProblem(
  incoming: Partial<ProblemRecord> & { slug: string }
): Promise<ProblemRecord> {
  const db = await openDB();
  const tx = db.transaction("problems", "readwrite");
  const store = tx.objectStore("problems");
  const existing = (await requestToPromise(store.get(incoming.slug))) as
    | ProblemRecord
    | undefined;

  const merged: ProblemRecord = {
    slug: incoming.slug,
    title: incoming.title || existing?.title || formatSlugTitle(incoming.slug),
    difficulty:
      incoming.difficulty && incoming.difficulty !== "Unknown"
        ? incoming.difficulty
        : existing?.difficulty || "Unknown",
    topicTags:
      incoming.topicTags && incoming.topicTags.length > 0
        ? incoming.topicTags
        : existing?.topicTags || [],
    description: incoming.description || existing?.description,
    solved: Boolean(existing?.solved || incoming.solved),
    lastActivityAt: incoming.lastActivityAt || Date.now(),
  };

  await requestToPromise(store.put(merged));
  db.close();
  return merged;
}

export async function saveAttempt(attempt: AttemptRecord): Promise<void> {
  const db = await openDB();
  const tx = db.transaction("attempts", "readwrite");
  await requestToPromise(tx.objectStore("attempts").put(attempt));
  db.close();
}

export async function saveHint(hint: HintEntry): Promise<void> {
  const db = await openDB();
  const tx = db.transaction("hints", "readwrite");
  await requestToPromise(tx.objectStore("hints").put(hint));
  db.close();
}

export async function saveAnalysis(analysis: AnalysisRecord): Promise<void> {
  const db = await openDB();
  const tx = db.transaction("analyses", "readwrite");
  await requestToPromise(tx.objectStore("analyses").put(analysis));
  db.close();
}

export async function saveChatMessage(message: ChatMessage): Promise<void> {
  const db = await openDB();
  const tx = db.transaction("chats", "readwrite");
  await requestToPromise(tx.objectStore("chats").put(message));
  db.close();
}

export async function getChatsByProblem(slug: string): Promise<ChatMessage[]> {
  const db = await openDB();
  const tx = db.transaction("chats", "readonly");
  const index = tx.objectStore("chats").index("by_problem");
  const res = (await requestToPromise(index.getAll(slug))) as ChatMessage[];
  db.close();
  return res.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getProblem(slug: string): Promise<ProblemRecord | undefined> {
  const db = await openDB();
  const tx = db.transaction("problems", "readonly");
  const res = (await requestToPromise(tx.objectStore("problems").get(slug))) as
    | ProblemRecord
    | undefined;
  db.close();
  return res;
}

export async function getAttemptsByProblem(slug: string): Promise<AttemptRecord[]> {
  const db = await openDB();
  const tx = db.transaction("attempts", "readonly");
  const index = tx.objectStore("attempts").index("by_problem");
  const res = (await requestToPromise(index.getAll(slug))) as AttemptRecord[];
  db.close();
  return res.sort((a, b) => a.timestamp - b.timestamp);
}

export async function getHintsByProblem(slug: string): Promise<HintEntry[]> {
  const db = await openDB();
  const tx = db.transaction("hints", "readonly");
  const index = tx.objectStore("hints").index("by_problem");
  const res = (await requestToPromise(index.getAll(slug))) as HintEntry[];
  db.close();
  return res.sort((a, b) => a.level - b.level || a.createdAt - b.createdAt);
}

export async function getAnalysis(
  slug: string
): Promise<AnalysisRecord | undefined> {
  const db = await openDB();
  const tx = db.transaction("analyses", "readonly");
  const res = (await requestToPromise(tx.objectStore("analyses").get(slug))) as
    | AnalysisRecord
    | undefined;
  db.close();
  return res;
}

export async function getAllData(): Promise<{
  problems: ProblemRecord[];
  attempts: AttemptRecord[];
  hints: HintEntry[];
  analyses: AnalysisRecord[];
  chats: ChatMessage[];
}> {
  const db = await openDB();
  const tx = db.transaction(
    ["problems", "attempts", "hints", "analyses", "chats"],
    "readonly"
  );

  const [problems, attempts, hints, analyses, chats] = await Promise.all([
    requestToPromise(tx.objectStore("problems").getAll()) as Promise<ProblemRecord[]>,
    requestToPromise(tx.objectStore("attempts").getAll()) as Promise<AttemptRecord[]>,
    requestToPromise(tx.objectStore("hints").getAll()) as Promise<HintEntry[]>,
    requestToPromise(tx.objectStore("analyses").getAll()) as Promise<AnalysisRecord[]>,
    requestToPromise(tx.objectStore("chats").getAll()) as Promise<ChatMessage[]>,
  ]);

  db.close();
  return {
    problems: problems.sort((a, b) => b.lastActivityAt - a.lastActivityAt),
    attempts: attempts.sort((a, b) => a.timestamp - b.timestamp),
    hints: hints.sort((a, b) => a.createdAt - b.createdAt),
    analyses,
    chats: chats.sort((a, b) => a.createdAt - b.createdAt),
  };
}

export function formatSlugTitle(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
