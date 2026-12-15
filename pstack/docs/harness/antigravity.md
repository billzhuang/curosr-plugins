# pstack in Antigravity

pstack skills use Cursor names. In Google Antigravity (AGY), read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means the plugin folder that holds `skills/`, `agents/`, and `docs/`. If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects.

## Tools

| Cursor | Antigravity |
| --- | --- |
| `Task` | `invoke_subagent` with `Subagents: [{ TypeName, Role, Prompt, Model, Workspace }]`. |
| `AskQuestion` | `ask_question` with `questions: [{ question, options, is_multi_select }]`. When absent in headless `-p` CLI runs, ask in plain text. |
| Open a todolist, or copy steps into the todolist tool | Call `update_steps` (ordered checklist of 3–12 steps with `pending`, `in_progress`, `done`, `skipped`, `failed`) alongside `update_focus`. If `update_steps` is unavailable, keep the checklist in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | Call `lookup_skill` with `skill_name: "<name>"` (or read `<pstack>/skills/<name>/SKILL.md`) and follow it. Note: pstack's `/swarm` skill is named `pstack-swarm` (`/pstack-swarm` at `<pstack>/skills/pstack-swarm/SKILL.md`) in Antigravity because `/swarm` is Antigravity's built-in shared-board orchestrator. |
| `Grep`, `Glob` | Use the session's search/file tools or `run_command` with `rg`. |

## Subagent fields

| Cursor | Antigravity |
| --- | --- |
| `subagent_type: generalPurpose` | `TypeName: "self"` (full toolset clone of calling agent) or `TypeName: "research"` for read-only exploration. |
| `poteto-agent` | `TypeName: "poteto-agent"` (bundled in `agents/poteto-agent.md`; can also run as primary session agent via `agy --agent poteto-agent` or `/agents`). |
| `comment-sicko` | `TypeName: "comment-sicko"` (bundled subagent in `agents/comment-sicko.md`). |
| `readonly: true` | `TypeName: "research"` (sandboxed read-only built-in subagent). If `TypeName: "self"` is needed for MCP access, instruct `"do not edit files"` in `Prompt` and check `git status` afterward. |
| `readonly: false` | `TypeName: "self"`. It inherits the parent agent's tools and MCP servers. |
| `environment: "cloud"` | On local Antigravity App, CLI, or IDE: pass `Workspace: "branch"` (isolated Git worktree) or `Workspace: "share"`. On Antigravity Remote Agents (cloud VMs, where only `Workspace: "inherit"` is supported): pass `Workspace: "inherit"` and give each parallel writer its own output directory or create manual `git worktree` paths via `run_command`. |
| `environment: "local"` | `Workspace: "inherit"` (or omit `Workspace`). |
| `cloud_base_branch: <b>` | Tell the subagent in `Prompt` to `git checkout <b>` inside its isolated worktree first. |
| `run_in_background: true` | Omit. `invoke_subagent` runs asynchronously in the background by default and wakes your turn automatically when messages arrive (never poll `manage_subagents` in a loop). |
| `resume` | Call `send_message` with `Recipient: "<conversationId>"` from the earlier `invoke_subagent` return value. Idle Antigravity subagents auto-wake with full prior context preserved. |
| `file_attachments` | Pass absolute file paths in `Prompt` (for `browser` subagent `read_file` inspection, stage files under `<Artifact Directory Path>/browser_sandbox/references/<filename>`). |

## Models

| Cursor | Antigravity |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, `gemini-*`, `grok-*`, or `gpt-*` slugs | `invoke_subagent` `Model` accepts only Antigravity model tiers: `"inherit"` (default), `"pro"`, `"flash"`, or `"flash_lite"`. Never pass raw Cursor slugs (`claude-*`, `gemini-*`, `grok-*`, `gpt-*`) to `invoke_subagent`. Map `xhigh`/`high` roles to `"inherit"` (or `"pro"` when configured), `medium` to `"inherit"` (or `"flash"`), and `low` to `"flash"` or `"flash_lite"`. For multi-vendor panels (`/arena`, `/interrogate`), either run parallel `"inherit"`/`"pro"` subagents with distinct adversarial lenses (and note when Phase C skips the cross-vendor check), or recommend Antigravity's native `/swarm` (whose `swarm` tool supports pinning workers to specific models such as Claude Opus 5.5 vs Gemini 4 Neon) or `/boost`. |
| `auto` or `inherit-parent` | Pass `Model: "inherit"` (or omit `Model`) on `invoke_subagent`. |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | `~/.gemini/config/rules/pstack-models.md` (global) or `.agents/rules/pstack-models.md` (workspace) with frontmatter `trigger: always_on`. Antigravity injects `always_on` rules into every session; if not in context, read the file. If the file or role line is missing, use `"inherit"`. |
| A role value (`inherit`, `pro`, `flash`, `flash_lite`, `inherit-parent`, or `auto`) | Pass that tier as `Model` on `invoke_subagent` (`inherit-parent` and `auto` both map to `"inherit"`). |

