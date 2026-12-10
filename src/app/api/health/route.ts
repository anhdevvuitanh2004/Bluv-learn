import { getPlatformHealth } from '../../../shared';

export const dynamic = 'force-dynamic';

export async function GET() {
  const health = await getPlatformHealth();
  return Response.json(health, { status: health.status === 'ok' ? 200 : 503 });
}
