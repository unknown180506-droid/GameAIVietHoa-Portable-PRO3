# Game AI Việt Hóa Portable PRO 1.3.6

## Fidelity & terminology guardrails
- Reordered the translation prompt around four non-negotiable priorities: source fidelity, complete per-ID coverage, natural Vietnamese and terminology consistency.
- Explicitly prohibits additions, omissions, summaries, unsupported inference and word-by-word rendering.
- Distinguishes Termbase mappings from exact-form Protected Names & Terms.
- Character names and aliases are automatically protected when they appear in source strings. Explicit Termbase source/target mappings override exact-form protection for intentional localization or transliteration.
- Added project-scoped Protected Terms editor, persistence, prompt injection, checkpoint signature and Translation Memory key participation.
- Added `PROTECTED_TERM_MISSING` and `PROTECTED_TERM_ADDED` QA findings.
- Strengthened glossary source-term matching to avoid partial Latin word matches; longest term mappings are listed first in prompts.

## Coverage and export audit
- Each processed file reports extracted source segments, translated segments, source-retained-on-failure segments and unprocessed segments.
- Missing, duplicate or unexpected model IDs continue to trigger retries; when retries fail, original source strings remain in output and are counted as failed.
- PO plural records remain unchanged, but are now explicitly counted and warned as unprocessed rather than silently skipped.
- Quality Report and SHA-256 manifest contain per-file coverage metrics.
- Export includes `_protected_terms.txt` plus updated project knowledge and QA report.

## Validation
- 106 offline smoke assertions pass; no real provider calls.
- JavaScript syntax and static HTML reference checks pass.
- Windows PowerShell, .NET EXE build and actual game-level linguistic quality remain unverified in this environment.

## Known limits
- Automated checks cannot prove complete semantic equivalence or guarantee naturalness. Human review and in-game testing remain required.
- PO plural translation is not implemented; records are preserved and reported.
- Independent second-model review, expert benchmark, OCR, preview and binary archive extractors remain future work.
