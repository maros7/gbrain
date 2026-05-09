import type { Recipe } from '../types.ts';

/**
 * GitHub Models exposes OpenAI-like chat/embedding endpoints behind the
 * models.github.ai API surface. We route it through the generic
 * openai-compatible client and inject GitHub-specific headers at provider
 * construction time.
 */
export const github: Recipe = {
  id: 'github',
  name: 'GitHub Models',
  tier: 'openai-compat',
  implementation: 'openai-compatible',
  base_url_default: 'https://models.github.ai/inference',
  request_headers: {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2026-03-10',
  },
  auth_env: {
    required: ['GITHUB_TOKEN'],
    setup_url: 'https://github.com/settings/personal-access-tokens',
  },
  touchpoints: {
    embedding: {
      models: ['openai/text-embedding-3-small', 'openai/text-embedding-3-large'],
      default_dims: 1536,
      dims_options: [256, 512, 768, 1024, 1536, 3072],
      price_last_verified: '2026-05-08',
    },
    expansion: {
      models: ['openai/gpt-4.1-mini', 'openai/gpt-4.1'],
      price_last_verified: '2026-05-08',
    },
    chat: {
      models: ['openai/gpt-4.1', 'openai/gpt-4.1-mini'],
      supports_tools: true,
      supports_subagent_loop: true,
      supports_prompt_cache: false,
      max_context_tokens: 128000,
      price_last_verified: '2026-05-08',
    },
  },
  setup_hint: 'Create a GitHub token with models:read and export GITHUB_TOKEN=... to use GitHub Models via models.github.ai.',
};
