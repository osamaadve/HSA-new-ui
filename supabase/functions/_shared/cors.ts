/**
 * Shared CORS headers for edge functions
 */
export const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tiktok-signature, x-signature, x-tiktok-timestamp',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
