import Sortable from "sortablejs";
import { onScopeDispose, watch, type Ref } from "vue";

type SortableListGridOptions = {
	getOrder: () => string[];
	onReorder: (order: string[]) => void;
	handle: string;
};

export function useSortableListGrid(
	root: Ref<HTMLElement | null>,
	enabled: Ref<boolean>,
	options: SortableListGridOptions,
) {
	let sortable: Sortable | null = null;

	function destroy() {
		sortable?.destroy();
		sortable = null;
	}

	function create() {
		destroy();
		const el = root.value;
		if (!el || !enabled.value) return;
		sortable = Sortable.create(el, {
			animation: 150,
			handle: options.handle,
			draggable: "[data-sortable-item]",
			ghostClass: "opacity-50",
			onEnd() {
				const order = [...el.querySelectorAll<HTMLElement>("[data-sortable-item]")].map(
					(item) => item.dataset.listId ?? "",
				);
				if (order.every(Boolean) && order.join() !== options.getOrder().join()) {
					options.onReorder(order.filter(Boolean));
				}
			},
		});
	}

	watch([root, enabled], () => create(), { immediate: true });
	onScopeDispose(destroy);
}