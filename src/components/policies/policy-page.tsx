import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n';
import { isLocale } from '@/i18n';
import { PublicHeader } from '@/components/public-header';
import styles from './policy.module.css';

type PolicyKind = 'privacy' | 'terms' | 'about';
type PolicySection = { heading: string; paragraphs: string[]; items?: string[] };
type PolicyContent = { title: string; introduction: string; sections: PolicySection[] };

async function getPolicyContent(locale: Locale, kind: PolicyKind): Promise<PolicyContent> {
  const t = await getTranslations({ locale });
  const section = (heading: string, ...paragraphs: string[]): PolicySection => ({ heading, paragraphs });
  if (kind === 'privacy') {
    return {
      title: t('policies.privacy.title'),
      introduction: t('policies.privacy.introduction'),
      sections: [
        section(t('policies.privacy.sections.account.heading'), t('policies.privacy.sections.account.paragraph1')),
        section(t('policies.privacy.sections.learning.heading'), t('policies.privacy.sections.learning.paragraph1')),
        section(
          t('policies.privacy.sections.certificates.heading'),
          t('policies.privacy.sections.certificates.paragraph1'),
          t('policies.privacy.sections.certificates.paragraph2'),
        ),
        section(t('policies.privacy.sections.storage.heading'), t('policies.privacy.sections.storage.paragraph1')),
        section(t('policies.privacy.sections.deletion.heading'), t('policies.privacy.sections.deletion.paragraph1')),
      ],
    };
  }
  if (kind === 'terms') {
    return {
      title: t('policies.terms.title'),
      introduction: t('policies.terms.introduction'),
      sections: [
        section(t('policies.terms.sections.learning.heading'), t('policies.terms.sections.learning.paragraph1')),
        section(t('policies.terms.sections.accounts.heading'), t('policies.terms.sections.accounts.paragraph1')),
        section(
          t('policies.terms.sections.certificates.heading'),
          t('policies.terms.sections.certificates.paragraph1'),
        ),
        section(t('policies.terms.sections.use.heading'), t('policies.terms.sections.use.paragraph1')),
        section(t('policies.terms.sections.changes.heading'), t('policies.terms.sections.changes.paragraph1')),
      ],
    };
  }
  return {
    title: t('policies.about.title'),
    introduction: t('policies.about.introduction'),
    sections: [
      section(t('policies.about.sections.purpose.heading'), t('policies.about.sections.purpose.paragraph1')),
      section(t('policies.about.sections.learning.heading'), t('policies.about.sections.learning.paragraph1')),
      section(t('policies.about.sections.languages.heading'), t('policies.about.sections.languages.paragraph1')),
      section(t('policies.about.sections.certificates.heading'), t('policies.about.sections.certificates.paragraph1')),
    ],
  };
}

export async function generatePolicyMetadata(params: Promise<{ locale: string }>, kind: PolicyKind): Promise<Metadata> {
  const { locale: value } = await params;
  if (!isLocale(value)) notFound();
  const content = await getPolicyContent(value, kind);
  return {
    title: content.title,
    description: content.introduction,
    alternates: {
      canonical: `/${value}/${kind}`,
      languages: { en: `/en/${kind}`, vi: `/vi/${kind}` },
    },
  };
}

export async function PolicyPage({ params, kind }: { params: Promise<{ locale: string }>; kind: PolicyKind }) {
  const { locale: value } = await params;
  if (!isLocale(value)) notFound();
  const locale: Locale = value;
  const [content, t] = await Promise.all([getPolicyContent(locale, kind), getTranslations({ locale })]);
  const alternateLocale: Locale = locale === 'en' ? 'vi' : 'en';

  return (
    <>
      <a className="skip-link" href="#policy-content">
        {t('navigation.skipToContent')}
      </a>
      <main id="policy-content" tabIndex={-1} className={`site-shell ${styles.page}`} data-policy-page={kind}>
        <PublicHeader
          locale={locale}
          localeSwitch={
            <Link href={`/${alternateLocale}/${kind}`} lang={alternateLocale}>
              {t(locale === 'en' ? 'navigation.switchToVietnamese' : 'navigation.switchToEnglish')}
            </Link>
          }
        />
        <article className={styles.document} aria-labelledby="policy-title">
          <p className={styles.eyebrow}>{t('policies.localPreviewLabel')}</p>
          <h1 id="policy-title">{content.title}</h1>
          <p className={styles.introduction}>{content.introduction}</p>
          <p className={styles.updated}>{t('policies.lastUpdated')}</p>
          <div className={styles.sections}>
            {content.sections.map((section, index) => (
              <section className={styles.section} aria-labelledby={`policy-section-${index}`} key={section.heading}>
                <h2 id={`policy-section-${index}`}>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.items && (
                  <ul>
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
          <p className={styles.returnLink}>
            <Link href={`/${locale}`}>{t('navigation.home')}</Link>
          </p>
        </article>
      </main>
    </>
  );
}
