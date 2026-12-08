import { List, Text, View } from 'nsh';
import { Button, Input, Tab as FeedTab, Tabs } from 'nsh/base';
import { feedTabs, type Tab, type readerList } from '../lib/reader-list';
import { Action, ArticleLink, ChoiceGroup, PaneHeader } from './controls';

export function Feed(props: {
  list: ReturnType<typeof readerList>;
  selected: number;
  phone?: boolean;
  selectStory: (id: number) => void;
  switchTab: (tab: Tab) => void;
  browse: (url: string) => void;
}) {
  const list = props.list;
  return (
    <View class="flex-1">
      {!props.phone && <PaneHeader title="Hacker News" refresh={list.refresh} />}
      {!props.phone && (
        <Tabs
          accessibilityLabel="Hacker News feeds"
          orientation="horizontal"
          class="flex-row px-2 bg-card border-b border-border"
          indicatorClass="bottom-0 h-[2px] bg-primary"
        >
          {feedTabs.map((tab) => (
            <FeedTab
              selected={list.tab() === tab}
              onPress={() => props.switchTab(tab)}
              class="flex-1 items-center justify-center py-3 rounded-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Text
                class={
                  list.tab() === tab
                    ? 'text-sm font-semibold text-primary'
                    : 'text-sm font-medium text-muted-foreground'
                }
              >
                {tab}
              </Text>
            </FeedTab>
          ))}
        </Tabs>
      )}
      {list.tab() === 'Search' && (
        <View class="px-3 py-2 gap-1 border-b border-border">
          <Input
            testID="query"
            returnKeyType="search"
            class="rounded-md bg-muted text-foreground p-3"
            value={list.query()}
            placeholder="Search Hacker News"
            onChange={({ value }) => {
              list.query.set(value);
              list.reset(400);
            }}
          />
          <ChoiceGroup
            label="Result type"
            options={['All', 'Stories', 'Comments'] as const}
            value={list.filter()}
            change={(value) => {
              list.filter.set(value);
              list.reset();
            }}
          />
          <ChoiceGroup
            label="Sort results"
            options={['Relevance', 'Date'] as const}
            value={list.sort()}
            change={(value) => {
              list.sort.set(value);
              list.reset();
            }}
          />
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
                <Action label="Retry" press={() => (list.more() ? list.next() : list.refresh())} />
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
              props.selected === row().storyId
                ? 'gap-1 border-b border-border bg-accent px-4 py-3'
                : 'gap-1 border-b border-border px-4 py-3'
            }
          >
            <Button
              class="items-start rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
              accessibilityLabel={row().title}
              onPress={() => props.selectStory(row().storyId)}
            >
              <Text class="text-base font-semibold text-foreground">{row().title}</Text>
              {!!row().preview && <Text class="line-clamp-3 text-foreground">{row().preview}</Text>}
              <Text class="text-sm text-muted-foreground">{row().meta}</Text>
            </Button>
            {row().url && <ArticleLink url={row().url!} browse={props.browse} />}
          </View>
        )}
      </List>
    </View>
  );
}
