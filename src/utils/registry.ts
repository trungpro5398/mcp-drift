// ── Public MCP Server Registry ──────────────────────────────
// Curated list of popular public MCP servers for scanning

export interface RegistryServer {
  name: string;
  url: string;
  provider: string;
  category: string;
  description: string;
}

export const PUBLIC_SERVERS: RegistryServer[] = [
  // Official / Major Provider Servers
  {
    name: "github-mcp",
    url: "https://api.githubcopilot.com/mcp/",
    provider: "GitHub",
    category: "developer-tools",
    description: "GitHub Copilot MCP server for repo management",
  },
  {
    name: "supabase-mcp",
    url: "https://mcp.supabase.com/mcp",
    provider: "Supabase",
    category: "database",
    description: "Supabase database and auth management",
  },
  {
    name: "figma-mcp",
    url: "https://mcp.figma.com/mcp",
    provider: "Figma",
    category: "design",
    description: "Figma design file access and manipulation",
  },
  {
    name: "expo-mcp",
    url: "https://mcp.expo.dev/mcp",
    provider: "Expo",
    category: "mobile",
    description: "Expo React Native development tools",
  },
  {
    name: "context7",
    url: "https://mcp.context7.com/mcp",
    provider: "Context7",
    category: "documentation",
    description: "Up-to-date documentation for any library",
  },
  {
    name: "stripe-mcp",
    url: "https://mcp.stripe.com/mcp",
    provider: "Stripe",
    category: "payments",
    description: "Stripe payment and billing management",
  },
  {
    name: "cloudflare-mcp",
    url: "https://mcp.cloudflare.com/mcp",
    provider: "Cloudflare",
    category: "infrastructure",
    description: "Cloudflare Workers, KV, R2, D1 management",
  },
  {
    name: "sentry-mcp",
    url: "https://mcp.sentry.dev/mcp",
    provider: "Sentry",
    category: "monitoring",
    description: "Sentry error tracking and performance monitoring",
  },
  {
    name: "linear-mcp",
    url: "https://mcp.linear.app/mcp",
    provider: "Linear",
    category: "project-management",
    description: "Linear issue tracking and project management",
  },
  {
    name: "neon-mcp",
    url: "https://mcp.neon.tech/mcp",
    provider: "Neon",
    category: "database",
    description: "Neon serverless Postgres management",
  },
  {
    name: "upstash-mcp",
    url: "https://mcp.upstash.com/mcp",
    provider: "Upstash",
    category: "database",
    description: "Upstash Redis and Kafka management",
  },
  {
    name: "vercel-mcp",
    url: "https://mcp.vercel.com/mcp",
    provider: "Vercel",
    category: "deployment",
    description: "Vercel deployment and project management",
  },
  {
    name: "atlassian-mcp",
    url: "https://mcp.atlassian.com/mcp",
    provider: "Atlassian",
    category: "project-management",
    description: "Jira and Confluence integration",
  },
  {
    name: "browserbase-mcp",
    url: "https://mcp.browserbase.com/mcp",
    provider: "Browserbase",
    category: "browser",
    description: "Cloud browser automation",
  },
  {
    name: "zapier-mcp",
    url: "https://mcp.zapier.com/mcp",
    provider: "Zapier",
    category: "automation",
    description: "Zapier workflow automation",
  },
];

export function getServersByCategory(category: string): RegistryServer[] {
  return PUBLIC_SERVERS.filter((s) => s.category === category);
}

export function getAllCategories(): string[] {
  return [...new Set(PUBLIC_SERVERS.map((s) => s.category))];
}
