<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string;
    message: string;
    tone?: 'info' | 'success' | 'warning';
  }>(),
  {
    tone: 'info',
  },
);
</script>

<template>
  <div class="info-banner" :class="`tone-${tone}`" data-testid="info-banner">
    <strong class="banner-title">{{ title }}</strong>
    <p class="banner-message">{{ message }}</p>
  </div>
</template>

<style scoped>
.info-banner {
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  border-left: 4px solid #3b82f6;
  background-color: #eff6ff;
  color: #1e3a8a;
}

.tone-success {
  border-left-color: #16a34a;
  background-color: #f0fdf4;
  color: #14532d;
}

.tone-warning {
  border-left-color: #d97706;
  background-color: #fffbeb;
  color: #78350f;
}

.banner-title {
  display: block;
  font-size: 0.875rem;
  margin-bottom: 0.25rem;
}

.banner-message {
  margin: 0;
  font-size: 0.8125rem;
}
</style>
