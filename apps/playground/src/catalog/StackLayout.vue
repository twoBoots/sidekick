<script setup lang="ts">
withDefaults(
  defineProps<{
    direction?: 'row' | 'column';
  }>(),
  {
    direction: 'column',
  },
);
</script>

<template>
  <div
    class="stack-layout"
    :class="direction === 'row' ? 'stack-row' : 'stack-column'"
    data-testid="stack-layout"
  >
    <slot />
  </div>
</template>

<style scoped>
.stack-layout {
  display: flex;
  gap: 0.625rem;
}

.stack-column {
  flex-direction: column;
}

.stack-row {
  flex-direction: row;
  flex-wrap: wrap;
}
</style>
