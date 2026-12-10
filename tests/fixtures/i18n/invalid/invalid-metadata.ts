export const metadata = {
  title: 'Hardcoded page title',
  description: 'Hardcoded page description',
};

export async function generateMetadata() {
  const locale = 'vi';
  return {
    description: `Hardcoded page description for ${locale}`,
  };
}
