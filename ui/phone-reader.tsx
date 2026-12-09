import {
  horizontalSizeClass,
  host,
  openUrl,
  platform,
  reservedRegions,
  signal,
  Text,
  UrlScheme,
  View,
  WebView,
} from 'nsh';
import { createNavStack, NavPage, NavStack } from 'nsh/base';
import { TabBar } from 'nsh/mobile';
import type { HackerNewsClient } from '../lib/hn-api';
import { feedTabs, readerList, type Tab } from '../lib/reader-list';
import { extractDomain } from '../lib/utils';
import { Action, PaneHeader } from './controls';
import { Discussion } from './discussion';
import { Feed } from './feed';
import { preserveArticlePosition } from './article-position';

type Route = 'feed' | { story: number } | { article: string };

const symbols = ['house.fill', 'clock', 'star.fill', 'questionmark.circle', 'magnifyingglass'];
const drawables = [
  'ic_menu_view',
  'ic_menu_recent_history',
  'btn_star_big_on',
  'ic_menu_help',
  'ic_menu_search',
];
const items = feedTabs.map((title, i) => ({
  title,
  icon: platform.os === 'ios' ? symbols[i] : 'android:' + drawables[i],
}));

export function PhoneReader(props: { client: HackerNewsClient }) {
  const { client } = props;
  const hostTab = feedTabs.find((tab) => tab === host.params.feedTab);
  const current = signal<Tab>(hostTab ?? 'Top');
  const feeds = feedTabs.map((tab) => ({
    tab,
    model: signal(tab === current() ? readerList(client, tab) : null),
  }));
  const stack = createNavStack<Route>(['feed']);
  const wide = () => platform.os === 'ios' && horizontalSizeClass() === 'regular';
  const fold = () => reservedRegions().find(({ kind }) => kind === 'division')?.bounds;
  const tabletop = () => {
    const bounds = fold();
    return !!bounds && bounds.size.width > bounds.size.height;
  };
  const split = () => wide() || tabletop();
  const detail = () => stack.routes().length > 1;
  function feedStyle() {
    if (!split()) return { flex: 1, display: detail() ? ('none' as const) : ('flex' as const) };
    const bounds = fold();
    if (!bounds) return { width: '50%' as const };
    return tabletop()
      ? { height: bounds.origin.y, marginBottom: bounds.size.height }
      : { width: bounds.origin.x, marginRight: bounds.size.width };
  }
  function selectStory(story: number) {
    stack.setRoutes(['feed', { story }]);
  }
  function selectedStory() {
    const route = stack.routes()[1];
    return route && typeof route === 'object' && 'story' in route ? route.story : 0;
  }
  function select(tab: Tab) {
    const feed = feeds[feedTabs.indexOf(tab)];
    if (!feed.model()) feed.model.set(readerList(client, tab));
    if (tab !== current()) stack.popToRoot();
    current.set(tab);
  }
  function browse(url: string) {
    if (/^https?:\/\//i.test(url)) stack.push({ article: url });
  }
  UrlScheme.on('open', ({ url }) => {
    const path = url.replace(/^hnreadr:\/+/, '').replace(/\/$/, '');
    const id = path.match(/^story\/(\d+)$/)?.[1];
    if (id && Number(id) > 0 && Number.isSafeInteger(Number(id))) {
      selectStory(Number(id));
    } else {
      const tab = feedTabs.find((name) => name.toLowerCase() === path || (!path && name === 'Top'));
      if (tab) {
        stack.popToRoot();
        select(tab);
      }
    }
  });
  return (
    <View class="flex-1 bg-background">
      <View class="flex-1" style={{ flexDirection: tabletop() ? 'column' : 'row' }}>
        <View
          testID="feed-pane"
          style={feedStyle()}
          class="bg-background pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)]"
        >
          {feeds.map((feed) => (
            <View class="flex-1" style={{ display: current() === feed.tab ? 'flex' : 'none' }}>
              {feed.model() && (
                <View class="flex-1">
                  <PaneHeader
                    title={feed.tab === 'Top' ? 'Hacker News' : feed.tab}
                    refresh={feed.model()!.refresh}
                  />
                  <Feed
                    phone
                    list={feed.model()!}
                    selected={selectedStory()}
                    selectStory={selectStory}
                    browse={browse}
                    switchTab={select}
                  />
                </View>
              )}
            </View>
          ))}
        </View>
        <View
          testID="detail-pane"
          class="flex-1"
          style={{ display: split() || detail() ? 'flex' : 'none' }}
        >
          <NavStack class="flex-1" state={stack}>
            {(route) => {
              if (route === 'feed')
                return (
                  <NavPage
                    title={split() ? 'Discussion' : current()}
                    headerClass="bg-background text-foreground tint-primary"
                  >
                    <View class="flex-1 bg-background items-center justify-center">
                      <Text class="text-muted-foreground">
                        Select a story to read its discussion
                      </Text>
                    </View>
                  </NavPage>
                );
              if ('story' in route)
                return (
                  <NavPage
                    title="Discussion"
                    headerClass="bg-background text-foreground tint-primary"
                  >
                    <Discussion
                      id={route.story}
                      client={client}
                      browse={browse}
                      onStory={(story) => feeds.forEach((feed) => feed.model()?.updateStory(story))}
                    />
                  </NavPage>
                );
              const error = signal('');
              return (
                <NavPage
                  title={extractDomain(route.article)}
                  headerClass="bg-background text-foreground tint-primary"
                  ios={{ headerRightSymbol: 'safari' }}
                  headerRight={
                    <Action
                      label="Open in browser"
                      press={() => {
                        void openUrl(route.article)
                          .then((result) => {
                            if (!result.opened) error.set('No browser could open this article.');
                          })
                          .catch((e) => error.set(String(e)));
                      }}
                    />
                  }
                >
                  <View class="flex-1 bg-background">
                    {!!error() && <Text class="p-3 text-foreground">{error()}</Text>}
                    <WebView
                      class="flex-1"
                      src={route.article}
                      injectedJavaScript={
                        platform.os === 'ios' ? preserveArticlePosition : undefined
                      }
                      onError={() => error.set('This page could not be displayed here.')}
                    />
                  </View>
                </NavPage>
              );
            }}
          </NavStack>
        </View>
      </View>
      {!hostTab && (
        <TabBar
          accessibilityLabel="Hacker News feeds"
          items={items}
          selectedIndex={feedTabs.indexOf(current())}
          onChange={({ index }) => {
            if (feedTabs[index]) select(feedTabs[index]);
          }}
        />
      )}
    </View>
  );
}
