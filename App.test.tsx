import { expect, open, test } from 'nsh/test';

const story = {
  id: 1,
  type: 'story',
  title: 'A test story',
  url: 'https://example.org/article',
  kids: [3],
  score: 10,
  descendants: 2,
  by: 'alice',
};
const network = {
  '*/topstories.json': { body: [1] },
  '*/newstories.json': { body: [2] },
  '*/beststories.json': { body: [2] },
  '*/askstories.json': { body: [2] },
  '*/item/1.json': { body: story },
  '*/item/2.json': { body: { id: 2, title: 'Another story', type: 'story' } },
  '*tags=comment%2Cstory_1': {
    body: {
      nbPages: 1,
      hits: [
        { objectID: '3', parent_id: 1, author: 'bob', comment_text: 'First comment' },
        { objectID: '4', parent_id: 3, author: 'pat', comment_text: 'A nested reply' },
      ],
    },
  },
  '*query=rust*': {
    body: {
      nbHits: 1,
      nbPages: 1,
      hits: [
        {
          objectID: '4',
          story_id: 1,
          story_title: 'Found discussion',
          _tags: ['comment'],
          comment_text: 'A match',
        },
      ],
    },
  },
};

test('reads a thread on a phone, collapses replies, opens an article and returns', async () => {
  const app = await open('./App.tsx', { network });
  await app.waitFor('A test story');
  await app.press('A test story');
  await app.waitFor('A nested reply');
  await app.press('bob · 1 reply [−]');
  expect(app.texts()).not.toContain('A nested reply');
  await app.press('bob · 1 reply [+]');
  await app.waitFor('A nested reply');
  await app.press('example.org');
  await app.back();
  await app.waitFor('A nested reply');
  await app.back();
  await app.waitFor('A test story');
});

test('keeps the open discussion when a phone unfolds and folds', async () => {
  const app = await open('./App.tsx', { width: 390, height: 844, network });
  await app.waitFor('A test story');
  await app.press('A test story');
  await app.waitFor('A nested reply');
  await app.press('bob · 1 reply [−]');
  await app.setViewport(950, 669);
  await app.waitFor('id:stories');
  expect(app.layout('id:feed-pane')!.width).toBe(475);
  await app.waitFor('bob · 1 reply [+]');
  await app.setViewport(390, 844);
  await app.waitFor('bob · 1 reply [+]');
  await app.back();
  await app.waitFor('A test story');
});

test('places both panes outside the horizontal hinge in tabletop pose', async () => {
  const app = await open('./App.tsx', {
    width: 669,
    height: 950,
    network,
    host: { params: { feedTab: 'New' } },
    reservedRegions: [
      {
        kind: 'division',
        bounds: {
          origin: { x: 0, y: 440 },
          size: { width: 669, height: 48 },
        },
      },
    ],
  });
  await app.waitFor('Another story');
  expect(app.layout('id:feed-pane')!.height).toBe(440);
  expect(app.layout('id:detail-pane')!.y).toBe(488);
});

test('returns to the same feed position after folding', async () => {
  const ids = Array.from({ length: 30 }, (_, index) => index + 1);
  const app = await open('./App.tsx', {
    width: 950,
    height: 669,
    host: { params: { feedTab: 'Top' } },
    network: {
      '*/topstories.json': { body: ids },
      '*/item/*.json': (request) => {
        const id = Number(request.url.match(/item\/(\d+)/)?.[1]);
        return { body: { id, title: 'Story ' + id, type: 'story' } };
      },
    },
  });
  await app.waitFor('Story 1');
  const initial = app.layout('Story 8')!.y;
  await app.scroll('id:stories', 620);
  const before = app.layout('Story 8')!.y;
  expect(before).toBeLessThan(initial);
  await app.setViewport(390, 844);
  await app.setViewport(950, 669);
  expect(app.layout('Story 8')!.y).toBe(before);
});

test('switches between the story feeds', async () => {
  const app = await open('./App.tsx', { network, platform: 'linux' });
  for (const tab of ['New', 'Best', 'Ask']) {
    await app.press(tab);
    await app.waitFor('Another story');
    expect(
      app.requests().some((req) => req.url.endsWith('/' + tab.toLowerCase() + 'stories.json')),
    ).toBe(true);
  }
});

