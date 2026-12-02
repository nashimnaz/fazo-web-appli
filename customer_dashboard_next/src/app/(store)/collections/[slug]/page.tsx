import { notFound } from 'next/navigation';
import { serverFetch } from '@/lib/server-api';
import CuratedCollectionListingClient from '@/components/store/CuratedCollectionListingClient';
import type { CustomSection } from '@/components/store/CustomProductSections';

export default async function CustomCollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const endpoint = `homepage/custom-product-sections/by-slug/${encodeURIComponent(slug)}/`;
  const result = await serverFetch<CustomSection>(endpoint, { revalidate: 0 });
  if (!result.success || !result.data) notFound();

  const { settings } = result.data;
  return (
    <CuratedCollectionListingClient
      key={slug}
      initialCollection={result.data}
      endpoint={endpoint}
      basePath={`/collections/${settings.slug}`}
      breadcrumbLabel={settings.title}
      pillLabel="Collection"
      defaultTitle={settings.title}
      defaultSubtitle={settings.subtitle}
      defaultBadgeText=""
      itemName="Products"
      emptyTitle="No products found"
    />
  );
}
