import { openUrl, platform, signal, Text, UrlScheme, View, WebView } from 'nsh';
import { createNavStack, NavPage, NavStack } from 'nsh/base';
import { TabBar } from 'nsh/mobile';
import type { HackerNewsClient } from '../lib/hn-api';
import { feedTabs, readerList, type Tab } from '../lib/reader-list';
import { extractDomain } from '../lib/utils';
import { Action } from './controls';
import { Discussion } from './discussion';
import { Feed } from './feed';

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
  const current = signal<Tab>('Top');
  const feeds = feedTabs.map((tab) => ({
    tab,
    model: signal(tab === 'Top' ? readerList(client, tab) : null),
  }));
  const stack = createNavStack<Route>(['feed']);
  function select(tab: Tab) {
    const feed = feeds[feedTabs.indexOf(tab)];
    if (!feed.model()) feed.model.set(readerList(client, tab));
    current.set(tab);
  }
  function browse(url: string) {
    if (/^https?:\/\//i.test(url)) stack.push({ article: url });
  }
  UrlScheme.on('open', ({ url }) => {
    const path = url.replace(/^hnreadr:\/+/, '').replace(/\/$/, '');
    const id = path.match(/^story\/(\d+)$/)?.[1];
    if (id && Number(id) > 0 && Number.isSafeInteger(Number(id))) {
      stack.setRoutes(['feed', { story: Number(id) }]);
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
      <NavStack class="flex-1" state={stack}>
        {(route) => {
          if (route === 'feed')
            return (
              <NavPage
                title={current() === 'Top' ? 'Hacker News' : current()}
                headerClass="bg-background text-foreground tint-primary"
              >
                <View class="flex-1 bg-background">
                  {feeds.map((feed) => (
                    <View
                      class="flex-1 flex-col"
                      style={{ display: current() === feed.tab ? 'flex' : 'none' }}
                    >
                      {feed.model() && (
                        <Feed
                          phone
                          list={feed.model()!}
                          selected={0}
                          selectStory={(story) => stack.push({ story })}
                          browse={browse}
                          switchTab={select}
                        />
                      )}
                    </View>
                  ))}
                  <TabBar
                    items={items}
                    selectedIndex={feedTabs.indexOf(current())}
                    onChange={({ index }) => {
                      if (feedTabs[index]) select(feedTabs[index]);
                    }}
                  />
                </View>
              </NavPage>
            );
          if ('story' in route)
            return (
              <NavPage title="Discussion" headerClass="bg-background text-foreground tint-primary">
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
                  onError={() => error.set('This page could not be displayed here.')}
                />
              </View>
            </NavPage>
          );
        }}
      </NavStack>
    </View>
  );
}
