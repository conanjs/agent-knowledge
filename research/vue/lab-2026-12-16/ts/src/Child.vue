<script setup lang="ts">
defineProps<{ msg: string }>()
defineEmits<{ done: [id: number] }>()
</script>
<template><p>{{ msg }}</p></template>
