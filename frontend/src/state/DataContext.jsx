import React, { createContext, useCallback, useContext, useState } from 'react';

const DataContext = createContext();

export function DataProvider({ children }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);

  const fetchItems = useCallback(async ({ q = '', page: nextPage = 1, limit: nextLimit = 50, signal } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    params.set('page', String(nextPage));
    params.set('limit', String(nextLimit));

    const res = await fetch(`/api/items?${params.toString()}`, { signal });
    if (!res.ok) throw new Error(`Failed to fetch items: ${res.status}`);
    const json = await res.json();

    setItems(json.items);
    setTotal(json.total);
    setPage(json.page);
    setLimit(json.limit);
    return json;
  }, []);

  return (
    <DataContext.Provider value={{ items, total, page, limit, fetchItems }}>
      {children}
    </DataContext.Provider>
  );
}

export const useData = () => useContext(DataContext);
