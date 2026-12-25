# Design QA — Evidence Desk

- Source visual truth: `artifacts/design-audit/evidence-desk-concept.png`
- Final implementation: `artifacts/design-audit/14-evidence-desk-desktop-final.png`
- Responsive implementation: `artifacts/design-audit/19-evidence-desk-mobile-chain-final.png`
- Viewport: desktop `1440 × 1024` CSS px; mobile `390 × 844` CSS px
- Pixel dimensions: source `1440 × 1024`; desktop implementation `1440 × 1024`; mobile implementation `390 × 844`
- Density normalization: 1:1 pixel comparison at desktop; source and desktop implementation share the same crop and pixel dimensions
- State: `/`, Russian UI, default landing state

## Full-view comparison evidence

- `artifacts/design-audit/15-qa-full-approved.png` places the source and final browser render side by side at identical `1440 × 1024` dimensions.
- The implementation preserves the selected composition: slim masthead, asymmetric claim column, open paper ledger, sequential evidence trace, folio tab, rare chartreuse action, cobalt exact-fragment marks, and oxblood refutation mark.
- The implementation intentionally uses live semantic content rather than rasterizing the mock. The persistent navigation, CTA, language switch, evidence labels, and route stages remain interactive/readable UI.

## Focused region comparison evidence

- Hero/type: `artifacts/design-audit/16-qa-hero-approved.png`
- Evidence ledger: `artifacts/design-audit/17-qa-ledger-approved.png`
- Fonts and typography: self-hosted Source Serif 4 and IBM Plex Sans reproduce the editorial/operational split; headline wrapping, quotation hierarchy, small technical labels, and optical weights remain close to the target with a calmer news cadence.
- Typography follow-up: the initially selected Newsreader was replaced with self-hosted Source Serif 4 after in-browser review showed an overly literary, oversized feel. The final scale is closer to BBC's Reith-led news hierarchy while using an open font with Cyrillic support; IBM Plex Sans remains the operational register.
- Spacing and layout rhythm: the left thesis and right ledger keep the target proportions, hairline rules, open surfaces, and measured vertical sequence. No desktop or mobile horizontal overflow remains.
- Colors and tokens: warm paper, carbon ink, cobalt source/quote marks, oxblood relation, and rare chartreuse CTA match the selected direction without gradients or glass effects.
- Image quality: the generated 2048px archival paper texture is sharp, low contrast, and used as a real material asset. The Phosphor navigation icons replace the prior handcrafted inline SVGs. No visible mock asset is substituted with placeholder art.
- Copy and content: the real Russian product thesis, NASA source, literal quotation, claim, relation, benchmark version, case count, and SHA-256 label are preserved. No claims, metrics, or features were invented.

## Comparison history

### Pass 1 — blocked

- P2: the oxblood relation stamp overflowed into its explanation on desktop.
- P2: mobile showed only thesis/metadata before the evidence mechanism.
- Fixes: bounded the stamp width/type scale and moved the evidence snapshot into the mobile first viewport by removing tertiary hero facts at the compact breakpoint.
- Evidence: `artifacts/design-audit/02-evidence-desk-desktop-pass1.png` and `artifacts/design-audit/03-evidence-desk-mobile-pass1.png` before; `artifacts/design-audit/05-evidence-desk-mobile-final.png` after.

### Pass 2 — blocked

- P2: the desktop headline wrapped more narrowly than the source and the inherited global blockquote surface produced an unintended tinted quote panel.
- Fixes: rebalanced the hero tracks, matched the source headline measure, and explicitly restored the quotation to open paper with cobalt underlines.
- Evidence: `artifacts/design-audit/10-qa-full-final.png` before; `artifacts/design-audit/15-qa-full-approved.png`, `artifacts/design-audit/16-qa-hero-approved.png`, and `artifacts/design-audit/17-qa-ledger-approved.png` after.

### Final pass

- No actionable P0/P1/P2 differences remain.
- The independent finish review requested a stronger above-the-fold explanation on mobile. The final capture adds a compact semantic chain — source → exact quote → claim → refutes — while keeping the real NASA source record visible; the reviewer marked the material fix resolved and returned `ship`.
- Evidence: `artifacts/design-audit/18-evidence-desk-mobile-review-fix.png` before the semantic chain; `artifacts/design-audit/19-evidence-desk-mobile-chain-final.png` after.
- Final typography evidence: `artifacts/design-audit/21-bbc-rhythm-desktop.png` and `artifacts/design-audit/22-bbc-rhythm-mobile.png`; desktop display reduced from 83.52px to 67.68px, mobile display is 42.12px, and mobile horizontal overflow remains `0px`.
- Acceptable adaptation: the live folio tab is simpler than the generated mock's die-cut shape so it remains robust across responsive layouts; it preserves the same metadata role and material.
- P3: source mock uses blue quotation brackets while the live build uses exact-fragment underlines. The underlines are clearer at mobile widths and preserve the same visual meaning.

## Browser verification

- Primary CTA navigates from `/` to `/analyze` and browser back returns to `/`.
- RU → EN changes the landing thesis to the English version; EN → RU restores Russian.
- Desktop and mobile page overflow: `0px`.
- Console warnings/errors: none.
- Primary navigation, CTA, language controls, and NASA evidence route are visible and enabled.

## Implementation checklist

- [x] Selected visual target resolved to the first displayed ideation result.
- [x] Desktop first viewport recreated as live responsive UI.
- [x] Mobile composition exposes the evidence mechanism in the first viewport.
- [x] Fonts, icons, paper asset, interaction states, and reduced motion implemented.
- [x] Primary path, localization, overflow, and console verified.
- [x] Independent Impeccable finish review disposition: `ship`; material fixes: resolved.

final result: passed
