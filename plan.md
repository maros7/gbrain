# Search plan: GitHub provider + Vertex embeddings in gbrain

## Goal
- Exhaustively investigate the lowest-churn way to add GitHub-backed chat/expansion support and Vertex AI embeddings support to gbrain.

## Constraints
- Prefer additive changes over edits to upstream-owned files.
- Keep existing Anthropic/OpenAI defaults unless a shared seam truly must change.
- Separate investigation from implementation.
- Track work continuously in this file.

## Branch
- `feature/copilot-vertex-ai`

## Active search streams

### Internal codebase exploration
- `bg_a5364033` — provider recipe patterns, registration flow, auth/base URL conventions
- `bg_59a60d58` — runtime gateway/chat/expansion/embedding instantiation paths
- `bg_75be5a87` — Anthropic-specific paths outside the main provider recipe system
- `bg_fec4be12` — embedding schema/defaults/migration/dimension assumptions

### External research
- `bg_364df872` — GitHub-hosted inference / GitHub Models / OpenAI-compatible path
- `bg_933d8a9f` — Copilot SDK architecture and operational constraints
- `bg_ac087596` — Vertex AI embeddings integration details and caveats
- `bg_5f639c22` — OSS examples for GitHub/Copilot and Vertex embedding adapters

### Direct searches already run
- Grep: Anthropic SDK imports, `ANTHROPIC_API_KEY`, `createAnthropic`, legacy Anthropic-specific runtime paths
- Grep: embedding defaults, `DEFAULT_EMBEDDING_MODEL`, `DEFAULT_EMBEDDING_DIMENSIONS`, `embedding_model`, `embedding_dimensions`, `text-embedding-3-large`, `vertex`
- AST-grep: provider recipe implementation fields under `src/core/ai/recipes`
- Repo-wide `rtk grep`: provider/auth/dimension/base-URL/subagent/think references

## Early findings
- gbrain is recipe-driven: `src/core/ai/recipes/*` + `src/core/ai/model-resolver.ts` + `src/core/ai/gateway.ts`
- Defaults still point to OpenAI embeddings and Anthropic chat/expansion
- There are Anthropic-specific paths outside the unified gateway (subagents, think, some eval flows)
- Embedding dimensions are structural and show up in gateway defaults, schema templating, engine bootstrap, doctor/reindex/embed flows, and tests
- Native Google embedding support already exists, which may reduce the amount of new core logic needed for Vertex support

## Search wave 1 synthesis

### Internal architecture findings
- **Provider extension seam is clear and narrow**:
  - declarations: `src/core/ai/recipes/*.ts`
  - registry: `src/core/ai/recipes/index.ts`
  - resolution: `src/core/ai/model-resolver.ts`
  - runtime instantiation: `src/core/ai/gateway.ts`
- **OpenAI-compatible providers are already first-class**:
  - existing patterns in `groq.ts`, `deepseek.ts`, `together.ts`, `voyage.ts`, `ollama.ts`, `litellm-proxy.ts`
  - shared route uses `implementation: 'openai-compatible'`
  - base URLs come from recipe defaults plus `config.provider_base_urls`
- **Chat/expansion can stay low-churn if GitHub fits the openai-compatible seam**:
  - likely additive recipe + registry + tests
  - no shared default flips required
- **Embedding runtime is the real load-bearing seam**:
  - `src/core/ai/gateway.ts` owns instantiate/cache/validation paths
  - `src/core/ai/dims.ts` owns provider-specific dimension options
  - embedding length mismatch hard-fails at runtime

### Anthropic coupling inventory
- **Within the unified gateway** Anthropic is already modular.
- **Outside the gateway**, Anthropic remains deeply wired in several runtime features:
  - `src/core/minions/handlers/subagent.ts`
  - `src/core/think/index.ts`
  - `src/core/cycle/synthesize.ts`
  - `src/core/cycle/patterns.ts`
  - `src/commands/think.ts`
  - `src/commands/agent.ts`
  - pricing/rate-lease/budget paths and some eval/bench flows
