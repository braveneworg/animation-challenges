import { fireEvent, screen, waitFor } from '@testing-library/react';
import { page } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';

import { renderApp } from '@/test/app-harness';

const HOVER_LIFT = '/challenges/css-transitions/hover-lift';

describe('workspace mobile layout (390px)', () => {
  it('shows the segmented pane tab bar and the symbol toolbar, keeping panes mounted across switches', async () => {
    await page.viewport(390, 844);
    renderApp({ path: HOVER_LIFT });
    const briefTab = await screen.findByRole('tab', { name: 'Brief' });
    expect(screen.getByRole('tab', { name: 'Editor' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Output' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Editor' }));
    expect(await screen.findByRole('toolbar', { name: /editor symbols/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy();
    fireEvent.click(briefTab);
    // The editor pane stays mounted (parity: no state loss when flipping tabs). It is hidden from
    // the accessibility tree while inactive, so assert against the DOM, not a role query:
    expect(document.querySelector('[role="toolbar"]')).toBeTruthy();
    await page.viewport(1280, 800);
  }, 40_000);
});

describe('workspace layout breakpoint transition', () => {
  it('keeps the live preview frame working after crossing the 768px breakpoint', async () => {
    await page.viewport(1280, 800);
    renderApp({ path: HOVER_LIFT });
    fireEvent.click(await screen.findByRole('button', { name: 'Run' }));
    const desktopYours = await screen.findByLabelText('Your output');
    await waitFor(
      () => {
        const iframe = desktopYours.querySelector('iframe');
        expect(iframe?.contentDocument?.querySelector('.card')).toBeTruthy();
      },
      { timeout: 20_000 },
    );

    // Crossing the breakpoint swaps the desktop grid for the mobile Tabs.Root tree (WorkspaceLayout's
    // `isDesktop` branch): React unmounts the old output container div — and the iframe attached to
    // it — out from under `usePreviewFrame`, whose mount effect never re-runs on its own. Wait for
    // the mobile tab bar (a marker that only exists once `isDesktop` has actually flipped and React
    // has committed the new tree) before re-querying the container.
    await page.viewport(390, 844);
    await screen.findByRole('tab', { name: 'Output' });
    const mobileYours = await screen.findByLabelText('Your output');
    expect(mobileYours).not.toBe(desktopYours);
    await waitFor(
      () => {
        const iframe = mobileYours.querySelector('iframe');
        expect(iframe?.contentDocument?.querySelector('.card')).toBeTruthy();
      },
      { timeout: 20_000 },
    );
    await page.viewport(1280, 800);
  }, 40_000);

  it('keeps the selected tab when the window is widened and narrowed again', async () => {
    await page.viewport(390, 844);
    renderApp({ path: HOVER_LIFT });
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Output' }));
    expect(screen.getByRole('tab', { name: 'Output' }).getAttribute('aria-selected')).toBe('true');

    await page.viewport(1280, 800);
    await waitFor(() => expect(screen.queryByRole('tab', { name: 'Brief' })).toBeNull());
    await page.viewport(390, 844);

    const outputTab = await screen.findByRole('tab', { name: 'Output' });
    expect(outputTab.getAttribute('aria-selected')).toBe('true');
    await page.viewport(1280, 800);
  }, 40_000);
});