## setup-pstack

Antigravity loads `.md` rules with `trigger: always_on` from `~/.gemini/config/rules/` (and `.agents/rules/`), so `setup-pstack` writes its rule there. Follow its steps with these changes:

- Detect. The valid `invoke_subagent` `Model` tiers are `inherit`, `pro`, `flash`, and `flash_lite` (plus aliases `inherit-parent` and `auto`, which map to `inherit`).
- Defaults. Map `xhigh` and `high` defaults (`claude-opus-5-5-xhigh-fast`, `claude-opus-5-5-high-fast`, `claude-fable-5-2-high`, `gemini-4-neon-xhigh`) to `inherit` (or `pro` if the user wants subagents pinned to the `pro` tier regardless of parent model). Under `medium` budget, offer `flash` for high-fan-out roles (`swarm workers`); under `small` budget, offer `flash` or `flash_lite`. Keep 3 entries in panel lists (`arena runners`, `interrogate reviewers`) so panel fan-out count is preserved.
- Write. Write `~/.gemini/config/rules/pstack-models.md` (or `.agents/rules/pstack-models.md` on Remote Agents when the user wants it persisted in the repo) with YAML frontmatter (`trigger: always_on` and `description: pstack per-role model tier choices`), followed by the comment lines, `# defaults: 3`, `# budget`, and one line per role from step 5. Overwrite the whole file. Never put role lines in `AGENTS.md` or `GEMINI.md`.

## Paths

| Cursor | Antigravity |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.agents/skills/` (workspace) and `~/.gemini/config/skills/` (global). When a skill delegates authoring to `create-skill`, use Antigravity's `agy-customizations` skill, `/learn`, or the `save_skill` tool. |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.gemini/config/plugins/pstack/` (global install) or `.agents/plugins/pstack/` (workspace install), with manifest `plugin.json` (or `.antigravity-plugin/plugin.json`). |
| `.cursor/rules/*.mdc`, always-applied rules | `.agents/rules/*.md` or `AGENTS.md` / `GEMINI.md` (workspace) and `~/.gemini/config/rules/*.md` (global) with `trigger: always_on`. Antigravity ignores `.mdc` files. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when that file exists locally. The plugin bundles `skills/`, `agents/`, `docs/guide/`, `docs/harness/antigravity.md`, `assets/logo.png`, and `README.md`. Read the local copy instead of fetching GitHub. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `<appDataDir>/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` (and `transcript_full.jsonl`), such as `~/.gemini/jetski/brain/...` or `~/.gemini/antigravity/...`. Read only conversations belonging to the current workspace. |

## Cursor-only features

Antigravity has no Cursor Automations, Bugbot trigger service, Cursor cloud agent dashboard, or Cursor built-in PR tool. When a step requires one, put one line in your reply, `Skipped in Antigravity: <step>. <reason>.`, then continue to the next step without stopping or retrying. When a later step needs an output from the skipped step, leave a named placeholder.

| Cursor | Antigravity |
| --- | --- |
| Cursor Automations: routines (`benny`), `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line (when the user explicitly wants scheduled recurring runs, point them to Antigravity's `/schedule` or `/automation`). |
| Bugbot | Existing Bugbot or bot comments on a GitHub PR are ordinary review threads—triage them with `gh` CLI as the step specifies. Skip steps that start, wait for, or configure Bugbot when the PR has no Bugbot check or comment. |
| Cursor cloud agents | Map `environment: "cloud"` as in Subagent fields. Skip steps that inspect Cursor's cloud agent dashboard or machine metadata. |
| A built-in PR tool | Use `gh` CLI (`gh pr create`, `gh pr view`, `gh api`), as the step gives. That is not a skip, so write no skip line. |
| `cursor-team-kit` companions (`control-ui`, `control-cli`, `/deslop`, `/loop`) | Use Antigravity's `browser` subagent for `control-ui`, `run_command` + `manage_task` for `control-cli`, `unslop` + `no-comments` for `/deslop`, and `/goal` for `/loop`. |
