<script setup lang="ts">
definePageMeta({
	middleware: "auth",
});

await navigateTo("/lists/my-movies", { replace: true });
</script>