- Conclusion: "use GitHub instead of Anthropic" is **not** just a provider recipe change if the goal includes minions / think / synthesis flows.

### Anthropic scope-boundary confirmation (wave 2)
- The boundary is now explicit:
  - **Gateway layer** = `src/core/ai/gateway.ts` + recipe registry + provider CLI surfacing
  - **Legacy/runtime Anthropic layer** = subagents, think, dream synthesize/patterns, some eval/book-mirror flows
- This means a gateway-level GitHub integration can intentionally leave these Anthropic-specific commands untouched:
  - `gbrain think`
  - `gbrain dream --phase synthesize`
  - `gbrain dream --phase patterns`
  - `gbrain agent run`
  - `gbrain book-mirror`
  - `gbrain eval longmemeval`
  - `gbrain eval cross-modal`
- Important env/runtime coupling that remains outside the gateway:
  - `ANTHROPIC_API_KEY`
  - `GBRAIN_ANTHROPIC_MAX_INFLIGHT`
  - lease key `anthropic:messages`
- Working conclusion: if scope is **gateway chat/expansion + embeddings**, avoid unnecessary edits in subagent/think/dream/eval systems.

### Embedding-specific findings
- Opt-in alternate providers already exist conceptually; defaults remain OpenAI-centric.
- Current default embedding assumptions still appear in:
  - `src/core/ai/gateway.ts`
  - `src/core/config.ts`
  - `src/core/embedding.ts`
  - `src/core/schema-embedded.ts`
  - `src/core/pglite-schema.ts`
  - `src/core/postgres-engine.ts`
  - `src/core/pglite-engine.ts`
- Migration/dim parity protections already exist and should likely stay unchanged:
  - `src/core/embedding-dim-check.ts`
  - `src/commands/init.ts`
  - `src/commands/doctor.ts`
  - `docs/embedding-migrations.md`
- Existing research suggests **do not flip defaults**; support Vertex through explicit `embedding_model` / `embedding_dimensions` selection.

### External research findings
- **GitHub Models / hosted inference**:
  - official REST chat completions endpoint exists at `models.github.ai`
  - model ids use `publisher/model_name` (example: `openai/gpt-4.1`)
  - supports streaming, structured JSON, and function tools
  - looks much closer to gbrain's existing openai-compatible/provider-recipe architecture than Copilot SDK
  - also exposes a separate embeddings endpoint with OpenAI-like request shape (`input`, `dimensions`, `encoding_format`)
- **Copilot SDK**:
  - public preview
  - authentication can be GitHub-user, OAuth app, env token, or BYOK
  - introduces CLI/session/permission lifecycle complexity
  - likely higher churn than GitHub Models / hosted inference for this repo
- **Vertex embeddings**:
  - official support exists through Vertex APIs / Google Gen AI SDK
  - output dimensionality can be controlled for supported models
  - default dimensions differ from OpenAI defaults, so schema/dim parity is a real migration concern
  - practical adapter patterns exist in the wild (notably Vercel AI and LangChain wrappers)

## Local code evidence (line-anchored)

### Recipe + registry seam
- `src/core/ai/recipes/index.ts`
  - explicitly states: add a new openai-compatible provider by adding a file + registering it; native providers also require gateway wiring
  - static imports/registry make this a likely MUST_CHANGE file for any new provider
- `src/core/ai/recipes/groq.ts`
  - concrete openai-compatible chat-only example with `base_url_default`, `auth_env.required`, and chat touchpoint metadata
- `src/core/ai/recipes/litellm-proxy.ts`
  - concrete openai-compatible embedding example for proxy-backed providers, with empty model list and explicit user-supplied dims

### Shared provider contract
- `src/core/ai/types.ts`
  - `Implementation` currently only includes:
    - `native-openai`
    - `native-google`
    - `native-anthropic`
    - `openai-compatible`
  - if Vertex needs a truly new native runtime branch, this file becomes MUST_CHANGE
  - if GitHub can ride openai-compatible, this file may remain untouched for the GitHub part

