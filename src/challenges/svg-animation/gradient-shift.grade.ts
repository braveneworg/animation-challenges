import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const DURATION_MS = 400;
const CHANNEL_EPSILON = 2;
const BLUR_EPSILON = 0.05;

const numbersIn = (value: string): readonly number[] => (value.match(/-?\d*\.?\d+/g) ?? []).map(Number);

const PARTS = [
  {
    selector: '.stop-start',
    property: 'stop-color',
    rest: [56, 189, 248],
    hovered: [196, 181, 253],
    epsilon: CHANNEL_EPSILON,
  },
  {
    selector: '.stop-end',
    property: 'stop-color',
    rest: [14, 105, 233],
    hovered: [124, 58, 237],
    epsilon: CHANNEL_EPSILON,
  },
  { selector: '.halo', property: 'filter', rest: [0], hovered: [6], epsilon: BLUR_EPSILON },
] as const;

/** Grades `svg-animation/gradient-shift` from both stops, the halo and the fill of the core, on the way there and back. */
export async function grade(ctx: GradeContext): Promise<void> {
  const badge = ctx.query('.badge');
  const core = ctx.query('.core');
  const halo = ctx.query('.halo');
  if (badge === null || core === null || halo === null) {
    throw new Error('the grader needs the `.badge` drawing with `.core` and `.halo` — keep the class names');
  }
  const parts = PARTS.map((part) => {
    const el = ctx.query(part.selector);
    if (el === null) throw new Error(`the grader needs \`${part.selector}\` — keep the class name`);
    return { ...part, el };
  });
  const isNear = (value: string, expected: readonly number[], epsilon: number): boolean => {
    // `filter: none` is the same as no blur.
    if (!/^(?:none$|rgb|blur\()/.test(value)) return false;
    const actual = value === 'none' ? [0] : numbersIn(value);
    return expected.every((number, index) => Math.abs((actual[index] ?? Number.NaN) - number) <= epsilon);
  };
  const expectFill = (when: string): void => {
    const fills = [core, halo].map((el) => ctx.computed(el, 'fill'));
    ctx.expect(
      fills.every((fill) => fill.includes('#glow')),
      {
        message: `${when}, the core and the halo are filled with the gradient`,
        hint: 'Do not give `.core` or `.halo` another `fill` on hover.',
        actual: fills.join(' and '),
        expected: 'url("#glow")',
      },
    );
  };
  const expectState = (when: string, state: 'rest' | 'hovered'): void => {
    for (const { el, selector, property, epsilon, ...ends } of parts) {
      const value = ctx.computed(el, property);
      ctx.expect(isNear(value, ends[state], epsilon), {
        message: `${when}, \`${selector}\` has its ${state === 'rest' ? 'first' : 'new'} \`${property}\``,
        hint: `Set it in a rule for \`${state === 'rest' ? selector : `.badge:hover ${selector}`}\`, with the value from the table.`,
        actual: value,
        expected: property === 'filter' ? `blur(${ends[state].join()}px)` : `rgb(${ends[state].join(', ')})`,
      });
    }
  };
  const expectChange = async (when: string): Promise<void> => {
    const transitions = parts.map(({ el, property }) => cssTransitionOn(ctx.animations(el), [property]));
    for (const [index, { selector, property }] of parts.entries()) {
      const { duration, delay, easing } = transitions[index]?.effect?.getTiming() ?? {};
      ctx.expect(duration === DURATION_MS && delay === 0 && easing === 'linear', {
        message: `${when}, \`${selector}\` changes its \`${property}\` over 400ms, with \`linear\` easing`,
        hint: `Set \`transition: ${property} 400ms linear\` on \`${selector}\`, and not in the hover rule.`,
        actual: duration === undefined ? 'no transition' : `${String(duration)}ms, ${String(easing)}`,
        expected: '400ms, linear',
      });
    }
    await ctx.time.seek(DURATION_MS / 2);
    for (const { el, selector, property, rest, hovered, epsilon } of parts) {
      const middle = rest.map((value, index) => (value + (hovered[index] ?? Number.NaN)) / 2);
      const value = ctx.computed(el, property);
      ctx.expect(isNear(value, middle, epsilon), {
        message: `${when}, \`${selector}\` is halfway after 200ms`,
        hint: 'Both ends have to be of the same kind, so that there is something in between.',
        actual: value,
        expected: middle.map((number) => number.toFixed(0)).join(', '),
      });
    }
    expectFill(`${when}, halfway through`);
    await ctx.time.settle();
  };

  expectState('At rest', 'rest');
  expectFill('At rest');
  await ctx.hover(badge);
  await expectChange('On hover');
  expectState('When hovered', 'hovered');
  expectFill('When hovered');
  await ctx.unhover(badge);
  await expectChange('When the pointer leaves');
  expectState('When the pointer has left', 'rest');
}
