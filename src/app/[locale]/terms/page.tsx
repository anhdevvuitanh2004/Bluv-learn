import { generatePolicyMetadata, PolicyPage } from '@/components/policies/policy-page';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return generatePolicyMetadata(params, 'terms');
}

export default function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  return PolicyPage({ params, kind: 'terms' });
}