### Gateway defaulting + instantiation seam
- `src/core/ai/gateway.ts`
  - defaults are hardcoded here:
    - embedding: `openai:text-embedding-3-large`
    - expansion: `anthropic:claude-haiku-4-5-20251001`
    - chat: `anthropic:claude-sonnet-4-6-20250929`
  - embedding instantiation switch currently supports only:
    - `native-openai`
    - `native-google`
    - `openai-compatible`/existing branches in runtime switch
  - expansion/chat already have a generic `openai-compatible` branch using:
    - recipe base URL
    - first required auth env var
    - `createOpenAICompatible(...).languageModel(modelId)`
  - this is the strongest local evidence that GitHub should use the existing openai-compatible seam if possible
  - BUT current openai-compatible construction only passes `{ name, baseURL, apiKey }` — no provider-specific headers are injected here today

### Header-support resolution
- The `@ai-sdk/openai-compatible` provider supports:
  - `headers?: Record<string, string>`
  - `fetch?: (...) => ...` override
- This means GitHub Models can likely reuse gbrain's existing openai-compatible seam with a **small provider/gateway tweak** to inject:
  - `Accept: application/vnd.github+json`
  - `X-GitHub-Api-Version: ...`
- So the GitHub path is now best described as:
  - **not** "dedicated runtime branch"
  - **likely** "new recipe + small openai-compatible construction tweak + tests"
- Remaining caveat from external research:
  - streaming/tools behavior may still need verification because there are reports of provider-specific quirks beyond simple header wiring

### Provider CLI surfacing
- `src/commands/providers.ts`
  - mostly recipe-driven for list/test/env
  - BUT `runExplain()` hardcodes env detection/recommendation logic and currently only knows OpenAI, Google, Anthropic, Voyage, DeepSeek, Groq, Together
  - also defaults recommendation text toward OpenAI and current known providers
  - likely OPTIONAL_POLISH for new provider visibility, unless we want `providers explain` to properly surface GitHub/Vertex

### Model-alias defaults outside the gateway
- `src/core/model-config.ts`
  - still ships Claude-centered aliases (`opus`, `sonnet`, `haiku`) and Gemini/GPT aliases
  - this is evidence that some higher-level commands still resolve model names independently of gateway defaults
  - likely AVOID_TOUCHING for a narrow gateway-only integration unless we intentionally want repo-wide default/alias changes

### Runtime-only Anthropic systems
- `src/core/minions/handlers/subagent.ts`
  - directly imports `@anthropic-ai/sdk`
  - default model `claude-sonnet-4-6`
  - rate lease key `anthropic:messages`
  - concurrency env `GBRAIN_ANTHROPIC_MAX_INFLIGHT`
  - clear evidence this is outside the provider-recipe seam
- `src/core/think/index.ts`
  - directly imports `@anthropic-ai/sdk`
  - degrades on missing `ANTHROPIC_API_KEY`
  - evidence that `gbrain think` is not solved by a gateway-only GitHub provider addition

### Resolver behavior relevant to new providers
- `src/core/ai/model-resolver.ts`
  - unknown provider error points users to `src/core/ai/recipes/`
  - openai-compatible providers with non-empty model lists are permissive for unknown model ids unless native
  - this supports the idea that a GitHub recipe can be added with either a curated model list or a lighter permissive pattern

## Current likely implementation directions

### Lowest-churn GitHub path (most likely)
- Add a new `github` provider recipe via existing openai-compatible seam **if** GitHub-hosted inference is compatible enough with the request shape gbrain actually sends.
- Keep Anthropic/OpenAI defaults unchanged.
- Make GitHub opt-in via `chat_model` / `expansion_model`.

