import type { APIRoute } from 'astro';
export const GET: APIRoute = ({ site }) => new Response(
`User-agent: *
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Yeti
Allow: /

Sitemap: ${new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'sitemap-index.xml', site)}
`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
