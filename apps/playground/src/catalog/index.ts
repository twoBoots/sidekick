import type { Component } from 'vue';
import InfoBanner from './InfoBanner.vue';
import MetricCard from './MetricCard.vue';
import StackLayout from './StackLayout.vue';

/**
 * Host-supplied A2UI v1.0 component catalog passed into `SidekickSurface.vue`.
 */
export const playgroundCatalog: Record<string, Component> = {
  MetricCard,
  InfoBanner,
  StackLayout,
};

export { InfoBanner, MetricCard, StackLayout };
