import type { LibraryBackupFile } from "../../types/libraryBackup";
import type { UserDocumentStore } from "../user-document/types";
import { LibraryBackupNotReadyError, LibraryBackupTooLargeError } from "./errors";
import {
	planLibraryImport,
	projectLibraryImport,
	type LibraryImportCollaborativeContext,
	type LibraryImportResult,
	type LibraryImportSelection,
} from "./planLibraryImport";

export async function applyLibraryImport(
	store: UserDocumentStore,
	file: LibraryBackupFile,
	selection: LibraryImportSelection,
	collaborative?: LibraryImportCollaborativeContext,
): Promise<LibraryImportResult> {
	let result: LibraryImportResult | null = null;
	await store.transact((current) => {
		if (!current) {
			throw new Error("No user document");
		}
		const projected = projectLibraryImport(current, file, selection, collaborative);
		if (!projected.plan.ready) {
			throw new LibraryBackupNotReadyError();
		}
		if (projected.plan.exceedsDocumentLimit) {
			throw new LibraryBackupTooLargeError();
		}
		result = {
			added: projected.plan.added,
			removed: projected.plan.removed,
			unchanged: projected.plan.unchanged,
			skippedCap: projected.plan.skippedCap,
			listsCreated: projected.plan.listsCreated,
			seenAdded: projected.plan.seenAdded,
		};
		return projected.document;
	});
	if (!result) {
		throw new Error("No user document");
	}
	return result;
}

export { planLibraryImport };
