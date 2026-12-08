import { Text } from 'nsh';
import { Button, Link, Radio, RadioGroup, Toolbar } from 'nsh/base';
import { extractDomain } from '../lib/utils';
import { textRuns } from '../lib/hn-text-formatter';

export function Action(props: { label: string; press: () => void }) {
  return (
    <Button
      accessibilityLabel={props.label}
      onPress={props.press}
      class="items-center justify-center rounded-md px-3 py-2 hover:bg-muted active:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Text class="text-sm font-medium text-foreground">{props.label}</Text>
    </Button>
  );
}

export function ChoiceGroup<T extends string>(props: {
  label: string;
  options: readonly T[];
  value: T;
  change: (value: T) => void;
}) {
  return (
    <RadioGroup accessibilityLabel={props.label} axis="horizontal" class="flex-row gap-1">
      {props.options.map((option) => (
        <Radio
          checked={props.value === option}
          onChange={() => props.change(option)}
          class="px-3 py-2 rounded-md checked:bg-accent hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Text
            class={
              props.value === option
                ? 'text-sm font-semibold text-primary'
                : 'text-sm text-muted-foreground'
            }
          >
            {option}
          </Text>
        </Radio>
      ))}
    </RadioGroup>
  );
}

export function PaneHeader(props: { title: string; refresh: () => void; back?: () => void }) {
  return (
    <Toolbar
      accessibilityLabel={props.title}
      class="min-h-14 flex-row items-center gap-2 px-3 bg-card border-b border-border"
    >
      {props.back && <Action label="Back" press={props.back} />}
      <Text class="flex-1 text-lg font-semibold text-foreground">{props.title}</Text>
      <Action label="Refresh" press={props.refresh} />
    </Toolbar>
  );
}

export function ArticleLink(props: { url: string; browse: (url: string) => void }) {
  return (
    <Link
      href={props.url}
      openWith="app"
      onOpen={({ href }) => props.browse(href)}
      class="self-start py-1 rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Text class="text-sm font-medium text-primary underline">{extractDomain(props.url)}</Text>
    </Link>
  );
}

export function RichText(props: { html: string; browse: (url: string) => void }) {
  return (
    <Text class="text-base text-foreground">
      {textRuns(props.html).map((run) => (
        <Text
          style={{
            fontWeight: run.bold ? 'bold' : undefined,
            fontStyle: run.italic ? 'italic' : undefined,
            fontFamily: run.code ? 'monospace' : undefined,
            textDecorationLine: run.link ? 'underline' : undefined,
          }}
          onPress={run.link ? () => props.browse(run.link!) : undefined}
        >
          {run.text}
        </Text>
      ))}
    </Text>
  );
}
