import { afterEach, expect, test } from 'vitest';

import { challenge as focusDisclosure } from '@/challenges/accessibility/focus-disclosure';
import { runGrade } from '@/runner/run-grade';

const fixtures: HTMLElement[] = [];

afterEach(() => {
  for (const el of fixtures.splice(0)) el.remove();
});

function addInput(): HTMLInputElement {
  const input = document.createElement('input');
  document.body.append(input);
  fixtures.push(input);
  return input;
}

test('grading gives the keyboard focus back to where it was', async () => {
  const input = addInput();
  input.focus();
  const report = await runGrade({ challenge: focusDisclosure, files: focusDisclosure.solution });
  expect(report.passed).toBe(true);
  expect(document.activeElement).toBe(input);
}, 20_000);

test('grading gives the focus back to the element that had it last, not to the one at the start', async () => {
  const atStart = addInput();
  const later = addInput();
  atStart.focus();
  const grading = runGrade({ challenge: focusDisclosure, files: focusDisclosure.solution });
  later.focus();
  await grading;
  expect(document.activeElement).toBe(later);
}, 20_000);

test('grading gives the focus back to another frame, such as the preview, that had it last', async () => {
  const submit = addInput();
  const preview = document.createElement('iframe');
  preview.srcdoc = '<input>';
  const loaded = new Promise((resolve) => preview.addEventListener('load', resolve));
  document.body.append(preview);
  fixtures.push(preview);
  await loaded;
  submit.focus();
  const grading = runGrade({ challenge: focusDisclosure, files: focusDisclosure.solution });
  preview.contentDocument?.querySelector('input')?.focus();
  await grading;
  expect(document.activeElement).toBe(preview);
}, 20_000);
