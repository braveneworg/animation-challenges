import type { GradeContext } from '@/sandbox/grade-context';
import { pxNumber } from '@/sandbox/grader-utils';
import { logViewTransitions, snapshotAnimations } from '@/sandbox/view-transition-log';

const DURATION_MS = 300;
const EPSILON_PX = 1.5;

interface Box {
  x: number;
  y: number;
  width: number;
}

/** Grades `view-transitions/shared-name` from the box of the `hero` group at both ends and halfway, for every avatar. */
export async function grade(ctx: GradeContext): Promise<void> {
  const thumbs = ctx.queryAll('.thumb');
  const hero = ctx.query('.hero');
  const back = ctx.query('.back');
  if (thumbs.length !== 3 || hero === null || back === null) {
    throw new Error('the grader needs the three `.thumb` buttons, `.hero` and `.back` — keep the class names');
  }
  const boxOf = (el: Element): Box => {
    const { left, top, width } = el.getBoundingClientRect();
    return { x: left, y: top, width };
  };
  const groupBox = (): Box => {
    const style = getComputedStyle(document.documentElement, '::view-transition-group(hero)');
    const { e, f } = new DOMMatrix(style.transform === 'none' ? '' : style.transform);
    return { x: e, y: f, width: pxNumber(style.width) };
  };
  const isNear = (left: Box, right: Box): boolean =>
    [left.x - right.x, left.y - right.y, left.width - right.width].every((gap) => Math.abs(gap) <= EPSILON_PX);
  const text = ({ x, y, width }: Box): string => `${width.toFixed(0)}px wide at (${x.toFixed(0)}, ${y.toFixed(0)})`;
  const animatedPictures = (): readonly string[] =>
    snapshotAnimations(ctx.animations()).map(({ effect }) =>
      effect instanceof KeyframeEffect ? (effect.pseudoElement ?? '') : '',
    );
  const groupNames = (): readonly string[] => {
    const names = animatedPictures().map((picture) => /\((.*)\)/.exec(picture)?.[1] ?? '');
    return [...new Set(names)].filter((name) => name !== 'root');
  };

  const log = logViewTransitions();
  const morph = async (when: string, pressed: Element, from: Element, to: Element): Promise<void> => {
    const already = log.started.length;
    const start = boxOf(from);
    await ctx.click(pressed);
    const transition = log.started.at(-1);
    if (log.started.length !== already + 1 || transition === undefined) {
      ctx.expect(false, {
        message: `${when} starts exactly one view transition`,
        hint: 'Leave both calls of `startViewTransition` as they are.',
      });
      return;
    }
    const problem = await transition.ready.then(
      () => '',
      (error: unknown) => String(error),
    );
    ctx.expect(problem === '', {
      message: `${when} starts a view transition that the browser can run`,
      hint: 'No two visible elements may have the same name. Take it away from the other small avatars. If the code is right, keep this browser tab in front while it is checked.',
      actual: problem,
      expected: 'no error',
    });
    if (problem !== '') return;
    const names = groupNames();
    ctx.expect(names.join() === 'hero', {
      message: `${when} gives one avatar a group of its own, called \`hero\``,
      hint: 'Set `view-transition-name: hero` on the big avatar, and on the small one that was pressed.',
      actual: names.length === 0 ? 'no groups' : names.join(', '),
      expected: 'hero',
    });
    const pictures = animatedPictures();
    ctx.expect(
      ['old', 'new'].every((side) => pictures.includes(`::view-transition-${side}(root)`)),
      {
        message: `${when} lets the rest of the page fade`,
        hint: 'Leave the pictures of `root` alone. The browser fades them by itself.',
      },
    );
    if (names.includes('hero')) {
      const end = boxOf(to);
      const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2, width: (start.width + end.width) / 2 };
      await ctx.time.seek(0);
      const first = groupBox();
      await ctx.time.seek(DURATION_MS / 2);
      const halfway = groupBox();
      ctx.expect(isNear(first, start) && isNear(halfway, middle), {
        message: `${when} moves the group from the old avatar to the new one, and changes its size on the way`,
        hint: 'Give the name to the avatar that was pressed, before `startViewTransition` is called.',
        actual: `from ${text(first)}, halfway ${text(halfway)}`,
        expected: `from ${text(start)}, halfway ${text(middle)}`,
      });
    }
    await ctx.time.settle();
    await transition.finished;
    ctx.expect(boxOf(to).width === (to === hero ? 160 : 64) && boxOf(from).width === 0, {
      message: `After that, only the ${to === hero ? 'big' : 'small'} avatar is left`,
      hint: 'Leave the functions that you pass to `startViewTransition` as they are.',
    });
  };

  const visit = async (index: number): Promise<void> => {
    const thumb = thumbs[index];
    if (thumb === undefined) return;
    await morph(`Pressing avatar ${index + 1}`, thumb, thumb, hero);
    ctx.expect(hero.textContent === thumb.textContent, {
      message: `The profile shows the initials of avatar ${index + 1}`,
      hint: 'Leave the function in `openProfile` as it is.',
    });
    await morph(`Back from avatar ${index + 1}`, back, hero, thumb);
  };
  try {
    await [1, 0, 2].reduce((previous, index) => previous.then(() => visit(index)), Promise.resolve());
  } finally {
    log.restore();
  }
}
