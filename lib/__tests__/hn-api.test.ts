import { describe, expect, test } from 'nsh/test';
import { HackerNewsClient } from '../hn-api';

type TestFetch = typeof fetch & { calls: string[] };

function recordFetch(handler: (url: string, options?: unknown) => Promise<unknown>): TestFetch {
  const calls: string[] = [];
  return Object.assign((url: string, options?: unknown) => {
    calls.push(url);
    return handler(url, options);
  }, { calls }) as unknown as TestFetch;
}

/** Create a mock fetch that returns predefined responses */
function createMockFetch(responses: Record<string, any>) {
  return recordFetch((url: string) => {
    for (const [pattern, data] of Object.entries(responses)) {
      if (url.includes(pattern)) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(data),
        });
      }
    }
    return Promise.resolve({
      ok: false,
      status: 404,
      json: () => Promise.resolve(null),
    });
  });
}

function createClient(mockFetch: typeof fetch, opts = {}) {
  return new HackerNewsClient({
    fetchImpl: mockFetch,
    timeoutMs: 5000,
    cacheTtlMs: 100, // short TTL for tests
    cacheMaxEntries: 10,
    maxConcurrency: 2,
    ...opts,
  });
}

describe('LruCache behavior (via HackerNewsClient)', () => {
  test('returns cached value without re-fetching', async () => {
    const mockFetch = createMockFetch({ 'item/1.json': { id: 1, type: 'story', title: 'Test' } });
    const client = createClient(mockFetch);

    const first = await client.getItem(1);
    const second = await client.getItem(1);

    expect(first).toEqual(second);
    expect(mockFetch.calls).toHaveLength(1);
  });

  test('re-fetches after TTL expires', async () => {
    const mockFetch = createMockFetch({ 'item/1.json': { id: 1, type: 'story', title: 'Test' } });
    const client = createClient(mockFetch, { cacheTtlMs: 50 });

    await client.getItem(1);
    await new Promise((r) => setTimeout(r, 60));
    await client.getItem(1);

    expect(mockFetch.calls).toHaveLength(2);
  });

  test('clearCache empties both caches', async () => {
    const mockFetch = createMockFetch({
      'item/1.json': { id: 1, type: 'story' },
      'topstories.json': [1, 2, 3],
    });
    const client = createClient(mockFetch);

    await client.getItem(1);
    await client.getStoryIds('top');
    client.clearCache();

    await client.getItem(1);
    await client.getStoryIds('top');

    // Each should have been called twice (before and after clear)
    expect(mockFetch.calls).toHaveLength(4);
  });
});

describe('Semaphore behavior (via HackerNewsClient)', () => {
  test('limits concurrent operations', async () => {
    let concurrent = 0;
    let maxConcurrent = 0;

    const slowFetch = recordFetch((url: string) => {
      concurrent++;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      return new Promise<Response>((resolve) => {
        setTimeout(() => {
          concurrent--;
          resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve({ id: 1, type: 'story' }),
          } as Response);
        }, 20);
      });
    });

    const client = createClient(slowFetch, { maxConcurrency: 2, cacheTtlMs: 0 });

    await Promise.all([
      client.getItem(1),
      client.getItem(2),
      client.getItem(3),
      client.getItem(4),
    ]);

    expect(maxConcurrent).toBeLessThanOrEqual(2);
  });
});

describe('fetchJson retry behavior', () => {
  test('retries on 500+ status codes', async () => {
    let callCount = 0;
    const mockFetch = recordFetch((_url: string, _opts: any) => {
      callCount++;
      if (callCount < 3) {
        return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve(null) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ id: 1 }),
      });
    });

    const client = createClient(mockFetch);
    const result = await client.getItem(1);
    expect(result).toEqual({ id: 1 });
    expect(callCount).toBe(3);
  });

  test('does NOT retry on 4xx', async () => {
    const mockFetch = recordFetch(() =>
      Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve(null) }),
    );

    const client = createClient(mockFetch);
    await expect(client.getItem(1)).rejects.toThrow('HTTP 404');
    expect(mockFetch.calls).toHaveLength(1);
  });

  test('throws after exhausting retries on server errors', async () => {
    const mockFetch = recordFetch(() =>
      Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve(null) }),
    );

    const client = createClient(mockFetch);
    await expect(client.getItem(1)).rejects.toThrow('HTTP 503');
    // 1 initial + 2 retries = 3 calls
    expect(mockFetch.calls).toHaveLength(3);
  });
});

