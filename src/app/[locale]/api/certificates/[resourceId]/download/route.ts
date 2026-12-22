import { getTranslations } from 'next-intl/server';
import { CertificateDownloadError, getOwnerCertificateDownload, renderCertificateSvg } from '@/modules/certificates';
import { consumeApplicationRateLimit, getValidatedRequestSession } from '@/modules/identity';
import { apiJson, rateLimitJson } from '../../../../../api/route-utils';

export async function GET(request: Request, context: { params: Promise<{ resourceId: string }> }): Promise<Response> {
  const session = await getValidatedRequestSession(request.headers);
  if (!session) return apiJson({ error: 'unauthenticated' }, 401);
  const limit = await consumeApplicationRateLimit('GET /api/certificates/[certificateId]/download', session.userId);
  if (!limit.allowed) return rateLimitJson(limit.retryAfterSeconds);

  const { resourceId: certificateId } = await context.params;
  try {
    const certificate = await getOwnerCertificateDownload({ userId: session.userId, certificateId });
    const t = await getTranslations({ locale: certificate.issueLocale });
    const issuedAt = new Intl.DateTimeFormat(certificate.issueLocale, {
      dateStyle: 'long',
      timeZone: 'UTC',
    }).format(certificate.issuedAt);
    const svg = renderCertificateSvg(
      {
        bookSlug: certificate.bookSlug,
        displayName: certificate.displayName,
        issuedAt,
        status: certificate.status,
      },
      {
        title: t('certificate.download.title'),
        book: t('certificate.download.book'),
        issued: t('certificate.download.issued'),
        valid: t('certificate.download.valid'),
        revoked: t('certificate.download.revoked'),
        disclaimer: t('certificate.download.disclaimer'),
      },
    );
    return new Response(svg, {
      headers: {
        'cache-control': 'no-store',
        'content-disposition': `attachment; filename="bluv-certificate-${certificate.certificateId}.svg"`,
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'content-type': 'image/svg+xml; charset=utf-8',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof CertificateDownloadError) {
      return apiJson({ error: 'certificate_not_found' }, error.code === 'session_required' ? 401 : 404);
    }
    return apiJson({ error: 'certificate_not_found' }, 404);
  }
}
