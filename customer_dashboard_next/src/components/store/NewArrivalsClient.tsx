'use client';

import React from 'react';
import CuratedCollectionListingClient from './CuratedCollectionListingClient';

export default function NewArrivalsClient() {
  return (
    <CuratedCollectionListingClient
      endpoint="homepage/new-arrivals/"
      basePath="/new-arrivals"
      breadcrumbLabel="New Arrivals"
      pillLabel="Latest Additions"
      pillIcon="sparkles"
      defaultTitle="New Arrivals"
      defaultSubtitle="Explore the latest additions to our dental catalogue."
      defaultBadgeText="NEW ARRIVAL"
      itemName="New Arrivals"
      emptyTitle="No New Arrivals Found"
    />
  );
}
