export class LibraryBackupTooLargeError extends Error {
	constructor() {
		super("Library backup is too large");
		this.name = "LibraryBackupTooLargeError";
	}
}

export class LibraryBackupNotReadyError extends Error {
	constructor() {
		super("Library import is missing a list choice");
		this.name = "LibraryBackupNotReadyError";
	}
}
