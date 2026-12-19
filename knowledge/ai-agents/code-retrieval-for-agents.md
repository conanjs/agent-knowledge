---
schema: knowledge-doc/v1
type: concept
topic: ai-agents
status: verified
applies-to: ["Claude Code 2.1.337 (docs read 2026-12-08)", "Codex CLI prompt at tag rust-v0.174.0", "GitHub Copilot and VS Code docs read 2026-12-08", "Cursor blog 2025-11-06; Grok Build docs served at Cursor's docs URLs, updated 2026-11-23", "lab: Python 3.13.7 on macOS, 2026-12-08"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [hidden-files, retrieval, rag, embeddings, semantic-search, agentic-search, grep, ripgrep, codebase-indexing, ast, codemod, lsp, refactoring, cursorrules]
ranked-sources: true
---

# How coding agents find and change code: indexes, agentic search and codemods

## Summary
**TL;DR:** A coding agent finds code in one of two ways: it queries an index built ahead of time (embeddings and semantic search, a form of retrieval-augmented generation, RAG), or it searches the files itself in a loop with `grep`, file-name patterns and reads ("agentic search"). Claude Code and Codex document the second ✅[^ant-ctx] ✅[^codex-prompt]; GitHub Copilot uses both ✅[^gh-index] ✅[^vs-ws], and Cursor measured that adding semantic search to grep helped, most on large codebases ✅[^cursor-sem]. To change code across many files, tools that parse the code (abstract syntax tree, AST, codemods, and language-server rename) touch only real references, where a text replace also hits strings, comments and module paths ✅[^lab].
**Use this when:** choosing or configuring how an agent locates code in a large repository; deciding whether to build an embedding index; asking an agent to rename or migrate an API across a codebase.
**Not this doc:** the general select/compress/isolate moves and why wrong chunks become distractors → `ai-agents/context-engineering-deep-dive.md` §5; third-party retrieval tools such as Serena and code-review-graph → `ai-agents/token-saving-tools.md`; what each agent loads before any search → `ai-agents/session-start-context-by-agent.md`.

## Problem
A repository is far larger than a model's context window, so an agent must pick which files to read, and every wrong pick costs tokens and attention. An embedding index answers questions by meaning ("where do we handle authentication?") but must be built and kept in sync with changing code ✅[^cursor-sem] ✅[^ant-ctx]. Plain `grep` needs no index but only finds the exact words the agent thinks of. When the agent then edits, a text replace cannot tell a function name from the same word in a string, a comment or an import path: in the lab below, a whole-word rename changed 10 places where 4 were right, and the program stopped importing ✅[^lab].

## Mental model
**Analogy:** finding a book in a library. An index is the card catalogue: quick and searchable by subject, but only as current as the last time someone updated the cards. Agentic search is walking the shelves and reading spines with a list of exact titles: always current, but you must know the words. A codemod is a proof-reader who knows grammar: told to rename a character, they change the name where it is the character, not where the same word is an ordinary noun.

**Artifact:** one question, answered both ways inside VS Code's Copilot tool set ✅[^vs-ws]:

| Question: "where is the cart total rounded?" | Tool | Needs an index |
|---|---|---|
| `#codebase where is the cart total rounded?` | Semantic search: matches meaning, not only keywords | Yes, a workspace index |
| `grep -rn "round(" src/cart` | Grep: exact text or regular expression | No |
| Find usages of `total` | Usages: references, implementations and definition | No (language service) |

## How it works

### Retrieval-augmented generation (RAG)
Lewis et al. (2020) introduced RAG models as a generator whose extra, non-parametric memory is "a dense vector index of Wikipedia, accessed with a pre-trained neural retriever" ✅[^rag]. For code, the same shape means: split files into chunks, embed each chunk as a vector, and at question time put the nearest chunks into the prompt. Cursor describes training its own embedding model on agent sessions and building indexing pipelines for this ✅[^cursor-sem].

### Agentic search: what Claude Code and Codex document
- **Claude Code, hybrid:** Anthropic says Claude Code drops `CLAUDE.md` files into context up front, while "primitives like glob and grep allow it to navigate its environment and retrieve files just-in-time, effectively bypassing the issues of stale indexing and complex syntax trees" ✅[^ant-ctx].
- **Claude Code, the tools:** the Grep tool is built on ripgrep and uses ripgrep's regular-expression syntax ✅[^cc-tools]. On macOS, Linux and WSL (Windows Subsystem for Linux) the Glob and Grep tools are left out of the default tool set and Claude searches with `find` and `grep` through Bash, which run embedded versions of bfs and ugrep; those searches reach hooks and permission rules as Bash calls ✅[^cc-tools]. In a Claude Code 2.1.337 Bash session on macOS, `grep` and `find` were indeed shell functions, and `rg` ran the Claude Code binary itself ✅[^lab].
- **Claude Code, code intelligence:** with code intelligence plugins it can "jump to definitions, find references" and see type errors after edits ✅[^cc-how].
- **Codex:** its system prompt tells the model: "When searching for text or files, prefer using `rg` or `rg --files` respectively because `rg` is much faster than alternatives like `grep`" ✅[^codex-prompt]. No index is mentioned.

### Index-based search: what Copilot documents
- GitHub indexes a repository automatically when Copilot Chat starts a conversation with that repository as context; first indexing "can take up to 60 seconds for a large repository" ✅[^gh-index].
- The Copilot cloud agent "uses semantic code search to find relevant code based on meaning, rather than relying solely on exact text matches with tools like grep" ✅[^gh-index].
- In VS Code, Copilot agents run several search and read tools and follow up "until it has a good understanding of the problem"; semantic search needs an index, grep works without one, and "an index helps find relevant snippets; it doesn't put the entire workspace into each model request" ✅[^vs-ws]. For a folder with no GitHub or Azure DevOps index, "external ingest" uploads indexable files to GitHub so they become searchable, if policy allows ✅[^vs-ws].

### Cursor, and the Grok Build pages now at Cursor's docs URLs
- **Cursor, 2025-11-06:** semantic search on top of grep gave on average 12.5% higher accuracy in answering questions (6.5%–23.5% by model); in an online A/B test, agent code retention rose 0.3%, and 2.6% on codebases of 1,000 files or more; without semantic search, dissatisfied follow-up requests rose 2.2% ✅[^cursor-sem]. Cursor's conclusion: "the combination of these two leads to the best outcomes" ✅[^cursor-sem].
- **Docs as served on 2026-12-08:** `cursor.com/docs/context/codebase-indexing` redirects (HTTP 308) to a "Grok Build" search page, last updated 2026-11-23 ✅[^grok-search]. That page says the product's Instant Grep builds and queries its index on the user's machine, and that Grok Build "does not store embeddings of your codebase for search" ✅[^grok-search].

### What research found about localisation
1. **Search output shaped for a model.** SWE-agent's search commands summarise results and return at most 50 per query; beyond that they ask for a more specific query ✅[^swe-agent]. Given many results, agents "tend to look through every match exhaustively", which can use up the budget or context and do worse than no search tool at all ✅[^swe-agent].
2. **Coarse to fine.** Agentless narrows a bug "first … to specific files, then to relevant classes or functions, and finally to fine-grained edit locations", and adds embedding retrieval to the files the model picked ✅[^agentless]. With that fixed pipeline it reached 32.00% on SWE-bench Lite at a cost of $0.70, the best open-source result at the time ✅[^agentless].
3. **Dense versus lexical is query-dependent.** A 2026 code-search study found that expanding queries with model-written identifiers ("generate-then-grep") let BM25, a keyword ranking, match dense retrieval in every Python pool, and that "no method we tried predicts which retriever will win on a given query" ✅[^emb-grep].

### Changing code by structure: codemods, AST tools and the language server
Four actors take part when an agent renames a function across a repository:
- **Agent** — its job: decide the change, via a tool call.
- **Parser** — its job: turn each file into a syntax tree, via a language's grammar (Python's `ast`, tree-sitter, recast).
- **Rewrite rule** — its job: select nodes and print the change, via a pattern or a visitor.
- **Tests** — their job: show the program still works, via the test command.

