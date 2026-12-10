/**
 * Gemini API Actions
 *
 * Server-side actions for secure Gemini API interactions.
 * Returns API credentials only to authenticated users.
 */

import { ConvexError } from 'convex/values'

import { action } from './_generated/server'
import { getGeminiApiKey } from './lib/geminiClient'

// ============================================================================
// Types
// ============================================================================

interface GeminiCredentials {
  apiKey: string
  model: string
  wsEndpoint: string
}

// ============================================================================
// Get Credentials
// ============================================================================

/**
 * Get Gemini API credentials for voice session.
 *
 * Security notes:
 * - API key is stored server-side only (not in client bundle)
 * - Key is only provided when user actively starts a voice session
 * - Only signed-in users receive the key. A signed-in user can still read it;
 *   the real fix is short-lived tokens (planned).
 * - For production, consider adding:
 *   - Rate limiting
 *   - Usage logging
 *
 * @returns API key and connection details
 */
export const getCredentials = action({
  args: {},
  handler: async (ctx): Promise<GeminiCredentials> => {
    // The key leaves the server here, so only signed-in users may ask for it.
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      throw new ConvexError({ kind: 'bad_key', message: 'Please sign in to use voice.' })
    }

    const apiKey = getGeminiApiKey()

    return {
      apiKey,
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      wsEndpoint: 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent',
    }
  },
})
