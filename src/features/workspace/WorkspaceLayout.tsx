import { Tabs } from 'radix-ui';
import { useRef, useState } from 'react';

import { clampPaneSizes } from '@/features/workspace/pane-layout';
import { PaneSplitter } from '@/features/workspace/PaneSplitter';
import { useWorkspaceStore } from '@/stores';

interface WorkspacePanes {
  brief: React.ReactNode;
  editor: React.ReactNode;
  output: React.ReactNode;
}

type MobilePane = 'brief' | 'editor' | 'output';
const MOBILE_PANES: readonly MobilePane[] = ['brief', 'editor', 'output'];

function parseMobilePane(value: string): MobilePane {
  return MOBILE_PANES.find((pane) => pane === value) ?? 'brief';
}

/** Three panes side by side with splitters between them, or three tabs on a narrow screen. */
export function WorkspaceLayout({ isDesktop, ...panes }: WorkspacePanes & { isDesktop: boolean }): React.JSX.Element {
  // Up here, so that the choice survives a visit to the wide layout.
  const [mobilePane, setMobilePane] = useState<MobilePane>('brief');
  return isDesktop ? (
    <DesktopPanes {...panes} />
  ) : (
    <MobilePanes {...panes} mobilePane={mobilePane} setMobilePane={setMobilePane} />
  );
}

function DesktopPanes({ brief, editor, output }: WorkspacePanes): React.JSX.Element {
  const paneSizes = useWorkspaceStore((state) => state.paneSizes);
  const onResize = useWorkspaceStore((state) => state.setPaneSizes);
  const sizes = clampPaneSizes(paneSizes);
  const desktopRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={desktopRef}
      className="grid h-full min-h-0"
      style={{
        gridTemplateColumns: `minmax(0, ${sizes[0]}fr) auto minmax(0, ${sizes[1]}fr) auto minmax(0, ${sizes[2]}fr)`,
      }}
    >
      <div className="border-border min-h-0 overflow-hidden rounded-md border">{brief}</div>
      <PaneSplitter index={0} sizes={sizes} onResize={onResize} containerRef={desktopRef} label="Resize brief pane" />
      <div className="min-h-0 overflow-hidden">{editor}</div>
      <PaneSplitter index={1} sizes={sizes} onResize={onResize} containerRef={desktopRef} label="Resize editor pane" />
      <div className="border-border min-h-0 overflow-hidden rounded-md border">{output}</div>
    </div>
  );
}

interface MobilePanesProps extends WorkspacePanes {
  mobilePane: MobilePane;
  setMobilePane: (pane: MobilePane) => void;
}

function MobilePanes({ brief, editor, output, mobilePane, setMobilePane }: MobilePanesProps): React.JSX.Element {
  return (
    <Tabs.Root
      value={mobilePane}
      onValueChange={(value) => setMobilePane(parseMobilePane(value))}
      className="flex h-full min-h-0 flex-col"
    >
      <Tabs.List aria-label="Workspace panes" className="border-border grid grid-cols-3 gap-1 border-b pb-1">
        <Tabs.Trigger value="brief" className="data-[state=active]:bg-accent rounded-md px-2 py-1.5 text-sm">
          Brief
        </Tabs.Trigger>
        <Tabs.Trigger value="editor" className="data-[state=active]:bg-accent rounded-md px-2 py-1.5 text-sm">
          Editor
        </Tabs.Trigger>
        <Tabs.Trigger value="output" className="data-[state=active]:bg-accent rounded-md px-2 py-1.5 text-sm">
          Output
        </Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="brief" forceMount className="min-h-0 flex-1 data-[state=inactive]:hidden">
        {brief}
      </Tabs.Content>
      <Tabs.Content value="editor" forceMount className="min-h-0 flex-1 data-[state=inactive]:hidden">
        {editor}
      </Tabs.Content>
      <Tabs.Content
        value="output"
        forceMount
        inert={mobilePane === 'output' ? undefined : true}
        className={
          mobilePane === 'output'
            ? 'min-h-0 flex-1'
            : 'pointer-events-none absolute -left-[200vw] h-96 w-full overflow-hidden'
        }
      >
        {output}
      </Tabs.Content>
    </Tabs.Root>
  );
}
