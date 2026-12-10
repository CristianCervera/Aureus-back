process.env.TZ = 'UTC';
try {
  process.loadEnvFile();
} catch {
  /* no .env file: variables come from the real environment */
}

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { validateEnv } from './config/env.js';

async function bootstrap() {
  const env = validateEnv(process.env);
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: env.NODE_ENV === 'production' ? ['error', 'warn', 'log'] : undefined,
    bodyParser: false,
  });

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.useBodyParser('json', { limit: '64kb' });
  app.use(cookieParser());
  app.use(
    helmet({
      // Strict CSP valid both for the JSON API and for the Angular build served below.
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          ...(env.NODE_ENV === 'production' ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      frameguard: { action: 'deny' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: { maxAge: 63072000, includeSubDomains: true, preload: true },
    }),
  );
  app.use((req: { path: string }, res: { setHeader(k: string, v: string): void }, next: () => void) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    // Financial data must never be cached by browsers or proxies.
    if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store');
    next();
  });
  serveWebApp(app, env.WEB_DIR);
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept-Language'],
    maxAge: 600,
  });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      stopAtFirstError: true,
    }),
  );
  app.enableShutdownHooks();
  await app.listen(env.PORT);
  Logger.log(`Aureus API listening on :${env.PORT}`, 'Bootstrap');
}
/**
 * Serves the Angular build from the same origin as the API (single deploy unit):
 * the refresh cookie stays first-party and no proxy is needed.
 */
function serveWebApp(app: NestExpressApplication, webDir: string) {
  const dir = resolve(webDir);
  const index = join(dir, 'index.html');
  if (!existsSync(index)) {
    Logger.log(`No web build at ${dir}: serving the API only`, 'Bootstrap');
    return;
  }
  app.useStaticAssets(dir, {
    index: false,
    setHeaders: (res, filePath) => {
      // Hashed bundles can be cached forever; everything else is revalidated.
      const hashed = /-[A-Za-z0-9_]{8,}\.(js|css)$/.test(filePath);
      res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  app.use((req: { method: string; path: string }, res: { setHeader(k: string, v: string): void; sendFile(p: string): void }, next: () => void) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api')) return next();
    // A missing file (an old bundle after a deploy, say) must 404, not turn into the HTML page:
    // the service worker would otherwise cache index.html under a script's name.
    if (/\.[a-z0-9]+$/i.test(req.path)) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(index);
  });
  Logger.log(`Serving web app from ${dir}`, 'Bootstrap');
}

await bootstrap();
