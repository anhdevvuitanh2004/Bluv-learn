import pino from 'pino';
import { getRuntimeMode } from './env';

export function createLogger(destination: pino.DestinationStream = process.stdout) {
  return pino(
    {
      level: getRuntimeMode() === 'production' ? 'info' : 'warn',
      redact: {
        paths: ['password', 'token', 'sessionId', 'email', 'req.headers.authorization', 'url'],
        censor: '[REDACTED]',
      },
    },
    destination,
  );
}

export const logger = createLogger();
