/** Typography for modals/slideovers/drawers in the browsing shell (not profile/auth). */
export const browsingModalUi = {
	title: "text-xl font-semibold text-fg-default",
	description: "text-base text-fg-muted",
	body: "text-base text-fg-default",
};

export const browsingSlideoverUi = {
	title: "text-xl font-semibold text-fg-default",
	description: "text-base text-fg-muted",
	body: "text-base",
};

export const browsingDrawerUi = browsingSlideoverUi;

/** Same scrollbar as discover filter menus (`discoverMenuSlots.viewport`). */
export const browsingOverlayScrollClass = "scrollbar-menu";

/** Scrollable panel (cast overlay, filmography list, etc.). */
export const browsingOverlayScrollPanelClass = `${browsingOverlayScrollClass} overflow-y-auto overscroll-contain`;
