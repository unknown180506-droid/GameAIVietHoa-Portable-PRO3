# Game AI Việt Hóa Portable PRO 1.3.8

## Independent AI Reviewer & Evidence-Based QA

### Added
- Separate Reviewer provider/model/key/account controls. Reviewer configuration is not reused from the translation model; manual review does not require the translation provider API key.
- Optional reviewer execution after translation and manual review for up to 40 currently visible bilingual-editor rows.
- Reviewer inputs include source text, draft translation, content kind, speaker, recipient, line context, project knowledge, Termbase and Protected Terms.
- Per-ID reviewer verdicts: `PASS`, `NEEDS_REVISION` and `UNCERTAIN`; technical failure is `UNAVAILABLE` and is never converted to PASS.
- Review findings, suggested translations, provider/model identity, timestamp and evidence status are stored in the review record and exported report.
- Reviewer findings are categorized by fidelity, omission/addition, mistranslation, terminology, name preservation, grammar, naturalness and consistency.

### Safety and quality guardrails
- Reviewer must use a different provider or model from the primary translator. Paid reviewer calls require their own explicit cost confirmation.
- Reviewer is explicitly prohibited from editing output or approving a translation.
- Each reviewer issue must cite an exact excerpt that exists in the source or draft. Invalid/missing evidence, invalid IDs, duplicate IDs, malformed issue arrays or invalid verdicts trigger up to three attempts.
- If retries fail, reviewer status becomes `UNAVAILABLE`; the translation itself remains unchanged.
- Reviewer suggestions are advisory only. Suggestions that break placeholders, remove Protected Terms or violate approved Termbase mappings are discarded and reported.
- Editing a reviewed target invalidates the prior reviewer verdict (`STALE`) until it is reviewed again.
- Export reports reviewer coverage and findings, but does not present reviewer PASS as proof of correctness.

### Preserved behavior
- Source text remains authoritative. Reviewer output never replaces the source or translator output.
- Human editing, approval, Translation Memory promotion and applying the translation to output remain separate actions.
- API keys are not written to checkpoint, Translation Memory, logs, quality report or ZIP.

### Validation
- 133 offline smoke assertions pass in the supplied development environment.
- `node --check www/app.js` and `node --check tests/smoke.js` pass.
- No live model API calls are made by the smoke test suite.
- Windows PowerShell behavior, .NET self-contained build, EXE launch and live-provider behavior have not been verified here.
