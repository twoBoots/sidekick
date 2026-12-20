---
layout: home

hero:
  name: '@twoboots/sidekick'
  text: Headless AI Sidekick for Vue 3.5+
  tagline: Shared Zod 4 tool contracts, A2UI v1.0 surfaces, deterministic 3-tier approvals, and optional Deepgram Flux voice.
  actions:
    - theme: brand
      text: Get Started
      link: /guide/getting-started
    - theme: alt
      text: Live Playground
      link: /playground/
      target: _self
    - theme: alt
      text: API Reference
      link: /api/core

features:
  - title: A2UI v1.0 Surfaces
    details: Stream updateComponents, RFC 6901 updateDataModel patches, and deleteSurface frames through your host component catalog. No raw HTML or eval.
  - title: Client Tools + WebMCP
    details: Define Zod 4 tool contracts once. Bind handlers to Vue component lifecycles with token-checked cleanup and optional WebMCP mirroring.
  - title: Dual Interaction Modes
    details: Run ephemeral Short Commands (sendCommand -> lastCommand) and persistent Conversations (sendMessage -> turns) on one SSE stream.
  - title: Deepgram Flux Voice
    details: Optional browser STT/TTS composable using ephemeral JWT ['token', jwt] subprotocols, PTT ForceEndTurn, and Live EagerEndOfTurn barge-in.
  - title: 3-Tier Approvals
    details: Classify tools as read, confirm, or explicit. Execute confirmed actions via POST /action instead of re-prompting the LLM.
  - title: Headless Vue 3.5+
    details: No built-in UI chrome or CSS. Wire your own command bar, drawer, approval cards, and catalog components.
---
