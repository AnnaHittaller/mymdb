<script setup>
import { pwaInfo } from 'virtual:pwa-info'

const userDocument = provideUserDocument()
useLocaleProfileSync(userDocument)
useLegacyMediaTypeMigration(userDocument)
useScrollbarGutter()

const uiLocale = useNuxtUiLocale()
const { t, locale } = useI18n()
useLocaleHead({ addDirAttribute: true, addSeoAttributes: true })

useHead({
    title: () => t('meta.title'),
    htmlAttrs: {
        // Built-in en/de/hu — opt out of browser machine translation (fights Vue i18n DOM updates).
        translate: 'no',
    },
    meta: [
        { name: 'description', content: () => t('meta.description') },
        { name: 'google', content: 'notranslate' },
    ],
    link: pwaInfo?.webManifest
        ? [{
            rel: 'manifest',
            href: pwaInfo.webManifest.href,
            ...(pwaInfo.webManifest.useCredentials ? { crossorigin: 'use-credentials' } : {}),
        }]
        : [],
})

// Start trending with the session. server: false so other pages are not held for this request.
useTrendingHero({ lazy: true, server: false })

useOfflineReady()
useComputedStyle(userDocument)

const overlaysReady = ref(false)
onMounted(() => {
    overlaysReady.value = true
})

useHead({
    bodyAttrs: {
        class: 'bg-surface-page text-fg-default',
        lang: () => locale.value,
    },
})

</script>

<template>
    <UApp
        :locale="uiLocale"
        :scroll-body="false"
        :toaster="null">
        <div class="mymdb-root">
            <NuxtLayout>
                <NuxtPage />
            </NuxtLayout>
            <AppOverlays v-if="overlaysReady" />
        </div>
    </UApp>
</template>
