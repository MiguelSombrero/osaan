import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { GetSkillsParams } from '@/api/generated/skills/skills.schemas';
import { Order } from '@/types';

const DEBOUNCE_MS = 500;

// Exported defaults - single source of truth for backend default values
export const DEFAULT_PAGE = 0;
export const DEFAULT_SIZE = 20;
export const DEFAULT_ORDER: Order = 'asc';

/**
 * Unified hook for managing skill list search parameters (search, pagination, sort).
 * URL is the single source of truth - all state is read directly from URL params.
 * No external store needed - URL already provides persistence and state management.
 */
export const useSkillSearchParams = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  // Extract URL params (single source of truth)
  const searchParam = searchParams.get('search') ?? '';
  const pageParam = searchParams.get('page');
  const sizeParam = searchParams.get('size');
  const orderParam = searchParams.get('order') as Order | null;

  // Parse with defaults
  const parsedPage = pageParam !== null ? Number(pageParam) : DEFAULT_PAGE;
  const parsedSize = sizeParam !== null ? Number(sizeParam) : DEFAULT_SIZE;
  const page = !Number.isNaN(parsedPage) ? parsedPage : DEFAULT_PAGE;
  const size = !Number.isNaN(parsedSize) ? parsedSize : DEFAULT_SIZE;
  const order = orderParam ?? DEFAULT_ORDER;

  // Local state only for debouncing search term
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState(searchParam);
  const previousSearchRef = useRef(searchParam);

  // Debounce search term from URL
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchParam);
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [searchParam]);

  // Reset page to 0 when search term changes
  useEffect(() => {
    if (
      previousSearchRef.current !== debouncedSearchTerm &&
      debouncedSearchTerm !== previousSearchRef.current
    ) {
      if (page !== DEFAULT_PAGE) {
        setSearchParams(
          prev => {
            prev.delete('page');
            return prev;
          },
          { replace: true }
        );
      }
      previousSearchRef.current = debouncedSearchTerm;
    }
  }, [debouncedSearchTerm, page, setSearchParams]);

  // Update functions - only modify URL
  const updateSearch = (term: string) => {
    setSearchParams(
      prev => {
        if (term) {
          prev.set('search', term);
        } else {
          prev.delete('search');
        }
        return prev;
      },
      { replace: true }
    );
  };

  // `replace` for a move the user did not make, so Back does not return to the page that was left
  const updatePage = (newPage: number, { replace = false } = {}) => {
    setSearchParams(
      prev => {
        // Only add page to URL if it's not the default
        if (newPage === DEFAULT_PAGE) {
          prev.delete('page');
        } else {
          prev.set('page', String(newPage));
        }
        return prev;
      },
      { replace }
    );
  };

  const updateSize = (newSize: number) => {
    setSearchParams(prev => {
      // Only add size to URL if it's not the default
      if (newSize === DEFAULT_SIZE) {
        prev.delete('size');
      } else {
        prev.set('size', String(newSize));
      }
      // Reset page when changing page size
      prev.delete('page');
      return prev;
    });
  };

  const toggleSort = () => {
    const newOrder = order === 'asc' ? 'desc' : 'asc';
    setSearchParams(prev => {
      // Only add order to URL if it's not the default
      if (newOrder === DEFAULT_ORDER) {
        prev.delete('order');
      } else {
        prev.set('order', newOrder);
      }
      return prev;
    });
  };

  const params = useMemo(
    () => skillsParams(debouncedSearchTerm, page, size, order),
    [debouncedSearchTerm, page, size, order]
  );

  return {
    // Query parameters of GET /v1/skills, also the skills query key
    params,
    // Search
    searchTerm: searchParam,
    debouncedSearchTerm,
    updateSearch,
    // Pagination
    page,
    size,
    updatePage,
    updateSize,
    // Sort
    order,
    toggleSort,
  };
};

/**
 * GET /v1/skills parameters for the list state. A parameter equal to the backend's
 * default is left out, so requests stay short and equal states share a query key.
 */
export function skillsParams(
  query: string,
  page: number,
  size: number,
  order: Order
): GetSkillsParams {
  return {
    ...(query.trim() !== '' && { query }),
    ...(page !== DEFAULT_PAGE && { page }),
    ...(size !== DEFAULT_SIZE && { size }),
    ...(order !== DEFAULT_ORDER && { sort: [`name,${order}`] }),
  };
}
