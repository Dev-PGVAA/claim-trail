## Summary

<!-- Describe what this PR changes and why. -->

## Type of Change

- [ ] Bug fix
- [ ] Feature
- [ ] Documentation / evaluation
- [ ] Refactor / chore

## Provenance & Quality Checklist

- [ ] `bun run check` passes (typecheck, core/web/evaluation tests, fixture & PROV-LD validation, Next.js build)
- [ ] `bun run evaluate` runs cleanly
- [ ] Verbatim UTF-16 quotation gate and `MISSING_EVIDENCE` fabrication guard remain intact
- [ ] No hardcoded model confidence percentages added to UI or exports
- [ ] EN and RU translations updated (if UI copy changed)
- [ ] SSRF safe-fetcher and `PUBLIC_DEMO_MODE=true` boundaries preserved (if server/API routes changed)
- [ ] Regression tests added or updated
