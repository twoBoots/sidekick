# Spec Delta: Interactive Playground (`apps/playground`)

## Requirements

### + Requirement: End-to-End Framework Demonstration
+ The system SHALL provide a domain-agnostic Vue 3 + Vite interactive playground (task board and workspace navigation) with a mock SSE agent demonstrating Short Commands, Long-Lived Conversations, app-shell and view-scoped `useSidekickTool` controls, `SidekickSurface.vue` catalog rendering, 3-tier approval cards, cache invalidation, and an optional voice mode toggle.

#### Scenario: Running the playground with the mock SSE agent
+ GIVEN a developer opens `apps/playground` in a browser
+ WHEN they issue a Short Command or Long-Lived Conversation prompt
+ THEN the mock SSE agent exercises live `useSidekickTool` controls, renders A2UI cards through the host catalog, and demonstrates deterministic `confirm` and `explicit` approval flows.
