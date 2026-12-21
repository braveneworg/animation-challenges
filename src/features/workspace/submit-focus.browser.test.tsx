import { screen } from '@testing-library/react';
import { page, userEvent } from '@vitest/browser/context';
import { expect, it } from 'vitest';

import { renderApp } from '@/test/app-harness';

it.each(['css-transitions/hover-lift', 'accessibility/focus-disclosure'])(
  'keeps the keyboard focus on Submit while and after %s is graded',
  async (challengeId) => {
    await page.viewport(1280, 800);
    renderApp({ path: `/challenges/${challengeId}` });
    const submit = await screen.findByRole('button', { name: 'Submit' });
    submit.focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('button', { name: 'Grading…' });
    await screen.findByRole('button', { name: 'Submit' }, { timeout: 20_000 });
    expect(document.activeElement).toBe(submit);
  },
  40_000,
);
