import {
  List,
  mount,
  openUrl,
  platform,
  signal,
  Text,
  UrlScheme,
  View,
  WebView,
  windowSize,
} from 'nsh';
import { Input } from 'nsh/base';
import { BackHandler } from 'nsh/mobile';
import { HackerNewsClient } from './lib/hn-api';
import { readerList, type Tab } from './lib/reader-list';
import { extractDomain } from './lib/utils';
import { Action } from './ui/controls';
import { Discussion } from './ui/discussion';

function App() {
  const client = new HackerNewsClient(),
    list = readerList(client);
  const selected = signal(0),
    article = signal(''),
    browserError = signal('');
  const wide = () => windowSize().width >= 768;
  function browse(url: string) {
    if (/^https?:\/\//i.test(url)) {
      browserError.set('');
      article.set(url);
    }
  }
  function address(path: string, push = true) {
    if (platform.os === 'web') UrlScheme.setUrl('#' + path, { history: push ? 'push' : 'replace' });
  }
  function selectStory(id: number) {
    if (id > 0 && Number.isSafeInteger(id)) {
      selected.set(id);
      address('/story/' + id);
    }
  }
  function back() {
    if (article()) article.set('');
    else if (selected()) {
      selected.set(0);
      address('/' + (list.tab() === 'Top' ? '' : list.tab().toLowerCase()), false);
    } else return false;
    return true;
  }
  if (platform.os === 'android' || platform.os === 'ios') BackHandler.on('press', back);
  function follow(url: string) {
    const path = url.startsWith('hnreadr:')
      ? '/' + url.replace(/^hnreadr:\/+/, '')
      : url.includes('#')
        ? url.slice(url.indexOf('#') + 1)
        : url.replace(/^https?:\/\/[^/]+/, '');
    const id = path.match(/^\/story\/(\d+)\/?$/)?.[1];
    if (id && Number.isSafeInteger(Number(id))) {
      article.set('');
      selected.set(Number(id));
      return;
    }
    const tab = (['Top', 'New', 'Best', 'Ask', 'Search'] as const).find(
      (name) => path === '/' + name.toLowerCase() || (name === 'Top' && path === '/'),
    );
    if (tab) {
      article.set('');
      selected.set(0);
      switchTab(tab, false);
    }
  }
  UrlScheme.on('open', ({ url }) => follow(url));
  UrlScheme.on('change', ({ url }) => follow(url));
  if (platform.os === 'web') follow(UrlScheme.url() || '/');
  function switchTab(tab: Tab, navigate = true) {
    if (tab === list.tab()) return;
    selected.set(0);
    list.tab.set(tab);
    if (navigate) address('/' + (tab === 'Top' ? '' : tab.toLowerCase()));
    list.reset();
  }

  return (
    <View class="flex-1 bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <View class="flex-1 flex-row" style={{ display: article() ? 'none' : 'flex' }}>
        <View
          class="flex-col bg-background border-r border-border"
          style={{
            display: selected() && !wide() ? 'none' : 'flex',
            width: wide() ? '40%' : '100%',
          }}
        >
          <View class="px-4 pt-3 flex-row justify-between items-center">
            <Text class="text-2xl font-bold text-foreground">Hacker News</Text>
            <Action label="Refresh" press={list.refresh} />
          </View>
          <View class="flex-row justify-around py-2">
            {(['Top', 'New', 'Best', 'Ask', 'Search'] as const).map((tab) => (
              <Action label={tab} active={list.tab() === tab} press={() => switchTab(tab)} />
            ))}
          </View>
          {list.tab() === 'Search' && (
            <View class="px-3 gap-1">
              <Input
                testID="query"
                class="rounded-md bg-muted text-foreground p-3"
                value={list.query()}
                placeholder="Search Hacker News"
                onChange={({ value }) => {
                  list.query.set(value);
                  list.reset(400);
                }}
              />
              <View class="flex-row">
                {(['All', 'Stories', 'Comments'] as const).map((filter) => (
                  <Action
                    label={filter}
                    active={list.filter() === filter}
                    press={() => {
                      list.filter.set(filter);
                      list.reset();
                    }}
                  />
                ))}
              </View>
              <View class="flex-row">
                {(['Relevance', 'Date'] as const).map((sort) => (
                  <Action
                    label={sort}
                    active={list.sort() === sort}
                    press={() => {
                      list.sort.set(sort);
                      list.reset();
                    }}
                  />
                ))}
              </View>
              {list.rows().length > 0 && (
                <Text class="text-muted-foreground">{list.total()} results</Text>
              )}
            </View>
          )}
          <List
            testID="stories"
            class="flex-1"
            each={list.rows()}
            keyExtractor={(row) => row.key}
            refreshing={list.busy() && !list.more()}
            onRefresh={list.refresh}
            onLoadMore={list.next}
            footer={() => (
              <View class="items-center p-3">
                {list.error() ? (
                  <View>
                    <Text class="text-foreground">{list.error()}</Text>
                    <Action
                      label="Retry"
                      press={() => (list.more() ? list.next() : list.refresh())}
                    />
                  </View>
                ) : list.busy() ? (
                  <Text class="text-muted-foreground">Loading…</Text>
                ) : list.more() ? (
                  <Action label="Load more" press={list.next} />
                ) : (
                  !list.rows().length && (
                    <Text class="text-muted-foreground">
                      {list.tab() === 'Search' && !list.query().trim()
                        ? 'Enter a search query'
                        : 'No results found'}
                    </Text>
                  )
                )}
              </View>
            )}
          >
            {(row) => (
              <View
                class={
                  selected() === row().storyId
                    ? 'gap-1 border-t border-border bg-muted p-4'
                    : 'gap-1 border-t border-border p-4'
                }
              >
                <View
                  role="button"
                  accessibilityLabel={row().title}
                  onPress={() => selectStory(row().storyId)}
                >
                  <Text class="text-lg font-semibold text-foreground">{row().title}</Text>
                  {!!row().preview && (
                    <Text class="line-clamp-3 text-foreground">{row().preview}</Text>
                  )}
                  <Text class="text-sm text-muted-foreground">{row().meta}</Text>
                </View>
                {row().url && (
                  <Text
                    role="link"
                    class="text-orange-700 dark:text-orange-400 underline"
                    onPress={() => browse(row().url!)}
                  >
                    {extractDomain(row().url!)}
                  </Text>
                )}
              </View>
            )}
          </List>
        </View>
        {selected() ? (
          <Discussion id={selected()} client={client} browse={browse} back={back} />
        ) : (
          wide() && (
            <View class="flex-1 items-center justify-center">
              <Text class="text-muted-foreground">Select a story to read its discussion</Text>
            </View>
          )
        )}
      </View>
      {!!article() && (
        <View class="flex-1 bg-background">
          <View class="flex-row items-center justify-between p-2">
            <Action label="Close article" press={back} />
            <Action
              label="Open in browser"
              press={() => {
                void openUrl(article())
                  .then((result) => {
                    if (!result.opened) browserError.set('No browser could open this article.');
                  })
                  .catch((e) => browserError.set(String(e)));
              }}
            />
          </View>
          {!!browserError() && <Text class="p-3 text-foreground">{browserError()}</Text>}
          <WebView
            class="flex-1"
            src={article()}
            onError={() => browserError.set('This page could not be displayed here.')}
          />
        </View>
      )}
    </View>
  );
}
mount(App);