describe('HackerNewsClient.getItem', () => {
  test('fetches the correct Firebase URL', async () => {
    const mockFetch = createMockFetch({ 'item/42.json': { id: 42, type: 'story' } });
    const client = createClient(mockFetch);

    await client.getItem(42);

    expect(mockFetch.calls[0]).toContain('item/42.json');
  });
});

describe('HackerNewsClient.getUser', () => {
  test('URL-encodes the user id', async () => {
    const mockFetch = createMockFetch({
      'user/user%20name.json': { id: 'user name', karma: 100 },
    });
    const client = createClient(mockFetch);

    await client.getUser('user name');

    const calledUrl = mockFetch.calls[0];
    expect(calledUrl).toContain('user/user%20name.json');
  });
});

describe('HackerNewsClient.getStoryIds', () => {
  test('fetches correct endpoint for each feed kind', async () => {
    const mockFetch = createMockFetch({ 'topstories.json': [1, 2, 3] });
    const client = createClient(mockFetch);

    const ids = await client.getStoryIds('top');
    expect(ids).toEqual([1, 2, 3]);
  });

  test('caches story IDs across calls', async () => {
    const mockFetch = createMockFetch({ 'topstories.json': [1, 2] });
    const client = createClient(mockFetch);

    await client.getStoryIds('top');
    await client.getStoryIds('top');
    // Should only fetch once due to caching
    expect(mockFetch.calls).toHaveLength(1);
  });

  test('re-fetches after clearCache', async () => {
    const mockFetch = createMockFetch({ 'topstories.json': [1, 2] });
    const client = createClient(mockFetch);

    await client.getStoryIds('top');
    client.clearCache();
    await client.getStoryIds('top');
    expect(mockFetch.calls).toHaveLength(2);
  });
});

describe('HackerNewsClient.listStories', () => {
  test('paginates correctly', async () => {
    const storyIds = Array.from({ length: 100 }, (_, i) => i + 1);
    const responses: Record<string, any> = { 'topstories.json': storyIds };
    for (let i = 1; i <= 100; i++) {
      responses[`item/${i}.json`] = { id: i, type: 'story', title: `Story ${i}` };
    }
    const mockFetch = createMockFetch(responses);
    const client = createClient(mockFetch);

    const page0 = await client.listStories('top', { page: 0, pageSize: 10 });
    expect(page0.items).toHaveLength(10);
    expect(page0.hasNextPage).toBe(true);
    expect(page0.page).toBe(0);
    expect(page0.items[0].id).toBe(1);

    const page1 = await client.listStories('top', { page: 1, pageSize: 10 });
    expect(page1.items[0].id).toBe(11);
  });

  test('preserves ordering from story ID list', async () => {
    const responses: Record<string, any> = {
      'topstories.json': [3, 1, 2],
      'item/3.json': { id: 3, type: 'story' },
      'item/1.json': { id: 1, type: 'story' },
      'item/2.json': { id: 2, type: 'story' },
    };
    const mockFetch = createMockFetch(responses);
    const client = createClient(mockFetch);

    const result = await client.listStories('top', { page: 0, pageSize: 10 });
    expect(result.items.map((s) => s.id)).toEqual([3, 1, 2]);
  });
});

describe('HackerNewsClient.search', () => {
  test('constructs correct Algolia URL', async () => {
    const mockFetch = createMockFetch({
      'search?': { hits: [], page: 0, nbHits: 0, nbPages: 0, hitsPerPage: 20 },
    });
    const client = createClient(mockFetch);

    await client.search({ query: 'react', tags: 'story', page: 0 });

    const calledUrl = mockFetch.calls[0];
    expect(calledUrl).toContain('hn.algolia.com/api/v1/search?');
    expect(calledUrl).toContain('query=react');
    expect(calledUrl).toContain('tags=story');
  });

  test('uses search_by_date endpoint when sortByDate is true', async () => {
    const mockFetch = createMockFetch({
      'search_by_date?': { hits: [], page: 0, nbHits: 0, nbPages: 0, hitsPerPage: 20 },
    });
    const client = createClient(mockFetch);

    await client.search({ query: 'test', sortByDate: true });

    const calledUrl = mockFetch.calls[0];
    expect(calledUrl).toContain('search_by_date');
  });

  test('passes additionalParams', async () => {
    const mockFetch = createMockFetch({
      'search?': { hits: [], page: 0, nbHits: 0, nbPages: 0, hitsPerPage: 20 },
    });
    const client = createClient(mockFetch);

    await client.search({ query: '', additionalParams: { typoTolerance: 'false' } });

    const calledUrl = mockFetch.calls[0];
    expect(calledUrl).toContain('typoTolerance=false');
  });
});

