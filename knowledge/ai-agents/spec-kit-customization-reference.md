---
schema: knowledge-doc/v1
type: reference
topic: ai-agents
status: verified
applies-to: ["GitHub Spec Kit docs on the main branch at commit 09a20b1 (2026-12-08, after release v1.4.8)", "version notes from CHANGELOG.md of the same commit"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [spec-kit, spec-driven-development, presets, extensions, hooks, templates, constitution, customization]
---

# GitHub Spec Kit customization: presets, extensions, overrides and hooks

## Summary
**TL;DR:** Spec Kit has four ways to change it without forking: a project-local override (one file, one project), a preset (changes existing templates and commands, and can prepend, append, wrap or replace one section of them), an extension (adds new commands, templates, scripts, config and hooks before or after core commands), and a bundle (a pinned set of these). None of them manages extra project documents in `.specify/memory/`: Spec Kit keeps only `constitution.md` there, plus its provenance record `.constitution-template.json`.
**Use this when:** deciding how to add a step, a template or a rule to a Spec Kit project; choosing between a preset and an extension; checking which Spec Kit version supports a composition strategy; deciding where non-Spec-Kit project documents (glossary, ADRs) should live.
**Not this doc:** the Spec Kit lifecycle and artifact layers → `ai-agents/spec-driven-development-deep-dive.md`; how many tokens Spec Kit's files cost → `ai-agents/harness-lab/lab-notebook.md` E43.

## Scope
The customization mechanisms in Spec Kit's own documentation (`docs/how-to/customization.md`, `docs/presets/api.md`, `docs/presets/overview.md`, `docs/extensions/api.md`, `docs/extensions/overview.md`), read on the main branch on 2026-12-08, and the release in which each mechanism appeared, from `CHANGELOG.md`. Behaviour was read from the docs, not run.

## Catalog

### Building blocks and when the docs say to use them
| Goal (as worded in the docs) | Building block | Status |
|---|---|---|
| Add a new command, capability or process; integrate an external tool | Extension | ✅[^cust] |
| Change the format or terminology of specs, plans or tasks; enforce organizational or regulatory standards in existing templates | Preset | ✅[^cust] |
| Ship reusable domain templates | Presets for overrides; extensions for templates that accompany new commands | ✅[^cust] |
| A one-off template change in a single project | Project-local override in `.specify/templates/overrides/` | ✅[^cust] |
| A complete role-based setup in one operation | Bundle (`bundle.yml` pins extensions, presets, workflows and workflow steps) | ✅[^cust] |
| Automate a multi-step process | Workflow | ✅[^cust] |

### Resolution order for templates, commands and scripts
| Order | Layer | Where it lives | Status |
|---|---|---|---|
| 1 | Project-local override | `.specify/templates/overrides/<name>.md`; scripts in `.specify/templates/overrides/scripts/` | ✅[^cust] ✅[^papi] |
| 2 | Enabled presets, lower priority number first, then ID | `.specify/presets/<id>/` | ✅[^papi] |
| 3 | Enabled extensions, same ordering | `.specify/extensions/<id>/` | ✅[^papi] |
| 4 | Core defaults | `.specify/templates/` and packaged assets | ✅[^papi] |

- Templates are resolved when needed. Commands are materialized into the agent's command or skill folder when a preset or extension is installed; agents do not re-resolve the stack on each call ✅[^cust].
- Removing a component reconciles the surviving layers and restores their command output ✅[^cust] ✅[^papi].

### Preset composition strategies
| Strategy | Templates | Commands | Scripts | Effect | Since | Status |
|---|---|---|---|---|---|---|
| `replace` (default) | yes | yes | yes | The highest `replace` layer wins entirely | — | ✅[^papi] |
| `prepend`, `append` | yes | yes | no | Adds content before or after the lower layer, separated by a blank line | 0.8.0 | ✅[^papi] ✅[^chlog] |
| `wrap` | `{CORE_TEMPLATE}` | `{CORE_TEMPLATE}` | `$CORE_SCRIPT` | The placeholder is replaced by the lower layer's content | 0.8.0 | ✅[^papi] ✅[^chlog] |
| `replace-section` | yes | yes | no | Replaces the body of one Markdown heading named by `selector`; zero or several matches fail (`SECTION_NOT_FOUND`, `SECTION_AMBIGUOUS`) | 1.4.3, fixed in 1.4.6 | ✅[^papi] ✅[^chlog] |

- A preset declares each contribution in `preset.yml` under `provides.templates` with `type` (`template`, `command`, `script`), `name`, `file` and optional `strategy` ✅[^papi].
- Presets override templates and commands of the core **and of installed extensions** ✅[^cust].

### What an extension can declare (`extension.yml`, schema 1.0)
| Field | Holds | Limits | Status |
|---|---|---|---|
| `provides.commands` | New commands named `speckit.<extension-id>.<command>` | Must use its own namespace; collisions with other extensions or core command outputs are rejected | ✅[^eapi] |
| `provides.templates` | Templates by plain slug name | Always `replace`; a `strategy` key is a validation error (composition is preset-only) | ✅[^eapi] |
| `provides.scripts` | Scripts, with informational `runtimes` | Always `replace` | ✅[^eapi] |
| `provides.config` | Config files from a template | Live in `.specify/extensions/<id>/`; layers: defaults, project config, local overrides, `SPECKIT_<ID>_*` environment variables | ✅[^eapi] ✅[^eover] |
| `hooks` | A command to surface before or after a core command | See the hooks table | ✅[^eapi] |
| `events` | Coding-agent lifecycle events such as `session_start` | Translated to the installed agent's native event configuration | ✅[^eapi] |

### Hooks
| Fact | Detail | Status |
|---|---|---|
| Events | `before_`/`after_` each of: `specify`, `clarify`, `plan`, `tasks`, `implement`, `analyze`, `checklist`, `constitution`, `converge` | ✅[^eapi] |
| Registry | `.specify/extensions.yml`, `hooks` grouped by event | ✅[^eapi] |
| How a hook runs | The core command's prompt tells the agent to surface it: an optional hook is shown with its prompt and can be skipped; `optional: false` is emitted as an automatic hook with `EXECUTE_COMMAND` markers | ✅[^eapi] |
| Order | Command templates surface hooks in YAML order; `priority` is used only by the Python API | ✅[^eapi] |
| Conditions | Command templates do not evaluate `condition` and skip any hook that has one | ✅[^eapi] |
| `auto_execute_hooks` | Reserved; not consulted | ✅[^eapi] |

### The constitution and `.specify/memory/`
| Fact | Detail | Status |
|---|---|---|
| What Spec Kit keeps in `memory/` | `constitution.md`, plus `.constitution-template.json` (provenance) when a constitution is materialized | ✅[^papi] |
| Seeding | `init` seeds `constitution.md` once from the resolved `constitution-template` and keeps an existing one | ✅[^pover] |
| Preset changes | Installing presets does not rewrite the live constitution; the bundled `constitution-sync` preset opts into guarded updates that overwrite only an unchanged generated constitution | ✅[^pover] ✅[^papi] |
| Changing the template | `constitution-template` is a template like the others, so a preset can append or replace sections of it | ✅[^papi] |
| Other memory files | No mechanism (preset, extension or bundle) declares or manages other files in `.specify/memory/` | ✅[^papi] ✅[^eapi] |

## Lookup notes
- **Glossary and ADRs are not Spec Kit artifacts.** Spec Kit keeps terms in the `## Clarifications` section of each `spec.md` and per-feature decisions in `specs/<NNN>/research.md`; project-wide glossaries and ADRs come only from a team convention or a community extension (for example `adrkit`, listed in the community catalog ✅[^ccat]). Whether `init --force` or an integration upgrade touches unknown files in `.specify/memory/` is not stated in the docs.
- **A preset changes text the agent reads; it does not run anything.** Adding "read the glossary" to the `plan` command with `append` costs those tokens in every `plan` run and still depends on the agent following it.
- **Hooks are prompts, not code.** A mandatory hook is an instruction in the core command's text; a check that must always run belongs in a script or CI step.
- **Version gate:** `replace-section` needs 1.4.3 or later (1.4.6 for its line-ending fixes); `prepend`, `append` and `wrap` need 0.8.0 or later.

## Takeaways
- Use a preset to add a rule or a reading step to an existing Spec Kit command or template; use an extension only for a new command, its templates, config or a hook. [rule-candidate]
- Prefer `append` or `replace-section` over `replace` for core commands, so a Spec Kit upgrade still reaches the rest of the command. [rule-candidate]
- Keep project documents that Spec Kit does not know about (glossary, ADRs) out of `.specify/` unless a test shows upgrades leave them alone.

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [How to adapt Spec Kit to your way of working](https://github.com/github/spec-kit/blob/main/docs/how-to/customization.md) — GitHub, living (read at commit 09a20b1). Backs: building blocks, resolution order, command materialization. [^cust]
- [Preset API reference](https://github.com/github/spec-kit/blob/main/docs/presets/api.md) — GitHub, living (read at commit 09a20b1). Backs: manifest, file resolution, composition strategies, constitution lifecycle, installed state. [^papi]
- [Presets overview](https://github.com/github/spec-kit/blob/main/docs/presets/overview.md) — GitHub, living (read at commit 09a20b1). Backs: constitution seeding and `constitution-sync`. [^pover]
- [Extension API reference](https://github.com/github/spec-kit/blob/main/docs/extensions/api.md) — GitHub, living (read at commit 09a20b1). Backs: extension manifest, hooks, hook registry and execution limits. [^eapi]
- [Extensions overview](https://github.com/github/spec-kit/blob/main/docs/extensions/overview.md) — GitHub, living (read at commit 09a20b1). Backs: extension config files and layers. [^eover]
- [CHANGELOG.md](https://github.com/github/spec-kit/blob/main/CHANGELOG.md) — GitHub, living (read at commit 09a20b1). Backs: the release that added each strategy. [^chlog]
- [Community extension catalog](https://github.com/github/spec-kit/blob/main/extensions/catalog.community.json) — GitHub, living (read at commit 09a20b1). Backs: `adrkit` is a listed community extension. [^ccat]


## Related
- `ai-agents/spec-driven-development-deep-dive.md`
- `ai-agents/harness-lab/lab-notebook.md`
- `ai-agents/agent-skills-portability.md`
