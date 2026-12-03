import type { Config } from '@netlify/server';

// Prevent server.ts from starting its own dev/static server; Netlify serves the SPA from dist/.
process.env.NEXUS_EMBEDDED_SERVER = '1';

const { app } = await import('../../server.ts');

const httpServer = app.listen(Number(process.env.PORT) || 3000);
httpServer.requestTimeout = 0;

export const config: Config = {
  path: '/api/*',
};