```text
agent ──"rename total → cart_total"──▶ codemod
codemod: for each file ─▶ parser ─▶ tree ─▶ rule selects def, import name, calls, alias.total
                                            └ skips strings, comments, module paths, other objects' attributes
codemod ─▶ writes only selected spans ─▶ tests ─▶ pass / fail back to agent
```

- **The word:** Facebook's original `codemod` is "a tool/library to assist you with large-scale codebase refactors that can be partially automated but still require human oversight and occasional intervention"; its README example is a regular expression with a per-change prompt ✅[^codemod].
- **AST codemods:** jscodeshift is "a toolkit for running codemods over multiple JavaScript or TypeScript files", wrapping recast, an AST-to-AST tool that tries to keep the original code's style ✅[^jscodeshift]. ast-grep is "a new AST based tool to manage your code, at massive scale", for example `ast-grep --pattern 'var code = $PAT' --rewrite 'let code = $PAT' --lang js` ✅[^ast-grep].
- **Typed trees:** OpenRewrite's Lossless Semantic Tree adds type information to each node and keeps whitespace, so the code prints back unchanged except for the edit ✅[^openrewrite].
- **Language server:** the Language Server Protocol (LSP) defines a rename request that asks the server for "a workspace change so that the client can perform a workspace-wide rename of a symbol", and a references request for "project-wide references" ✅[^lsp].

