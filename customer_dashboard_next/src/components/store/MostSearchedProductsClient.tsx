'use client';

import React from 'react';
import CuratedCollectionListingClient from './CuratedCollectionListingClient';

export default function MostSearchedProductsClient() {
  return (
    <CuratedCollectionListingClient
      endpoint="homepage/most-searched/all/"
      basePath="/most-searched"
      breadcrumbLabel="Most Searched Products"
      pillLabel="Most Searched"
      pillIcon="search"
      defaultTitle="Most Searched Products"
      defaultSubtitle="Discover the dental products professionals are searching for."
      defaultBadgeText="MOST SEARCHED"
      itemName="Most Searched Products"
      emptyTitle="No Most Searched Products Found"
    />
  );
}
