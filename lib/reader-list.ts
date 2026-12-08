import { signal } from 'nsh';
import type { AlgoliaHit, HackerNewsClient, Story, StoryFeedKind } from './hn-api';
import { htmlToPreviewText, decodeHtmlEntities } from './hn-text-formatter';
import { formatNumber, formatTimeAgo } from './utils';

export const feedTabs = ['Top', 'New', 'Best', 'Ask', 'Search'] as const;
export type Tab = (typeof feedTabs)[number];
export type Filter = 'All' | 'Stories' | 'Comments';
export type Sort = 'Relevance' | 'Date';
export type Row = ReturnType<typeof storyRow>;

export function metadata(author?: string, time?: number, points?: number, comments?: number) {
  return [
    author || 'unknown',
    time && formatTimeAgo(time),
    points != null && formatNumber(points) + ' points',
    comments != null && formatNumber(comments) + ' comments',
  ]
    .filter(Boolean)
    .join(' · ');
}

function storyRow(story: Story) {
  return {
    key: String(story.id),
    storyId: story.id,
    title: decodeHtmlEntities(story.title || 'Untitled'),
    url: story.url,
    preview: '',
    meta: metadata(story.by, story.time, story.score, story.descendants),
  };
}

function searchRow(hit: AlgoliaHit): Row {
  const comment = hit._tags?.includes('comment');
  return {
    key: hit.objectID,
    storyId: comment ? (hit.story_id ?? 0) : Number(hit.objectID),
    title: decodeHtmlEntities((comment ? hit.story_title : hit.title) || 'Untitled'),
    url: comment ? undefined : hit.url,
    preview: htmlToPreviewText(hit.comment_text || ''),
    meta: metadata(
      hit.author,
      hit.created_at_i,
      hit.points,
      comment ? undefined : hit.num_comments,
    ),
  };
}

export function readerList(client: HackerNewsClient, initialTab: Tab = 'Top') {
  const tab = signal<Tab>(initialTab),
    query = signal(''),
    filter = signal<Filter>('All'),
    sort = signal<Sort>('Relevance');
  const rows = signal<Row[]>([]),
    busy = signal(false),
    error = signal(''),
    more = signal(false);
  const total = signal(0);
  let page = 0,
    generation = 0,
    debounce: ReturnType<typeof setTimeout> | undefined;

  async function load(next: number, version: number) {
    busy.set(true);
    error.set('');
    try {
      let items: Row[], hasMore: boolean;
      if (tab() === 'Search') {
        const tags = { All: '(story,comment)', Stories: 'story', Comments: 'comment' }[filter()];
        const result = await client.search({
          query: query().trim(),
          tags,
          sortByDate: sort() === 'Date',
          page: next,
        });
        if (version !== generation) return;
        items = result.hits.map(searchRow);
        hasMore = next + 1 < result.nbPages;
        total.set(result.nbHits);
      } else {
        const result = await client.listStories(tab().toLowerCase() as StoryFeedKind, {
          page: next,
          pageSize: 30,
        });
        if (version !== generation) return;
        items = result.items.map(storyRow);
        hasMore = result.hasNextPage;
      }
      rows.set(next ? [...rows(), ...items] : items);
      page = next;
      more.set(hasMore);
    } catch (e) {
      if (version === generation) error.set(String(e));
    } finally {
      if (version === generation) busy.set(false);
    }
  }

  function reset(delay = 0, keepRows = false) {
    const version = ++generation;
    clearTimeout(debounce);
    if (!keepRows) rows.set([]);
    more.set(false);
    error.set('');
    total.set(0);
    if (tab() === 'Search' && !query().trim()) {
      busy.set(false);
      return;
    }
    busy.set(true);
    if (delay) debounce = setTimeout(() => load(0, version), delay);
    else void load(0, version);
  }
  function next() {
    if (more() && !busy()) void load(page + 1, generation);
  }
  function refresh() {
    client.clearCache();
    reset(0, true);
  }
  function updateStory(story: Story) {
    const key = String(story.id);
    rows.update((current) => current.map((row) => (row.key === key ? storyRow(story) : row)));
  }
  reset();
  return {
    updateStory,
    tab,
    query,
    filter,
    sort,
    rows,
    busy,
    error,
    more,
    total,
    reset,
    next,
    refresh,
  };
}
