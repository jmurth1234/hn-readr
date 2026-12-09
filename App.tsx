import { mount, openUrl, platform, signal, Text, UrlScheme, View, WebView, windowSize } from 'nsh';
import { ResizablePanel, ResizablePanelGroup, Toolbar } from 'nsh/base';
import { BackHandler } from 'nsh/mobile';
import { HackerNewsClient } from './lib/hn-api';
import { feedTabs, readerList, type Tab } from './lib/reader-list';
import { Action } from './ui/controls';
import { PhoneReader } from './ui/phone-reader';
import { Feed } from './ui/feed';
import { Discussion } from './ui/discussion';

function App() {
  const client = new HackerNewsClient();
  if (
    (platform.os === 'android' || platform.os === 'ios') &&
    platform.idiom === 'phone' &&
    (platform.os === 'ios' || windowSize().width < 768)
  ) {
    return <PhoneReader client={client} />;
  }
  const list = readerList(client);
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
    const tab = feedTabs.find(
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
      <View
        class="flex-1"
        style={{ display: article() ? 'none' : 'flex', flexDirection: 'column' }}
      >
        <ResizablePanelGroup
          class="flex-1"
          handleClass="bg-border group-hover:bg-primary group-active:bg-primary"
          handleAccessibilityLabel="Resize feed and discussion"
        >
          <ResizablePanel
            visible={wide() || !selected()}
            size={wide() ? 360 : undefined}
            minSize={280}
            class="bg-background"
          >
            <Feed
              list={list}
              selected={selected()}
              selectStory={selectStory}
              switchTab={switchTab}
              browse={browse}
            />
          </ResizablePanel>
          <ResizablePanel visible={wide() || !!selected()} minSize={300} class="bg-background">
            {selected() ? (
              <Discussion
                id={selected()}
                client={client}
                onStory={list.updateStory}
                browse={browse}
                back={back}
              />
            ) : (
              wide() && (
                <View class="flex-1 items-center justify-center">
                  <Text class="text-muted-foreground">Select a story to read its discussion</Text>
                </View>
              )
            )}
          </ResizablePanel>
        </ResizablePanelGroup>
      </View>
      {!!article() && (
        <View class="flex-1 bg-background">
          <Toolbar
            accessibilityLabel="Article"
            class="min-h-14 flex-row items-center justify-between px-3 bg-card border-b border-border"
          >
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
          </Toolbar>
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