## Worked example
Renaming the function `total` in `cart/total.py` to `cart_total`, in a three-file Python package, run on 2026-12-08 with Python 3.13.7 ✅[^lab]:

1. **Search:** `grep -rnw total cart` printed 7 lines in 3 files; the files hold 10 whole-word occurrences of `total` ✅[^lab].
2. **Which are references:** only 4 are the function: its definition, the name in `from cart.total import total`, the call `total(order.items)` and `t.total(...)` through `import cart.total as t` ✅[^lab]. The other 6 are the module path `cart.total` (2), the attribute `order.total` (2), the string `"total:"` and a comment ✅[^lab].
3. **Text replace:** a whole-word replace changed all 10; the check script then failed with `ModuleNotFoundError: No module named 'cart.cart_total'` ✅[^lab].
4. **AST codemod:** a 29-line script using Python's standard `ast` module edited exactly `checkout.py:1`, `checkout.py:4`, `report.py:4` and `total.py:1`; the check printed `8.0 [8.0]`, the same as before the rename ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A repo still has `.cursorrules` | The rules help page now served for Cursor's URLs says the root `.cursorrules` file "is legacy and will be deprecated", and migrates it to a project rule in `.cursor/rules/` set to "Always Apply" ("this matches the old behavior") ✅[^grok-rules] | Project rules and `AGENTS.md` replace it; the same page says `CLAUDE.md` is read like `AGENTS.md` ✅[^grok-rules] |
| Cursor docs links in older notes | `cursor.com/docs/context/rules` and `/codebase-indexing` answered HTTP 308 to `docs.grok.com` pages on 2026-12-08, while the cursor.com home page still showed Cursor ✅[^grok-search] ✅[^grok-rules] | Re-read the target before citing; facts about Cursor's earlier embedding index come from its 2025 blog post ✅[^cursor-sem] |
| Why Claude Code dropped its early RAG | Its creator said on a podcast that early versions indexed the code with off-the-shelf embeddings, and that agentic search "outperformed everything. By a lot", judged mostly by "internal vibes"; he also named an index going out of sync and the security of storing it ✅[^latent] | A personal account with no published figures; Anthropic's own post gives the stale-index reason ✅[^ant-ctx] |
| Grep versus vectors in other domains | A 2026 study on conversation memory (LongMemEval) found grep generally more accurate than vector retrieval, with scores depending strongly on the harness ✅[^grep-all] | Not code: the questions are about chat history, so it says little about repositories |
| Search returns hundreds of hits | The agent reads them one by one and runs out of budget ✅[^swe-agent] | Cap and summarise results; ask for a narrower query ✅[^swe-agent] |
| Copilot on GitHub Enterprise Server | Remote indexing "is not supported for GitHub Enterprise Server", and external ingest is not available there either ✅[^vs-ws] | Semantic search then has no index; check the Copilot status bar item for the index status before relying on it ✅[^vs-ws] |
| Embedded `grep` in Claude Code is ugrep | Patterns go to ugrep, and the calls reach hooks and permission rules as Bash calls ✅[^cc-tools] | A hook that watches the Grep tool sees nothing on macOS, Linux or WSL by default ✅[^cc-tools] |
| Specs kept in a dot-folder (`.archkit/`, `.specify/`, `.kiro/`) | With the same line in `.archkit/spec/a.md` and `spec/a.md`, `rg -l` (ripgrep 14.1.1) listed only `spec/a.md`; `rg --hidden`, `grep -r` and `git grep --untracked` listed both ✅[^lab] | ripgrep skips hidden folders by default. Claude Code's tools reference says its Grep tool is built on ripgrep and skips gitignored files, but does not say whether it searches hidden folders ✅[^cc-tools] |
| Rename by text in a dynamic language | Strings, comments, attributes of other objects and module paths change too ✅[^lab] | Text has no idea which name a word refers to; a parser or language server does ✅[^lsp] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Agentic search only (grep, glob, read) | Always current; nothing stored outside the machine ✅[^ant-ctx] ✅[^latent] | More tool calls and tokens per question ✅[^latent]; misses code whose words the agent does not guess |
| Embedding index plus grep | Finds code by meaning; Cursor measured gains, largest on large codebases ✅[^cursor-sem] | Index build and sync; code may leave the machine (Copilot external ingest uploads files to GitHub) ✅[^vs-ws] |
| Fixed localisation pipeline (Agentless) | Cheap and predictable ✅[^agentless] | No adaptation when the first guess is wrong |
| Text replace for refactors | No setup | Wrong edits in strings, comments and paths ✅[^lab] |
| AST codemod or LSP rename | Only real references change; style kept ✅[^jscodeshift] ✅[^openrewrite] | Needs a parser or language server per language; dynamic references (strings, reflection) stay invisible to it |

