<template>
	<div class="flex flex-col gap-10 md:gap-12" aria-busy="true" aria-live="polite">
		<div class="flex flex-col gap-1 max-md:gap-0 md:gap-3">
			<StackBackButton />
			<div
				class="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:items-start md:gap-x-10 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] xl:gap-x-16">
				<aside
					class="flex w-full min-w-0 flex-col items-center gap-4 md:sticky md:top-4 md:items-stretch md:self-start">
					<div
						class="flex w-full justify-center max-md:-mx-4 max-md:w-[calc(100%+2*theme(spacing.4))] md:justify-start">
						<USkeleton
							class="aspect-2/3 h-auto max-h-150 w-[min(100%,400px)] max-w-full rounded-[12px] md:w-full md:max-h-[calc(100dvh-8.5rem)] md:max-w-none" />
					</div>
					<div class="flex w-full max-w-full flex-col gap-3 max-md:max-w-[min(100%,400px)] md:max-w-none">
						<USkeleton class="h-12 w-full rounded-[8px]" />
						<USkeleton class="h-10 w-full rounded-[8px]" />
					</div>
				</aside>

				<div class="flex min-w-0 flex-col gap-4">
					<USkeleton class="h-10 w-3/4 max-w-xl" />
					<USkeleton class="h-6 w-1/2 max-w-sm" />
					<USkeleton class="h-5 w-2/3 max-w-md" />
					<div class="flex max-w-3xl flex-col gap-2">
						<USkeleton class="h-4 w-full" />
						<USkeleton class="h-4 w-full" />
						<USkeleton class="h-4 w-5/6" />
					</div>
					<div class="flex flex-wrap gap-3 pt-2">
						<USkeleton class="h-5 w-20" />
						<USkeleton class="h-5 w-16" />
						<USkeleton class="h-5 w-24" />
					</div>
				</div>
			</div>
		</div>
	</div>
</template>
