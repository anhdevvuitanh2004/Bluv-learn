import { generatePolicyMetadata, PolicyPage } from '@/components/policies/policy-page';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return generatePolicyMetadata(params, 'about');
}

export default function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  return PolicyPage({ params, kind: 'about' });
}