test('opens a search result alongside the list on a tablet', async () => {
  const app = await open('./App.tsx', { width: 1000, network, colorScheme: 'dark' });
  await app.openWithUrl('hnreadr://search');
  await app.type('id:query', 'rust');
  await app.press('Comments');
  await app.press('Date');
  await app.waitFor('Found discussion');
  await app.waitUntil(() =>
    app
      .requests()
      .some(
        (req) =>
          req.url.includes('/search_by_date?') &&
          req.url.includes('query=rust') &&
          req.url.includes('tags=comment'),
      ),
  );
  await app.press('Found discussion');
  await app.waitFor('A nested reply');
  expect(app.texts()).toContain('Found discussion');
});

test('paginates a feed, retries a failed refresh and replaces stale rows', async () => {
  let loads = 0;
  const ids = Array.from({ length: 31 }, (_, index) => index + 1);
  const app = await open('./App.tsx', {
    network: {
      '*/topstories.json': () => {
        loads++;
        if (loads === 2) return { status: 400 };
        return { body: loads === 1 ? ids : [50] };
      },
      '*/item/*.json': (req) => {
        const id = Number(req.url.match(/item\/(\d+)/)?.[1]);
        return { body: { id, type: 'story', title: 'Story ' + id } };
      },
    },
  });
  await app.waitFor('Story 1');
  await app.scroll('id:stories', 4000);
  await app.waitUntil(() => app.requests().some((req) => req.url.endsWith('/item/31.json')));
  await app.scroll('id:stories', -6000);
  await app.drag('id:stories', { y: 180 });
  await app.scroll('id:stories', 4000);
  await app.waitFor('Retry');
  await app.press('Retry');
  await app.waitFor('Story 50');
  expect(app.texts()).not.toContain('Story 1');
});

test('opens a story deep link and falls back to Firebase for its replies', async () => {
  const app = await open('./App.tsx', {
    platform: 'android',
    urlScheme: 'hnreadr://story/1',
    network: {
      ...network,
      '*tags=comment%2Cstory_1': { status: 400 },
      '*/item/3.json': { body: { id: 3, type: 'comment', text: 'Firebase reply' } },
    },
  });
  await app.waitFor('Firebase reply');
  await app.back();
  await app.waitFor('A test story');
  expect(app.texts()).not.toContain('Firebase reply');
});

test('exposes named tabs, search options, and links in a resizable layout', async () => {
  const app = await open('./App.tsx', { network, width: 1000, platform: 'linux' });
  await app.waitFor('A test story');
  expect(app.accessibility('role:tab[Top]')?.selected).toBe(true);
  const before = app.layout('id:stories')!.width;
  await app.drag('Resize feed and discussion', { x: 80 });
  expect(app.layout('id:stories')!.width).toBeGreaterThan(before);
  await app.press('role:tab[Search]');
  expect(app.accessibility('role:tab[Search]')?.selected).toBe(true);
  await app.press('role:radio[Comments]');
  expect(app.accessibility('role:radio[Comments]')?.checked).toBe('true');
  await app.press('role:tab[Top]');
  await app.waitFor('role:link[example.org]');
  await app.setViewport(390, 844);
  await app.press('A test story');
  await app.waitFor('A nested reply');
  await app.press('role:link[example.org]');
  await app.waitFor('Close article');
});

test('refreshing a discussion updates the story metadata in its feed', async () => {
  let reads = 0;
  const app = await open('./App.tsx', {
    network: {
      ...network,
      '*/item/1.json': () => ({ body: { ...story, score: ++reads === 1 ? 10 : 14 } }),
    },
  });
  await app.waitFor('A test story');
  await app.press('A test story');
  await app.waitFor('A nested reply');
  await app.drag('id:comments', { y: 180 });
  await app.waitFor('alice · 14 points · 2 comments');
  await app.back();
  await app.waitFor('alice · 14 points · 2 comments');
});
