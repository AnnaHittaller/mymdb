export const PUSH_DEBUG_DB = "mymdb-push-debug";
export const PUSH_DEBUG_STORE = "events";
export const PUSH_DEBUG_MAX = 20;
export const PUSH_DEBUG_WORKER_MARK = "mymdb-push-debug-v1";

export type PushDebugEvent = {
	id?: number;
	at: string;
	hadData: boolean;
	rawText: string;
	parseError: string;
	noticeTitle: string;
	noticeBody: string;
	showOk: boolean;
	showError: string;
};

export function parsePushPayloadText(text: string): { json: unknown; parseError: string } {
	if (!text) return { json: undefined, parseError: "" };
	try {
		return { json: JSON.parse(text) as unknown, parseError: "" };
	} catch (error) {
		return {
			json: undefined,
			parseError: error instanceof Error ? error.message : "parse failed",
		};
	}
}

function openPushDebugDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(PUSH_DEBUG_DB, 1);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(PUSH_DEBUG_STORE)) {
				db.createObjectStore(PUSH_DEBUG_STORE, { keyPath: "id", autoIncrement: true });
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error("push debug db open failed"));
	});
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error("push debug db request failed"));
	});
}

export async function savePushDebugEvent(event: PushDebugEvent): Promise<void> {
	const db = await openPushDebugDb();
	try {
		const tx = db.transaction(PUSH_DEBUG_STORE, "readwrite");
		const store = tx.objectStore(PUSH_DEBUG_STORE);
		await requestToPromise(store.add(event));
		const keys = await requestToPromise(store.getAllKeys());
		const extra = keys.length - PUSH_DEBUG_MAX;
		if (extra > 0) {
			await Promise.all(keys.slice(0, extra).map((key) => requestToPromise(store.delete(key))));
		}
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error ?? new Error("push debug db write failed"));
		});
	} finally {
		db.close();
	}
}

export async function listPushDebugEvents(): Promise<PushDebugEvent[]> {
	const db = await openPushDebugDb();
	try {
		const tx = db.transaction(PUSH_DEBUG_STORE, "readonly");
		const rows = await requestToPromise(tx.objectStore(PUSH_DEBUG_STORE).getAll());
		return (rows as PushDebugEvent[]).slice().reverse();
	} finally {
		db.close();
	}
}

export async function clearPushDebugEvents(): Promise<void> {
	const db = await openPushDebugDb();
	try {
		const tx = db.transaction(PUSH_DEBUG_STORE, "readwrite");
		await requestToPromise(tx.objectStore(PUSH_DEBUG_STORE).clear());
	} finally {
		db.close();
	}
}