describe('HackerNewsClient.searchUserStories/Comments/All', () => {
  test('searchUserStories uses correct tags', async () => {
    const mockFetch = createMockFetch({
      'search?': { hits: [], page: 0, nbHits: 0, nbPages: 0, hitsPerPage: 20 },
    });
    const client = createClient(mockFetch);

    await client.searchUserStories('pg');

    const calledUrl = mockFetch.calls[0];
    expect(calledUrl).toContain('tags=author_pg%2Cstory');
  });

  test('searchUserComments uses correct tags and sortByDate', async () => {
    const mockFetch = createMockFetch({
      'search_by_date?': { hits: [], page: 0, nbHits: 0, nbPages: 0, hitsPerPage: 20 },
    });
    const client = createClient(mockFetch);

    await client.searchUserComments('dang');

    const calledUrl = mockFetch.calls[0];
    expect(calledUrl).toContain('tags=author_dang%2Ccomment');
    expect(calledUrl).toContain('search_by_date');
  });

  test('searchUserAll uses OR tag for story/comment', async () => {
    const mockFetch = createMockFetch({
      'search?': { hits: [], page: 0, nbHits: 0, nbPages: 0, hitsPerPage: 20 },
    });
    const client = createClient(mockFetch);

    await client.searchUserAll('pg');

    const calledUrl = mockFetch.calls[0];
    expect(calledUrl).toContain('author_pg');
    expect(calledUrl).toContain('story%2Ccomment');
  });
});

describe('HackerNewsClient.getCommentsTree', () => {
  test('builds a comment tree from a story root', async () => {
    const responses: Record<string, any> = {
      'item/100.json': { id: 100, type: 'story', title: 'Story', kids: [1] },
      'item/1.json': { id: 1, type: 'comment', text: 'c1', kids: [2] },
      'item/2.json': { id: 2, type: 'comment', text: 'c2', kids: [] },
    };
    const mockFetch = createMockFetch(responses);
    const client = createClient(mockFetch);

    const tree = await client.getCommentsTree(100);
    expect(tree).not.toBeNull();
    expect(tree!.id).toBe(100);
    expect(tree!.children).toHaveLength(1);
    expect(tree!.children[0].id).toBe(1);
    expect(tree!.children[0].children[0].id).toBe(2);
  });

  test('respects depth limit', async () => {
    const responses: Record<string, any> = {
      'item/100.json': { id: 100, type: 'story', kids: [1] },
      'item/1.json': { id: 1, type: 'comment', kids: [2] },
      'item/2.json': { id: 2, type: 'comment', kids: [3] },
      'item/3.json': { id: 3, type: 'comment', kids: [] },
    };
    const mockFetch = createMockFetch(responses);
    const client = createClient(mockFetch);

    const tree = await client.getCommentsTree(100, { depth: 1 });
    expect(tree!.children[0].id).toBe(1);
    // depth=1 means children at depth 0 can fetch kids, but depth 1 cannot
    expect(tree!.children[0].children).toHaveLength(1);
    expect(tree!.children[0].children[0].children).toHaveLength(0);
  });

  test('returns null for non-existent root', async () => {
    const mockFetch = createMockFetch({ 'item/999.json': null });
    const client = createClient(mockFetch);

    const tree = await client.getCommentsTree(999);
    expect(tree).toBeNull();
  });

  test('returns empty tree for story with no kids', async () => {
    const mockFetch = createMockFetch({
      'item/100.json': { id: 100, type: 'story', title: 'No comments' },
    });
    const client = createClient(mockFetch);

    const tree = await client.getCommentsTree(100);
    expect(tree).not.toBeNull();
    expect(tree!.children).toHaveLength(0);
    expect(tree!.replyCount).toBe(0);
  });
});

describe('HackerNewsClient.watchUpdates', () => {
  test('calls callback and can be cancelled', async () => {
    const mockFetch = createMockFetch({
      'updates.json': { items: [1, 2], profiles: ['user1'] },
    });
    const client = createClient(mockFetch);
    const calls: unknown[] = [];
    const callback = (value: unknown) => calls.push(value);

    const cancel = client.watchUpdates(callback, 50);

    await new Promise((r) => setTimeout(r, 30));
    expect(calls[0]).toEqual({ items: [1, 2], profiles: ['user1'] });

    cancel();
    const callCountAfterCancel = calls.length;
    await new Promise((r) => setTimeout(r, 100));
    expect(calls.length).toBe(callCountAfterCancel);
  });
});
