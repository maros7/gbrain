import type { Recipe } from '../types.ts';

/**
 * Vertex AI native embedding provider.
 *
 * Kept additive and explicit so downstream forks can carry it with minimal
 * conflict against upstream provider defaults. Runtime support lives in the
 * gateway's native-vertex embedding branch.
 */
export const vertex: Recipe = {
  id: 'vertex',
  name: 'Vertex AI',
  tier: 'native',
  implementation: 'native-vertex',
  auth_env: {
    required: ['VERTEX_API_KEY'],
    optional: ['VERTEX_PROJECT', 'VERTEX_LOCATION', 'GOOGLE_CLOUD_PROJECT', 'GOOGLE_CLOUD_LOCATION'],
    setup_url: 'https://cloud.google.com/vertex-ai/generative-ai/docs/start/api-keys',
  },
  touchpoints: {
    embedding: {
      models: ['gemini-embedding-001'],
      default_dims: 768,
      dims_options: [768, 1536, 3072],
      price_last_verified: '2026-05-08',
    },
  },
  setup_hint: 'Export VERTEX_API_KEY, set provider_base_urls.vertex to your Vertex-compatible inference base URL, then use --embedding-model vertex:gemini-embedding-001 with matching embedding_dimensions.',
};
