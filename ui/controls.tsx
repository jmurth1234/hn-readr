import { Text, View } from 'nsh';
import { textRuns } from '../lib/hn-text-formatter';

export function Action(props: { label: string; press: () => void; active?: boolean }) {
  return (
    <View
      role="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: !!props.active }}
      class={
        props.active ? 'px-3 py-2 rounded-md bg-orange-700' : 'px-3 py-2 rounded-md active:bg-muted'
      }
      onPress={props.press}
    >
      <Text class={props.active ? 'text-white font-semibold' : 'text-foreground'}>
        {props.label}
      </Text>
    </View>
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
