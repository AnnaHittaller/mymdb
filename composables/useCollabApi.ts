import type { CollaborativeListView } from "~/types/collab";
import type { ToggleMoviePayload } from "~/domain/user-document/createUserDocument";
import type { MediaType } from "~/types/catalog";
import { collabErrorCode, collabErrorMessage } from "~/utils/collabErrorMessage";
import { offlineWriteToastCopy } from "~/composables/useOfflineReady";

export function useCollabApi() {
	const user = useCurrentUser();
	const toast = useToast();
	const { t } = useI18n();
	const { isOffline } = useOfflineReady();

	async function headers(): Promise<Record<string, string>> {
		const result: Record<string, string> = {};
		if (user.value) {
			result.Authorization = `Bearer ${await user.value.getIdToken()}`;
		}
		return result;
	}

	async function request<T>(
		url: string,
		options: { method: "GET" | "POST" | "PATCH" | "DELETE"; body?: Record<string, unknown> },
	): Promise<T> {
		if (isOffline.value) {
			toast.add({
				...offlineWriteToastCopy(t),
				color: "neutral",
				duration: 8_000,
			});
			throw new Error("offline");
		}
		return await $fetch(url, {
			method: options.method,
			body: options.body,
			credentials: "include",
			headers: await headers(),
		}) as T;
	}

	function notifyError(error: unknown, fallbackKey: string) {
		if (collabErrorMessage(error, "") === "offline" || (error instanceof Error && error.message === "offline")) {
			return;
		}
		const code = collabErrorCode(error);
		const mapped =
			code === "member_cap"
				? t("lists.collab.memberCap")
				: code === "invalid_invite"
					? t("lists.collab.invalidInvite")
					: code === "title_cap"
						? t("lists.listFull")
						: code === "list_cap"
							? t("lists.tooManyListsDescription")
							: collabErrorMessage(error, t(fallbackKey));
		toast.add({
			title: mapped,
			color: "error",
			duration: 8_000,
		});
	}

	return {
		isOffline,
		notifyError,
		convertList: (listId: string) =>
			request<CollaborativeListView>("/api/collab/lists", { method: "POST", body: { listId } }),
		issueInvite: (sharedListId: string) =>
			request<{ url: string; sharedListId: string }>(`/api/collab/lists/${sharedListId}/invites`, { method: "POST" }),
		acceptInvite: (token: string) =>
			request<{ sharedListId: string; alreadyMember: boolean }>("/api/collab/invites/accept", {
				method: "POST",
				body: { token },
			}),
		kickMember: (sharedListId: string, uid: string) =>
			request<CollaborativeListView>(
				`/api/collab/lists/${sharedListId}/members/${encodeURIComponent(uid)}/remove`,
				{ method: "POST" },
			),
		leaveList: (sharedListId: string) =>
			request<{ left: true }>(`/api/collab/lists/${sharedListId}/leave`, { method: "POST" }),
		transferOwnership: (sharedListId: string, newOwnerUid: string, leaveFormerOwner: boolean) =>
			request<CollaborativeListView>(`/api/collab/lists/${sharedListId}/ownership/transfer`, {
				method: "POST",
				body: { newOwnerUid, leaveFormerOwner },
			}),
		deleteList: (sharedListId: string) =>
			request<{ deleted: true }>(`/api/collab/lists/${sharedListId}`, { method: "DELETE" }),
		addItem: (sharedListId: string, payload: ToggleMoviePayload) =>
			request<CollaborativeListView>(`/api/collab/lists/${sharedListId}/items`, {
				method: "POST",
				body: {
					id: payload.id,
					mediaType: payload.mediaType,
					title: payload.title,
					poster: payload.poster,
					rating: payload.rating,
				},
			}),
		removeItem: (sharedListId: string, id: string, mediaType: MediaType) =>
			request<CollaborativeListView>(`/api/collab/lists/${sharedListId}/items`, {
				method: "DELETE",
				body: { id, mediaType },
			}),
		renameList: (sharedListId: string, name: string) =>
			request<CollaborativeListView>(`/api/collab/lists/${sharedListId}`, {
				method: "PATCH",
				body: { name },
			}),
		cloneList: (sharedListId: string, name?: string) =>
			request<{ listId: string; name: string; skippedCap: number }>(
				`/api/collab/lists/${sharedListId}/clone`,
				{ method: "POST", body: name ? { name } : undefined },
			),
	};
}
