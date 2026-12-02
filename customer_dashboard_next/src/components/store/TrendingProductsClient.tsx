'use client';

import React from 'react';
import CuratedCollectionListingClient from './CuratedCollectionListingClient';

export default function TrendingProductsClient() {
  return (
    <CuratedCollectionListingClient
      endpoint="homepage/trending/all/"
      basePath="/trending"
      breadcrumbLabel="Trending Products"
      pillLabel="Trending Now"
      pillIcon="trending"
      defaultTitle="Trending Products"
      defaultSubtitle="Discover what dental professionals are shopping for."
      defaultBadgeText="TRENDING"
      itemName="Trending Products"
      emptyTitle="No Trending Products Found"
    />
  );
}
