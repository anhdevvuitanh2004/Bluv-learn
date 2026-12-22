'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { isBookQueryWithinLimit } from './search';

type OverviewSearchState = {
  query: string;
  hasSubmitted: boolean;
  submit(query: string, accepted: boolean): void;
};

const OverviewSearchContext = createContext<OverviewSearchState | null>(null);

export function OverviewSearchProvider({ initialQuery, children }: { initialQuery: string; children: ReactNode }) {
  const [query, setQuery] = useState(initialQuery);
  const [hasSubmitted, setHasSubmitted] = useState(initialQuery.length > 0 && isBookQueryWithinLimit(initialQuery));
  const value: OverviewSearchState = {
    query,
    hasSubmitted,
    submit(nextQuery, accepted) {
      setQuery(nextQuery);
      setHasSubmitted(accepted);
    },
  };
  return <OverviewSearchContext.Provider value={value}>{children}</OverviewSearchContext.Provider>;
}

export function useOverviewSearch(): OverviewSearchState {
  const value = useContext(OverviewSearchContext);
  if (!value) throw new Error('Overview search must be used inside its provider.');
  return value;
}
