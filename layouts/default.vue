<template>
    <!-- Grid, not flex-row-reverse: a hydration repair must not wrap the h-dvh sidebar under the page. -->
    <div class="grid w-full min-w-0 grid-cols-1 items-start sm:grid-cols-[auto_minmax(0,1fr)]">
        <main class="relative min-w-0 max-w-full p-0 max-sm:pb-14 sm:col-start-2 sm:row-start-1">
            <AppSearchToolbar />
            <div class="px-4 pb-8">
                <AppOfflineBanner />
                <slot />
            </div>
        </main>
        <NavBar class="nav-sticky-mobile sm:col-start-1 sm:row-start-1" />
    </div>
</template>
