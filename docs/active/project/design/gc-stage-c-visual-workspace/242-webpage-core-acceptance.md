# Existing Webpage Core Acceptance

Owner: Codex. Stage C / H-PREVIEW-CORE, same active delivery goal.
This document is preparation, not live admission, a Provider health claim or PASS.
Do not reopen disposed C5 or spend another media operation to test webpages.

## Existing Product Boundary

Ordinary Chat uses SettingsStore.resolve_chat_provider and LLMDirectProvider.
Its existing get_provider(include_secret=True) resolves the selected native
reference. Legacy references retain that purpose; they are not upgraded to
verified concept-graph grants. Do not import graph-only generation prerequisites
into this path. If the selected reference is a generation, preserve its actual
matching generation and require the existing verified_configuration owner.

## Minimum Owned Configuration

Extend the existing visible-session metadata helper with a separate Chat entry.
Read original settings/provider columns in a read-only SQLite transaction.
Never construct SettingsStore on the source. Only test whether plaintext api_key
is empty, never select its contents. Preserve the selected provider, model,
endpoint, type and native reference. Copy no other provider, user content or
credential value; a matching generation is copied only when one actually exists.

Create one exclusive database below a fresh canonical 0700 owned root. Initialize
its schema with the production SettingsStore using a secret boundary that throws
on get/set/delete. Insert selected metadata transactionally and select the same
llm_direct configuration using patch_settings; disable tools and Agent. Confirm
production settings resolution and model membership without resolving a key.
On failure remove only the exact newly created database. Never call credential
retirement/deletion or mutate the original persistent configuration.

## Verification And Operation

Focused checks cover source unchanged, no vault access, selected-only copy,
legacy purpose preserved, verified generation and drift rejection, invalid
selection/plaintext/nonempty target rejection, and real configuration resolution.
Independent noncontributor reviews the final implementation and actual operation
envelope before live work. No full Runtime regression for this harness-only delta.

Freeze public Bilibili page/article, news and technical-document samples. Use the
existing capture/submit/summary/question handlers, not a mock Provider script.
At most one summary and one factual question per three text samples: six paid
HTTP attempts maximum, no probe, retries, mindmap, model/key change or Agent.
First actual failure/429 stops that paid lane; extraction, page isolation and
failure UI checks may still proceed without paid requests. A local fallback is
reported as fallback, never model success. Exact samples, root, operation id,
actual request accounting, deadline and cleanup must be reviewed before launch.

## Delivery Order

No current media preview: C5 A failed source qualification, B not entered; root
disposed. The actual underlying cause remains UNKNOWN. Webpage acceptance is
independent progress, not a substitute for the unfinished sequential video goal.
Formal six-source acceptance, graph/layout and Stage C exit remain open.
