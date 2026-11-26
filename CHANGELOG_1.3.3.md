# Game AI Việt Hóa Portable PRO 1.3.3

## Context Intelligence
- Project-scoped story overview and active-scene context.
- Structured character profiles including confirmed identity details, role, self-reference and speaking style.
- Directed speaker-to-listener address rules.
- Project profiles stored separately in local browser storage; default settings are used only when a project profile is absent.
- CSV row metadata can include `speaker`, `recipient`, `context`, and `content_kind`.

## Semantic-risk QA
- Numeric and percentage token comparison.
- Possible negation/affirmation change warnings.
- Glossary application warnings.
- Unchanged-source, unusual-length and dialogue punctuation warnings.
- Quality Report stores source and target excerpts, finding code, severity, file and item ID.
- Major/Critical findings require an explicit export confirmation and retain `NEEDS_EDITOR_REVIEW` status.

## Safety / limitations
- These checks are deterministic heuristics, not a semantic proof or substitute for human review.
- Character matching is not inferred from generic RPG Maker JSON; explicit CSV speaker metadata is used when supplied.
- No independent reviewer model, per-sentence approval editor, OCR or binary engine extractor is included in this release.
- This source/build ZIP does not contain a compiled Windows executable.

## Verification
- `node --check www/app.js`
- `node tests/smoke.js` — 61 offline assertions; no API requests.
