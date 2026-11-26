# Translation QA rules — current policy 1.3.8

The local QA module introduced in 1.3.3 produces review findings. It is intentionally conservative and must not be presented as a final correctness score.

| Code | What is checked | Severity | Interpretation |
|---|---|---:|---|
| `NUMERIC_MISMATCH` | Numeric values and percent tokens, preserving order | Major | Possible number/quantity change; can be false positive when number words or locale formats are used |
| `NEGATION_MISMATCH` | Heuristic markers for negation in English/Japanese vs Vietnamese | Major | Possible inversion of meaning; requires contextual review |
| `TERM_INCONSISTENCY` | Source contains a glossary term but target does not contain its preferred target term | Major | Possible glossary violation; morphology/inflection can cause false positive |
| `POSSIBLY_UNTRANSLATED` | Target is identical to source | Minor | May be a proper noun or intentionally retained term |
| `LENGTH_OUTLIER` | Short source has unusually long target | Minor | Possible explanation/addition; not necessarily wrong |
| `PUNCTUATION_REVIEW` | Dialogue source ends with sentence punctuation but target does not | Minor | Review rhythm and punctuation |
| `PROTECTED_TERM_MISSING` | Source contains a protected name/term but target does not preserve the exact form | Major | Possible renamed character or altered technical term |
| `PROTECTED_TERM_ADDED` | Target contains a protected name/term absent from source | Major | Possible unsupported insertion or inference |

Major/Critical findings are shown before export. The user may export only after explicit confirmation, but the Quality Report remains `NEEDS_EDITOR_REVIEW`. No automated check can verify full narrative intent, characterization, humor, cultural references or plot continuity with certainty.

## Human review and Translation Memory in 1.3.5

- `draft`: AI output or an edited proposal; never auto-reused as canonical translation.
- `approved`: user-approved target; eligible for project-scoped Translation Memory reuse.
- `rejected`: proposal declined; an earlier `approvedTarget`, if any, remains available.
- When a new draft differs from an already approved target, the prior approved value is retained until the new value is explicitly approved.
- Placeholder validation runs before saving or approving an edited target when token protection is enabled.
- Major/Critical heuristic warnings require an explicit confirmation before approval.
- Exported reports should still distinguish structural checks from human review.


## Fidelity & terminology guardrails in 1.3.6

- The source string is authoritative. Context notes, character facts and scene summaries may disambiguate meaning but cannot authorize adding facts absent from the source.
- Every extracted ID is a separate translation unit. The batch parser requires exactly one non-empty translation per expected ID; missing, duplicate or unexpected IDs trigger retry. If all retries fail, the original source string is retained and counted as failed instead of being silently dropped.
- The system prompt explicitly prioritizes source fidelity, full coverage, natural Vietnamese grammar and terminology consistency. It prohibits word-by-word rendering while allowing syntax restructuring only where meaning remains unchanged.
- Termbase format remains `source term = approved Vietnamese term`. Latin terms use token boundaries during QA to reduce substring false positives; Japanese terms are matched by substring because Japanese text commonly has no whitespace boundaries.
- Protected Terms are a separate newline-delimited list. Character names and aliases are also protected automatically. Exact spelling must remain if the term appears in the source, and QA flags insertion when a protected name appears only in the target.
- Protected Terms participate in project configuration signatures and Translation Memory keys, so changing the protected list invalidates incompatible checkpoints and memory reuse.
- Each processed file records source segment count, translated segment count, source-retained-on-failure count and unprocessed segment count. These are coverage indicators, not semantic correctness scores.
- PO plural entries are preserved unchanged and reported as unprocessed until plural-form translation is implemented. They are not silently treated as translated.

## Limits

Heuristic checks cannot establish that every proposition, implication, joke, speaker intention or plot detail is correct. A term-preservation warning can also be a false positive when a project intentionally permits declension, transliteration or localized spelling; use Termbase for approved transformations. A Termbase source or target entry takes precedence over automatic exact-form protection; use Protected Terms only for forms that must remain exact. Human review against the source remains required for publication-quality localization.


## Independent AI Reviewer in 1.3.8

The reviewer is optional and uses its own provider/model/API key/account configuration. It must not use the exact same provider and model ID as the translation engine. Manual reviewer requests use the reviewer credential only and do not require the translator API key. Prefer a different model family or provider where practical; different IDs do not prove independent training data or reasoning.

The reviewer is a second opinion only. It must not edit source/output, approve a row, promote a translation into canonical Translation Memory, or bypass the human approval flow. Automatic review can run after translation; manual review is limited to the currently visible editor page (up to 40 rows per invocation).

| Reviewer status | Meaning | Export interpretation |
|---|---|---|
| `pass` | No concrete issue was found by the reviewer | Not proof of correctness |
| `needs_review` | One or more issues or suggestions need human inspection | `NEEDS_EDITOR_REVIEW` |
| `uncertain` | The source/context does not support a confident conclusion | `NEEDS_EDITOR_REVIEW` |
| `unavailable` | API/configuration/format/evidence validation failed after retries | Not reviewed; never PASS |
| `stale` | The target changed after the reviewer inspected it | Must be reviewed again |

Reviewer issue evidence must include at least one exact excerpt present in the source or draft. Missing IDs, unexpected/duplicate IDs, invalid verdicts, invalid issue arrays or non-matching evidence trigger up to three attempts. If validation still fails, each affected ID is marked `unavailable`. Literal evidence matching does not prove the reviewer explanation is logically correct.

Only `NEEDS_REVISION` may include a suggested translation; `PASS` and `UNCERTAIN` must leave that field empty. Suggested translations are untrusted proposals. They are discarded if they break protected placeholders, alter the exact spelling of a protected name/term present in the source, insert a protected name/term absent from the source, or fail to apply an explicitly approved Termbase mapping. Suggestions are never applied automatically. A user may consider a suggestion, edit it, run QA again and then approve it.

A different reviewer model may catch errors missed by the translator, but can also share blind spots or produce false positives. Human source comparison remains required, especially for Japanese ellipsis, implicit subjects, honorifics, culturally specific references, plot-critical dialogue and technical terminology.