### Lowest-churn Vertex path (still under evaluation)
- Strong candidate A: add explicit Vertex support through an existing Google/native embedding path or small native adapter branch.
- Strong candidate B: use LiteLLM proxy for Vertex if the goal is almost-zero core drift.
- In both cases: keep defaults unchanged and require explicit `embedding_model` + correct `embedding_dimensions`.

## Unresolved questions after wave 1
- Is GitHub Models close enough to gbrain's current OpenAI-compatible client shape, or will it still require a dedicated runtime branch?
- Do we want repo support only for gateway chat/expansion, or also for Anthropic-specific subsystems like `think`, `subagent`, and dream-cycle synthesis?
- Does Vertex fit better as a dedicated `vertex` recipe/runtime branch, or should it ride an existing Google/native seam or LiteLLM proxy?
- Exactly how much of the Anthropic-specific runtime is in-scope for replacement versus intentionally left untouched for upstream syncability?

## Active follow-up work
- Attempted to resume the timed-out Copilot SDK deep dive using preserved session context; session was no longer resumable, so a fresh narrow retry was launched instead
- Fetching official docs directly to compare GitHub Models vs Copilot SDK and to pin Vertex embedding constraints from primary sources
- Converting search output into a concrete files-to-touch / files-to-avoid implementation map

## Search wave 2 launched
- `bg_6405bec9` — exact files-to-touch vs files-to-avoid map for the likely implementation path
- `bg_773ffed3` — Anthropic scope boundary (gateway-only replacement vs full repo-wide replacement)
- `bg_8905ed93` — GitHub Models compatibility matrix vs openai-compatible client assumptions
- fresh Copilot narrow retry launched after previous session resume failed

## Search wave 2 findings so far

### Files-to-touch map (refined)

#### MUST_CHANGE for a gateway-scoped implementation
- `src/core/ai/recipes/index.ts`
  - any new provider recipe must be statically registered here
- `src/core/ai/gateway.ts`
  - GitHub now appears to need only a **small** tweak here if header injection is added at openai-compatible provider construction
  - Vertex **might** need changes here only if we add a truly new native implementation rather than reusing existing seams
- tests around the chosen seam:
  - `test/ai/gateway.test.ts`
  - `test/ai/gateway-chat.test.ts`

#### Very likely additive new files
- `src/core/ai/recipes/github.ts`
  - likely additive recipe file if GitHub is represented as a first-class provider in the registry
- possibly `src/core/ai/recipes/vertex.ts`
  - only if we decide Vertex deserves a dedicated recipe rather than existing Google-native or LiteLLM routes

#### OPTIONAL_POLISH
- `src/commands/providers.ts`
  - only needed if we want `gbrain providers` / `providers explain` to surface GitHub/Vertex properly
- `test/ai/adaptive-embed-batch.test.ts`
  - only if the chosen Vertex path changes embedding batching behavior
- `src/core/ai/types.ts`
  - only if a new implementation kind or extra metadata is truly required

#### AVOID_TOUCHING for the narrow gateway-only scope
- Anthropic runtime systems:
  - `src/core/minions/handlers/subagent.ts`
  - `src/core/think/index.ts`
  - `src/core/cycle/synthesize.ts`
  - `src/core/cycle/patterns.ts`
  - related CLI/eval/book-mirror files already listed above
- global/default-model plumbing unless intentionally changing repo-wide defaults:
  - `src/core/model-config.ts`
  - most of `src/core/config.ts`
  - `src/cli.ts`
- existing provider recipes unless directly borrowing a pattern:
  - `src/core/ai/recipes/openai.ts`
  - `src/core/ai/recipes/anthropic.ts`
  - `src/core/ai/recipes/groq.ts`
  - `src/core/ai/recipes/deepseek.ts`
  - `src/core/ai/recipes/together.ts`
  - `src/core/ai/recipes/ollama.ts`

### Important refinement from local reads
- `src/core/ai/recipes/google.ts` already defines:
  - `gemini-embedding-001`
  - `default_dims: 768`
  - `dims_options: [768, 1536, 3072]`
