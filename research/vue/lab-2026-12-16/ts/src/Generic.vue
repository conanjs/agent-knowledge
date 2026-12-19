<script setup lang="ts" generic="T">
defineProps<{ items: T[] }>()
defineExpose({ count: 1 })
</script>
<template><ul><li v-for="(i, n) in items" :key="n">{{ i }}</li></ul></template>
