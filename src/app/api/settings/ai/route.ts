import {
  AI_PROVIDER_PRESETS,
  aiConfigUpdateSchema,
  getDecryptedAiConfig,
  saveAiConfig,
  toPublicAiConfig,
} from '@/lib/ai/config';
import { getAiUsageSummary } from '@/lib/ai/rate-limit';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';

export async function GET(request: Request) {
  const { auth, error } = await parseRequest(request);
  if (error) return error();
  if (!auth?.user?.isAdmin) {
    return unauthorized();
  }

  const [config, usage] = await Promise.all([getDecryptedAiConfig(), getAiUsageSummary()]);
  return json({
    config: toPublicAiConfig(config),
    presets: AI_PROVIDER_PRESETS,
    usage,
  });
}

export async function POST(request: Request) {
  const { auth, body, error } = await parseRequest(request, aiConfigUpdateSchema);
  if (error) return error();
  if (!auth?.user?.isAdmin) {
    return unauthorized();
  }

  const updated = await saveAiConfig(body);
  const usage = await getAiUsageSummary();
  return json({
    config: updated,
    usage,
  });
}

export async function PUT(request: Request) {
  return POST(request);
}
