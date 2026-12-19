<script setup lang="ts">
import { SIDEKICK_CORE_VERSION } from '@twoboots/sidekick-core';
import { SIDEKICK_VOICE_VERSION } from '@twoboots/sidekick-voice';
import { SIDEKICK_VUE_VERSION } from '@twoboots/sidekick-vue';
</script>

<template>
  <main>
    <h1>Sidekick Playground</h1>
    <p>
      core {{ SIDEKICK_CORE_VERSION }} · vue {{ SIDEKICK_VUE_VERSION }} · voice
      {{ SIDEKICK_VOICE_VERSION }}
    </p>
  </main>
</template>
