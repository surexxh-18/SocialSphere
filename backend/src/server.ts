import http from 'http';
import fs from 'fs';
import https from 'https';
import { createApp, getLanUrls } from './app';
import { assertSecureTransport, env } from './config/env';
import { disconnectDatabase, initDatabase } from './database/prisma';
import { initSocketServer } from './socket/socket';

function createServer(app: ReturnType<typeof createApp>) {
  if (env.enableHttps) {
    if (!env.httpsCertPath || !env.httpsKeyPath) {
      throw new Error('HTTPS certificate and private key paths are required.');
    }

    return https.createServer(
      {
        cert: fs.readFileSync(env.httpsCertPath),
        key: fs.readFileSync(env.httpsKeyPath),
      },
      app
    );
  }

  assertSecureTransport(env.host, env.enableHttps);
  return http.createServer(app);
}

async function bootstrap(): Promise<void> {
  await initDatabase();

  const app = createApp();
  const httpServer = createServer(app);
  const io = initSocketServer(httpServer);

  httpServer.listen(env.port, env.host, () => {
    const scheme = env.enableHttps ? 'https' : 'http';
    const lan = getLanUrls(env.port);
    console.log('\n========================================');
    console.log('  CircleConnect Server Running (Offline LAN)');
    console.log(`  Local:   ${scheme}://localhost:${env.port}`);
    if (lan.urls.length > 0) {
      for (const url of lan.urls) {
        console.log(`  LAN URL: ${url}`);
      }
    } else {
      console.log(`  Bound:   ${scheme}://${env.host}:${env.port}`);
    }
    console.log('========================================\n');
  });

  const shutdown = async () => {
    console.log('\nShutting down CircleConnect server...');
    io.close();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start CircleConnect server:', err);
  process.exit(1);
});

