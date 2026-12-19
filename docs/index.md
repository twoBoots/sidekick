---
layout: home

hero:
  name: '@twoboots/sidekick'
  text: Headless AI Sidekick for Vue 3.5+
  tagline: Typed Zod 4 tool contracts, A2UI v1.0 declarative surfaces, 3-tier deterministic approvals, and optional Deepgram Flux voice.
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
  - title: A2UI v1.0 Declarative Surfaces
    details: Stream updateComponents, RFC 6901 updateDataModel patches, and deleteSurface frames rendered strictly through your host component catalog.
  - title: Client Tools + WebMCP Mirroring
    details: Define shared Zod 4 tool contracts once, bind them to Vue component lifecycles with identity-safe cleanup, and progressively mirror to WebMCP.
  - title: Dual Interaction Modes
    details: Drive ephemeral Short Commands (sendCommand -> lastCommand) and persistent Conversations (sendMessage -> turns) over one unified SSE protocol.
  - title: Deepgram Flux Voice
    details: Optional browser STT/TTS composable with ephemeral JWT ['token', jwt] subprotocol handshakes, PTT ForceEndTurn, and Live EagerEndOfTurn barge-in.
  - title: 3-Tier Deterministic Approvals
    details: Classify tools as read, confirm, or explicit and execute confirmation cards deterministically via POST /action without re-prompting the LLM.
  - title: Headless Vue 3.5+ Architecture
    details: Zero built-in UI chrome or CSS lock-in—compose your own command bar, drawer, approval cards, and catalog components with full TypeScript safety.
---