## Takeaways
- Start agents with grep-style search and measure before building an embedding index; add one when questions are by meaning in a large codebase. [rule-candidate]
- Cap search output and return summaries, not raw hit lists, to an agent. [rule-candidate]
- For renames and API migrations across files, have the agent run a codemod or an LSP rename, then the tests, instead of editing text. [rule-candidate]
- Replace a root `.cursorrules` with a project rule or `AGENTS.md`.

## Verification status
- Verified: 69 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [Tools reference](https://code.claude.com/docs/en/tools-reference) — Anthropic, Claude Code docs, living, read 2026-12-08. Rank 1. Backs: agentic search, Edge cases. [^cc-tools]
- [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) — Anthropic, Claude Code docs, living, read 2026-12-08. Rank 1. Backs: code intelligence. [^cc-how]
- [`codex-rs/core/gpt_5_codex_prompt.md` at rust-v0.174.0](https://github.com/openai/codex/blob/rust-v0.174.0/codex-rs/core/gpt_5_codex_prompt.md) — OpenAI, Codex source, tag of 2026-12-04. Rank 1. Backs: Summary, Codex search. [^codex-prompt]
- [Indexing repositories for GitHub Copilot](https://docs.github.com/en/copilot/concepts/context/repository-indexing) — GitHub, living, read 2026-12-08. Rank 1. Backs: Summary, index-based search. [^gh-index]
- [How Copilot understands your workspace](https://code.visualstudio.com/docs/copilot/reference/workspace-context) — Microsoft, VS Code docs, living, read 2026-12-08. Rank 1. Backs: Summary, Artifact, index-based search, Edge cases, Trade-offs. [^vs-ws]
- [Search](https://docs.grok.com/build/agents-window/agent/tools/search) — Grok Build docs, site titled "SpaceXSI Docs" (the target of `cursor.com/docs/context/codebase-indexing`), last updated 2026-11-23, read 2026-12-08. Rank 1. Backs: Grok Build pages, Edge cases. [^grok-search]
- [How do I write rules for agent?](https://docs.grok.com/build/agents-window/help/customization/rules) — Grok Build docs, site titled "SpaceXSI Docs" (the target of `cursor.com/help/customization/rules`), living, read 2026-12-08. Rank 1. Backs: Edge cases. [^grok-rules]
- [codemod](https://github.com/facebookarchive/codemod) — Facebook, archived repository. Rank 1. Backs: the word codemod. [^codemod]
- [jscodeshift](https://github.com/facebook/jscodeshift) — Meta, living. Rank 1. Backs: AST codemods, Trade-offs. [^jscodeshift]
- [What is ast-grep?](https://ast-grep.github.io/guide/introduction.html) — ast-grep project, living. Rank 1. Backs: AST codemods. [^ast-grep]
- [Lossless Semantic Trees (LST)](https://docs.openrewrite.org/concepts-and-explanations/lossless-semantic-trees) — OpenRewrite, living. Rank 1. Backs: typed trees, Trade-offs. [^openrewrite]
- [Language Server Protocol Specification 3.17](https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/) — Microsoft, 3.17. Rank 1. Backs: language server, Edge cases. [^lsp]
- [Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401) — Patrick Lewis et al., 2020. Rank 2. Backs: RAG. [^rag]
- [SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering](https://arxiv.org/abs/2405.15793) — John Yang et al., 2024. Rank 2. Backs: localisation research, Edge cases. [^swe-agent]
- [Agentless: Demystifying LLM-based Software Engineering Agents](https://arxiv.org/abs/2407.01489) — Chunqiu Steven Xia et al., 2024. Rank 2. Backs: localisation research, Trade-offs. [^agentless]
- [Embeddings vs. Grep: Rethinking the Dense Advantage in Code Search](https://arxiv.org/abs/2611.20455) — Siqiao Xue et al., 2026-11-16. Rank 2. Backs: localisation research. [^emb-grep]
- [Is Grep All You Need? How Agent Harnesses Reshape Agentic Search](https://arxiv.org/abs/2605.15184) — Sahil Sen et al., 2026-05-14. Rank 2. Backs: Edge cases. [^grep-all]
- [Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) — Anthropic, 2025-09-29. Rank 4. Backs: Summary, agentic search, Edge cases, Trade-offs. [^ant-ctx]
- [Improving agent with semantic search](https://cursor.com/blog/semsearch) — Stefan Heule, Emily Jia, Naman Jain, Cursor, 2025-11-06. Rank 4. Backs: Summary, Problem, RAG, Cursor, Edge cases, Trade-offs. [^cursor-sem]
- [Claude Code: Anthropic's Agent in Your Terminal](https://www.latent.space/p/claude-code) — Latent Space podcast with Boris Cherny and Cat Wu, 2025-05-07. Rank 6. Backs: Edge cases, Trade-offs. [^latent]
- `research/ai-agents/code-rename-lab-2026-12-08/` ([README](../../research/ai-agents/code-rename-lab-2026-12-08/README.md)) — lab of 2026-12-08: Python 3.13.7 on macOS, a three-file package, `run.sh` renames by text and by `ast` and runs `check.py` on each; also the shell-function observation in Claude Code 2.1.337, and `hidden-folders.sh` (ripgrep 14.1.1 against `grep -r` and `git grep` on a dot-folder). [^lab]

## Related
- `ai-agents/context-engineering-deep-dive.md` — just-in-time versus pre-retrieval in the general context budget.
- `ai-agents/token-saving-tools.md` — Serena (symbol-level retrieval through language servers) and other retrieval tools.
- `ai-agents/session-start-context-by-agent.md` — instruction files and other context loaded before any search.
- `ai-agents/evals-and-llm-as-a-judge.md` — how to measure whether a retrieval change helped.
- `ai-agents/agent-autonomy-levels.md` — the permission rules and hooks that every search command passes through.
