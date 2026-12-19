<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string;
    value?: string | number;
    detail?: string;
  }>(),
  {
    value: 0,
    detail: undefined,
  },
);
</script>

<template>
  <div class="metric-card" data-testid="metric-card">
    <span class="metric-label">{{ label }}</span>
    <strong class="metric-value">{{ value }}</strong>
    <span v-if="detail !== undefined && detail.length > 0" class="metric-detail">
      {{ detail }}
    </span>
  </div>
</template>

<style scoped>
.metric-card {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.75rem 1rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.5rem;
  background-color: #f8fafc;
}

.metric-label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #475569;
}

.metric-value {
  font-size: 1.5rem;
  line-height: 1.2;
  color: #0f172a;
}

.metric-detail {
  font-size: 0.8125rem;
  color: #64748b;
}
</style>
