import { fireEvent, screen, waitFor } from '@testing-library/react';
import { page } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';

import { challenge as calmParallax } from '@/challenges/accessibility/calm-parallax';
import { useWorkspaceStore } from '@/stores';
import { renderApp } from '@/test/app-harness';

async function clearChallenge(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Clear and mark unsolved' }));
}

describe('Clear and the last submission', () => {
  it('discards a submission that is still being graded', async () => {
    await page.viewport(1280, 800);
    const { repository } = renderApp({ path: '/challenges/css-transitions/hover-lift' });
    fireEvent.click(await screen.findByRole('button', { name: 'Submit' }));
    // The preview and the hidden grading frame.
    await waitFor(() => expect(document.querySelectorAll('iframe').length).toBe(2), { timeout: 10_000 });
    await clearChallenge();
    await waitFor(() => expect(document.querySelectorAll('iframe').length).toBe(1), { timeout: 20_000 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await repository.listAttempts('css-transitions/hover-lift')).toEqual([]);
    expect(screen.getByText('Submit to see graded results here.')).toBeTruthy();
  }, 40_000);

  it('withdraws passed checks whose rubric was not confirmed yet', async () => {
    await page.viewport(1280, 800);
    renderApp({ path: `/challenges/${calmParallax.id}` });
    // The workspace reads its drafts when it mounts, which is after the router has loaded the page.
    for (const [path, contents] of Object.entries(calmParallax.solution)) {
      useWorkspaceStore.getState().setDraftFile(calmParallax.id, path, contents);
    }
    fireEvent.click(await screen.findByRole('button', { name: 'Submit' }));
    await screen.findByText(/confirm the rubric below/i, {}, { timeout: 20_000 });
    await clearChallenge();
    await waitFor(() => expect(screen.queryByText(/confirm the rubric below/i)).toBeNull());
    expect(screen.getByText('Submit to see graded results here.')).toBeTruthy();
  }, 40_000);
});
