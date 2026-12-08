import { computed, effect, List, signal, Text, View } from 'nsh';
import { flattenVisibleComments, replaceCommentSubtree } from '../lib/comment-tree';
import { decodeHtmlEntities } from '../lib/hn-text-formatter';
import type { CommentNode, HackerNewsClient, Story } from '../lib/hn-api';
import { metadata } from '../lib/reader-list';
import { extractDomain } from '../lib/utils';
import { Action, RichText } from './controls';

export function Discussion(props: {
  id: number;
  client: HackerNewsClient;
  browse: (url: string) => void;
  back: () => void;
}) {
  const story = signal<Story | null>(null),
    tree = signal<CommentNode | null>(null);
  const collapsed = signal(new Set<number>()),
    error = signal(''),
    loading = signal(true),
    reload = signal(0);
  const expanded = signal(new Set<number>());
  const fetching = signal(new Set<number>());
  let revision = 0;
  const visible = computed(() => flattenVisibleComments(tree(), collapsed()));
  effect(() => {
    revision++;
    expanded.set(new Set());
    fetching.set(new Set());
    const id = props.id;
    reload();
    let current = true;
    story.set(null);
    tree.set(null);
    collapsed.set(new Set());
    error.set('');
    loading.set(true);
    async function fetchDiscussion() {
      try {
        const item = await props.client.getItem<Story>(id);
        if (!current) return;
        if (!item || item.deleted || item.dead) throw new Error('This story is unavailable.');
        story.set(item);
        if (item.kids?.length) {
          const comments = await props.client.getCommentsTreeFast(id);
          if (current) tree.set(comments);
        }
      } catch (e) {
        if (current) error.set(String(e));
      } finally {
        if (current) loading.set(false);
      }
    }
    void fetchDiscussion();
    return () => {
      current = false;
    };
  });
  function toggle(id: number) {
    const ids = new Set(collapsed());
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    collapsed.set(ids);
  }
  async function loadBranch(id: number) {
    if (fetching().has(id)) return;
    const version = revision;
    fetching.update((ids) => new Set([...ids, id]));
    try {
      const branch = await props.client.getCommentsTree(id, { depth: 10, maxNodes: 500 });
      if (version !== revision) return;
      if (branch) tree.update((root) => root && replaceCommentSubtree(root, id, branch));
      expanded.update((ids) => new Set([...ids, id]));
    } catch (e) {
      if (version === revision) error.set(String(e));
    } finally {
      if (version === revision)
        fetching.update((ids) => new Set([...ids].filter((key) => key !== id)));
    }
  }
  function refresh() {
    props.client.clearCache();
    reload.update((n) => n + 1);
  }
  return (
    <View class="flex-1 bg-background">
      <View class="flex-row items-center justify-between border-b border-border px-2">
        <Action label="Back" press={props.back} />
        <Text class="font-semibold text-foreground">Discussion</Text>
        <Action label="Refresh" press={refresh} />
      </View>
      <List
        class="flex-1"
        each={visible()}
        keyExtractor={(row) => String(row.comment.id)}
        refreshing={loading()}
        onRefresh={refresh}
        header={() => (
          <View class="gap-2 p-4">
            <Text class="text-2xl font-bold text-foreground">
              {decodeHtmlEntities(story()?.title || '')}
            </Text>
            {story() && (
              <Text class="text-muted-foreground">
                {metadata(story()?.by, story()?.time, story()?.score, story()?.descendants)}
              </Text>
            )}
            {story()?.url && (
              <Action
                label={extractDomain(story()!.url!)}
                press={() => props.browse(story()!.url!)}
              />
            )}
            {story()?.text && <RichText html={story()!.text!} browse={props.browse} />}
            {loading() ? (
              <Text class="text-muted-foreground">Loading discussion…</Text>
            ) : error() ? (
              <Text class="text-foreground">{error()}</Text>
            ) : (
              !visible().length && <Text class="text-muted-foreground">No comments yet</Text>
            )}
          </View>
        )}
      >
        {(row) => (
          <View
            class="p-3 gap-1 border-t border-border"
            style={{ marginLeft: Math.min(row().depth, 6) * 12 }}
          >
            <View
              role="button"
              accessibilityState={{ expanded: !collapsed().has(row().comment.id) }}
              onPress={() => toggle(row().comment.id)}
            >
              <Text class="font-semibold text-muted-foreground">
                {metadata(row().comment.by, row().comment.time) +
                  (row().comment.replyCount
                    ? ' · ' +
                      row().comment.replyCount +
                      (row().comment.replyCount === 1 ? ' reply' : ' replies')
                    : '') +
                  (collapsed().has(row().comment.id) ? ' [+]' : ' [−]')}
              </Text>
            </View>
            {!collapsed().has(row().comment.id) && (
              <RichText html={row().comment.text || '[deleted]'} browse={props.browse} />
            )}
            {row().depth >= 6 &&
              row().comment.children.length > 0 &&
              !collapsed().has(row().comment.id) &&
              !expanded().has(row().comment.id) && (
                <Action
                  label={fetching().has(row().comment.id) ? 'Loading replies…' : 'Load full thread'}
                  press={() => {
                    void loadBranch(row().comment.id);
                  }}
                />
              )}
          </View>
        )}
      </List>
    </View>
  );
}
