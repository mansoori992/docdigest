const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined;

export const appUrl = () => (process.env.APP_URL ?? vercelUrl ?? "http://localhost:3000").replace(/\/$/, "");
