# Wrapped Studio v1
Admin-only prototype: /admin/wrapped. No production deploy or publication is part of this branch.

- Existing official EvW logo and palette, existing team logo and color utilities.
- Season snapshot from finalized regular-season weekly matchups, validated for all 12 franchises. Current season cutoff uses finalized roster records. Historical editions currently use canonical names and current branding, not recovered historical brand files.
- One shared scene model for league and team prototypes.
- Edit captions/titles, reorder, remove/restore, reset templates, edit durations, preview manual navigation or autoplay. Local save and JSON backup only.
- React/CSS motion, no new dependencies or video rendering service. Browser playback and tests still need verification in the actual Next.js build.
- Next steps: server-side persistent drafts and versioned immutable published snapshots (including copied logo assets), public /wrapped/[season] experience and archive, share preview metadata, soundtrack licensing and playback, mobile/device QA, and release gate for complete seasons. Team publishing is deferred; team previews already supported.
