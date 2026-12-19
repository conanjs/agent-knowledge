<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import Child from './Child.vue'
import Generic from './Generic.vue'
import type { ComponentExposed } from 'vue-component-type-helpers'
const n = ref<string>('a')
const g = useTemplateRef<ComponentExposed<typeof Generic>>('g')
const count: number | undefined = g.value?.count
</script>
<template>
  <Child msg="hi" unknown-prop="x" @unknown-event="() => {}" />
  <Generic ref="g" :items="[1, 2]" />
  <p>{{ n.toFixed(2) }}</p>
  <p>{{ $myGlobal }}</p>
</template>
