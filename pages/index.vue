<template>
  <div></div>
</template>

<script setup lang="ts">
definePageMeta({
  middleware: () => navigateTo('/jobs', { replace: true })
})
</script>
