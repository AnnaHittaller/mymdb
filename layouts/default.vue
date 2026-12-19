<template>
	<div class="mymdb-shell">
		<main class="mymdb-main">
			<AppSearchToolbar />
			<div class="px-4 pb-8">
				<AppOfflineBanner />
				<slot />
			</div>
		</main>
		<NavBar class="mymdb-nav" />
	</div>
</template>