- `src/core/ai/dims.ts` already knows how to send Google dimension controls via:
  - `providerOptions.google.outputDimensionality`
- This is strong evidence that **some Vertex-like embedding support may fit an existing Google/native seam better than a brand-new implementation**, depending on the exact auth/endpoint requirements.
- `src/core/config.ts` already supports explicit `embedding_model`, `embedding_dimensions`, `chat_model`, `expansion_model`, and `provider_base_urls` overrides without needing default flips.
- Net result:
  - **GitHub**: likely `openai-compatible` recipe + header-aware provider construction
  - **Vertex**: still choose between existing Google-native seam vs proxy route based on desired auth/endpoint ownership
- Official GitHub Models docs add one likely compatibility caveat:
  - requests use bearer auth plus recommended `Accept: application/vnd.github+json`
  - docs also call out `X-GitHub-Api-Version: 2026-03-10`
  - if the current AI SDK openai-compatible client cannot set these headers through gbrain's existing seam, GitHub may require a small gateway/runtime tweak rather than just a new recipe

## Open questions
- Are GitHub Models streaming/tools flows compatible enough in practice after header injection, or do they need small follow-up compatibility fixes?
- Is the Copilot SDK worth the extra runtime/CLI/session complexity versus a simpler GitHub-hosted inference path?
- Can Vertex support fit the existing Google/native embedding seam cleanly, or is a new native implementation tag required?
- Which Anthropic-specific paths are true blockers versus optional/legacy paths that should remain untouched?

## Update log
- Created feature branch: `feature/copilot-vertex-ai`
- Launched 8 background search agents (4 internal explore, 4 external librarian/oracle-style research)
- Started exhaustive direct search pass across provider/auth/default/dimension references
- Background search wave 1 completed; recovered findings from preserved subagent sessions
- Tried to resume failed Copilot deep-dive session; resume failed because the session was no longer available
- Launched a fresh, narrower Copilot-vs-GitHub-Models research task instead
- Pulled official docs for GitHub Models inference, Copilot SDK auth, and Vertex text embeddings to tighten source-backed conclusions
- Confirmed Anthropic scope boundary: gateway-only replacement can avoid touching subagent / think / dream / eval Anthropic runtime paths unless full repo-wide replacement is required
- Added local code-evidence notes covering recipe registration, implementation union, gateway defaults/instantiation, providers CLI surfacing, model aliases, and Anthropic-only runtime systems
- Identified a likely GitHub Models integration caveat: local gateway openai-compatible path currently has no obvious hook for provider-specific headers, while official GitHub docs document Accept/API-version headers in the request contract
- Resolved that header caveat: the underlying openai-compatible provider supports custom headers/fetch overrides, so GitHub Models likely fits with a small gateway/provider tweak rather than a dedicated runtime branch
- Implemented additive provider support:
  - `src/core/ai/recipes/github.ts`
  - `src/core/ai/recipes/vertex.ts`
  - recipe registration in `src/core/ai/recipes/index.ts`
  - shared gateway/type seams in `src/core/ai/gateway.ts`, `src/core/ai/types.ts`, `src/core/ai/dims.ts`
- Added focused provider coverage in:
  - `test/ai/gateway.test.ts`
  - `test/ai/gateway-chat.test.ts`
- Ran Oracle review on the implementation and applied the follow-up fixes it requested:
  - GitHub OpenAI-compatible embeddings now pass through the explicit `dimensions` override
  - Vertex embedding availability now requires an explicit configured base URL
  - Vertex 400/404 responses now classify as config errors instead of transient failures
  - `gbrain providers test --model ...` now preserves configured `provider_base_urls`
- Added regression coverage for the Oracle findings:
  - GitHub embedding dimensions path
  - Vertex availability/config-error handling
  - provider test config override preserving base URLs
- Validation:
  - `bun test test/ai/gateway.test.ts test/ai/gateway-chat.test.ts test/providers.test.ts`
  - result: 57 passing, 0 failing
