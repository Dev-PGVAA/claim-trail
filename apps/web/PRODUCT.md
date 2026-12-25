# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is a researcher, student, journalist, or careful reader who needs to inspect how a public English or Russian factual claim relates to exact passages in public sources. They work locally, often moving between source lists, a provenance graph, article details, and exports.

## Product Purpose

Claim Trail turns one English or Russian factual claim into an auditable evidence workspace. The user can either search for sources or name one public article to inspect directly. Success means they can find an analysis later, open a specific graph by URL, understand which exact source fragments support or refute the claim, read a concise source summary, and see uncertainty without mistaking the product for a truth oracle.

## Positioning

The product's distinctive mechanism is an explicit, inspectable chain from public source to exact validated fragment to claim relation. A model response cannot become evidence unless its quote matches stored source text.

## Operating Context

The app is a local single-user web tool. The normal flow is: start analysis, confirm normalized wording, inspect progress, open a persisted result, switch between graph and table, inspect source details and summaries, correct a relation when needed, and export JSON or Markdown. Offline fixtures must remain usable without network or API keys.

## Capabilities and Constraints

- English or Russian factual claims, 20–500 characters.
- English and Russian interface languages; stored claim and source text are never silently translated.
- Optional direct-source mode accepts one public article URL and skips provider search without skipping safe fetching or evidence validation.
- PostgreSQL persistence with durable analysis and graph routes.
- Public web articles only; ordinary HTML is preferred and official machine-readable full text may be used when the publisher exposes it. No login, CAPTCHA, paywall, robots, private-network, or SSRF bypass.
- Exact-fragment citation gate for evidence relations.
- Tavily search and Groq structured classification are opt-in server providers.
- A concise model-generated article summary is supporting context, not evidence and not a truth verdict.
- No accounts, collaboration, analytics, or production hosting are currently part of the product.

## Brand Commitments

- Product name: Claim Trail.
- Voice: direct, precise, calm, and explicit about uncertainty.
- The user supplied AgroControl and News Section Dribbble shots as binding craft references for the redesign: operational density and dark agricultural control-room structure fused with editorial hierarchy and article-led reading.

## Evidence on Hand

- Fifteen version-controlled offline fixtures covering supported, refuted, mixed, insufficient, duplicate/derived, unavailable-primary, and sports-supplement states.
- Existing graph/table interaction, correction history, JSON/Markdown exports, PostgreSQL schema, and provider tests.
- No licensed proprietary font files, production usage metrics, testimonials, or external evaluation dataset may be fabricated.

## Product Principles

1. Every evidence claim must be inspectable back to exact source text.
2. Navigation and persisted URLs must make previous work recoverable.
3. Unknown and unavailable evidence stays visible instead of being guessed.
4. The graph must clarify relationships without becoming the only usable representation.
5. Model summaries provide orientation, never proof.

## Accessibility & Inclusion

Keyboard access, visible focus, semantic controls, a table equivalent for the graph, readable contrast, reduced motion, responsive layouts, and accurate Russian/English UI are required.
