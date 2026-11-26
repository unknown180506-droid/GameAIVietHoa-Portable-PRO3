# Game AI Việt Hóa Portable PRO 1.3.4

## Bilingual Editor
- Side-by-side source, context and editable Vietnamese target.
- Search/filter by file, status, source, target, character and item ID.
- Per-sentence save draft, approve and reject workflow.
- Bulk save/approve visible page (40 rows per page).
- Approved edits can be applied by rerunning the original source processor.

## Persistent Translation Memory
- IndexedDB store upgraded safely from database version 1 to 2.
- Project-scoped records include source, context, speaker, recipient, content kind, language pair, mode, terminology and character knowledge identity.
- Provider/model-independent key so approved entries can be reused after changing AI model.
- Draft edits never become automatic translations; only `approvedTarget` is eligible.
- Previous approved target is retained while a new draft is reviewed.
- JSON backup/restore validates schema and exact project ID.
- `_translation_memory.json` is included in project export.

## Reliability
- Translation rows are stored in file checkpoints and restored into the editor after restart.
- Reprocessing reuses stored per-session translations and approved TM entries.
- CSV rows with populated Vietnamese target can be updated only when a matching approved TM entry exists.
- Translation output still passes the original JSON/XML/CSV/PO structural validators.

## Limitations
- This release does not implement independent second-model review.
- User approval is not an automatic proof of correctness.
- Native binary extraction, OCR and runtime text-overflow preview remain future work.
- Project-scoped TM currently follows the existing fingerprint-based project ID; changed file layouts can produce a new project namespace.
- Windows EXE must be built and tested on Windows; this package is Source + Build.
