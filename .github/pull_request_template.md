## Summary
- What changed and why:

## Verification
- [ ] `bun run typecheck`
- [ ] `bun run test`
- [ ] `bun run test:evaluation`
- [ ] `bun run test:fixtures`
- [ ] `bun run build`

## Security & Provenance Checklist
- [ ] No real API keys (`GROQ_API_KEY`, `TAVILY_API_KEY`), secrets, or personal paths in code or tests
- [ ] Verbatim UTF-16 quote gate and `MISSING_EVIDENCE` fabrication guard preserved
- [ ] No synthetic model confidence percentages added to UI or exports
- [ ] SSRF safe-fetcher rules and `PUBLIC_DEMO_MODE=true` read-only isolation preserved
