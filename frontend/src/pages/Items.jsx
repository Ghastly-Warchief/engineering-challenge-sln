import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FixedSizeList as List } from 'react-window';
import { useData } from '../state/DataContext';

const ROW_HEIGHT = 44;
const VIEWPORT_HEIGHT = 480;
const PAGE_SIZE = 50;

function useDebounced(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

function Items() {
  const { items, total, page, limit, fetchItems } = useData();
  const [query, setQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const debouncedQuery = useDebounced(query, 400);

  // Memory-leak fix:
  //   - unmountControllerRef: aborts the in-flight fetch on unmount, so a
  //     slow request never resolves into a setState on a torn-down tree.
  //   - mountedRef: closes the tiny race where the response arrives but
  //     the .then microtask hasn't run yet at unmount; AbortController
  //     can't help past that point, the flag can.
  //   - requestIdRef: discards stale responses when a newer query lands
  //     first. Not a leak, but related correctness.
  // We intentionally do NOT abort on dep change — mid-flight aborts on
  // every keystroke poison the dev proxy and the request was about to
  // land anyway.
  const requestIdRef = useRef(0);
  const unmountControllerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedQuery]);

  useEffect(() => {
    mountedRef.current = true;
    unmountControllerRef.current = new AbortController();
    return () => {
      mountedRef.current = false;
      unmountControllerRef.current.abort();
    };
  }, []);

  useEffect(() => {
    const myId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    fetchItems({
      q: debouncedQuery,
      page: currentPage,
      limit: PAGE_SIZE,
      signal: unmountControllerRef.current?.signal,
    })
      .then(() => {
        if (!mountedRef.current) return;
        if (myId !== requestIdRef.current) return;
        setLoading(false);
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        if (myId !== requestIdRef.current) return;
        if (err.name === 'AbortError') return;
        setError(err.message || 'Failed to load items');
        setLoading(false);
      });
  }, [fetchItems, debouncedQuery, currentPage]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(total / (limit || PAGE_SIZE))),
    [total, limit],
  );

  const Row = ({ index, style }) => {
    const item = items[index];
    if (!item) return null;
    return (
      <li
        style={{ ...style, listStyle: 'none', padding: '0 12px', borderBottom: '1px solid #eee', display: 'flex', alignItems: 'center' }}
      >
        <Link to={`/items/${item.id}`} style={{ flex: 1, textDecoration: 'none', color: '#1f6feb' }}>
          {item.name}
        </Link>
        <span style={{ color: '#666', fontSize: 12 }}>{item.category}</span>
      </li>
    );
  };

  return (
    <main style={{ padding: 16, maxWidth: 720, margin: '0 auto' }}>
      <h1 style={{ marginTop: 0 }}>Items</h1>

      <label htmlFor="search" style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
        Search
      </label>
      <input
        id="search"
        type="search"
        value={query}
        placeholder="Search by name…"
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search items by name"
        style={{
          width: '100%',
          padding: '8px 12px',
          marginBottom: 12,
          border: '1px solid #ccc',
          borderRadius: 6,
          fontSize: 14,
          boxSizing: 'border-box',
        }}
      />

      <div
        aria-live="polite"
        aria-atomic="true"
        style={{ fontSize: 12, color: '#555', marginBottom: 8 }}
      >
        {loading
          ? 'Loading items…'
          : error
            ? `Error: ${error}`
            : `${total} item${total === 1 ? '' : 's'} found${debouncedQuery ? ` for "${debouncedQuery}"` : ''}`}
      </div>

      {loading && items.length === 0 ? (
        <ul style={{ padding: 0, margin: 0 }} aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <li
              key={i}
              style={{
                listStyle: 'none',
                height: ROW_HEIGHT,
                margin: '4px 0',
                background: 'linear-gradient(90deg,#f0f0f0,#e6e6e6,#f0f0f0)',
                backgroundSize: '200% 100%',
                animation: 'skeleton 1.2s ease-in-out infinite',
                borderRadius: 6,
              }}
            />
          ))}
          <style>{`@keyframes skeleton { 0%{background-position:200% 0} 100%{background-position:-200% 0} }`}</style>
        </ul>
      ) : items.length === 0 ? (
        <p>No items match your search.</p>
      ) : (
        <List
          height={Math.min(VIEWPORT_HEIGHT, items.length * ROW_HEIGHT)}
          itemCount={items.length}
          itemSize={ROW_HEIGHT}
          width="100%"
          outerElementType="ul"
          style={{ padding: 0, margin: 0, border: '1px solid #eee', borderRadius: 6 }}
        >
          {Row}
        </List>
      )}

      <nav
        aria-label="Pagination"
        style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, justifyContent: 'space-between' }}
      >
        <button
          type="button"
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          disabled={page <= 1 || loading}
          aria-label="Previous page"
        >
          ← Prev
        </button>
        <span style={{ fontSize: 13, color: '#444' }}>
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          disabled={page >= totalPages || loading}
          aria-label="Next page"
        >
          Next →
        </button>
      </nav>
    </main>
  );
}

export default Items;
