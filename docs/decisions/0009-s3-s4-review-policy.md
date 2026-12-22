# ADR 0009: S3/S4 local review readiness and publication gates

- Date: 2026-12-18
- Status: Owner-directed review policy for local S3/S4 readiness; this decision does not approve content, policy copy, promotion, publication, or release.

## Context

Local S3/S4 work needs review evidence without treating an AI review as human approval. The owner directed that English and Vietnamese content receive separate, independently assigned subagent reviews for local readiness, that Orca Browser be used for local UX review, and that VoiceOver work stop under the 2026-12-13 waiver.

## Decisions

1. For local S3/S4 content-review readiness, assign distinct subagents independently to the English and Vietnamese material. Record each assignment, scope, findings, and resolutions. These AI reviews may satisfy the local content-review readiness criterion only; do not report a review as complete until its record exists, and do not describe a subagent review as human review.
2. Human editorial and security review remains mandatory before promoting draft books or publishing/releasing content. Local subagent reviews do not authorize promotion or waive that gate. Keep draft books draft.
3. Independent subagent review may support local S4 policy-copy readiness. Before policy copy is published or released, require human editorial/security review and qualified human legal/policy-copy review, including resolution of owner-provided jurisdiction and controller details. No such review or approval is claimed by this decision.
4. Use Orca Browser for local UX review. Stop VoiceOver work under the owner's 2026-12-13 waiver. Record the waiver as a method limitation; claim no VoiceOver pass. Browser observations and automated Axe results are local evidence only and do not establish WCAG conformance.
5. Publication, deployment, production access, and overall release remain separate owner-gated steps. Local readiness evidence does not satisfy or waive them.

## Consequences

Update S3/S4 plans and evidence to separate local AI-review readiness from human publication gates. Keep reviewer records explicit about locale, method, scope, and findings; leave missing reviews open rather than implying completion.
