import { generatePolicyMetadata, PolicyPage } from '@/components/policies/policy-page';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return generatePolicyMetadata(params, 'privacy');
}

export default function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  return PolicyPage({ params, kind: 'privacy' });
}
