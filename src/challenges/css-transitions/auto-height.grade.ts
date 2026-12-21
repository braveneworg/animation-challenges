import type { GradeContext } from '@/sandbox/grade-context';
import { cssTransitionOn } from '@/sandbox/grader-utils';

const HEIGHT_EPSILON_PX = 1;
const SETTLE_EPSILON_PX = 2;
const MID_FLIGHT_MARGIN_PX = 4;

/**
 * Grades `css-transitions/auto-height`: opening the disclosure should animate `grid-template-rows`
 * from `0fr` to `1fr` continuously — never `height: auto`, which the starter uses and which is not
 * interpolated by default, so it snaps instead of gliding.
 */
export async function grade(ctx: GradeContext): Promise<void> {
  const trigger = ctx.query('.trigger');
  const panel = ctx.query('.panel');
  const panelInner = ctx.query('.panel-inner');
  if (trigger === null || panel === null || panelInner === null) {
    throw new Error(
      'the grader needs `.trigger`, `.panel`, and `.panel-inner` from the starter markup — keep the class names',
    );
  }

  ctx.expectClose(panelInner.getBoundingClientRect().height, 0, HEIGHT_EPSILON_PX, {
    message: 'The panel starts fully collapsed',
    hint: 'The closed row track should be `grid-template-rows: 0fr` before `.open` is added, and the inner element needs `overflow: hidden` to shrink to it and clip its text.',
  });

  const fullHeight = panelInner.scrollHeight;

  await ctx.click(trigger);

  const transition = cssTransitionOn(ctx.animations(panel), ['grid-template-rows']);
  ctx.expect(transition !== null, {
    message: 'Opening starts a transition on `grid-template-rows`',
    hint: 'By default `height: auto` cannot be transitioned — animate `grid-template-rows` from `0fr` to `1fr` instead.',
    actual: ctx.animations(panel).length === 0 ? 'no animations on .panel' : 'animations on other properties only',
    expected: 'a CSS transition on grid-template-rows',
  });
  const duration = transition === null ? null : ctx.timingOf(transition).duration;
  ctx.expect(duration === 300, {
    message: 'The row track transition runs over exactly 300ms',
    hint: 'Give the `grid-template-rows` transition a duration of 300ms.',
    actual: duration === null || typeof duration !== 'number' ? 'no grid-template-rows transition' : `${duration}ms`,
    expected: '300ms',
  });

  await ctx.time.seek(150);
  const midHeight = panelInner.getBoundingClientRect().height;
  const lowerBound = MID_FLIGHT_MARGIN_PX;
  const upperBound = fullHeight - MID_FLIGHT_MARGIN_PX;
  ctx.expect(midHeight > lowerBound && midHeight < upperBound, {
    message: 'Half-way through, the panel is partially open — neither collapsed nor at full height',
    hint: '`grid-template-rows` interpolates continuously between `0fr` and `1fr`; `height: auto` does not by default, which is why it snaps instead of animating through this range.',
    actual: `${midHeight}px`,
    expected: `strictly between ${lowerBound}px and ${upperBound}px`,
  });

  await ctx.time.settle();
  ctx.expectClose(panelInner.getBoundingClientRect().height, fullHeight, SETTLE_EPSILON_PX, {
    message: "The panel settles at its content's full intrinsic height",
    hint: 'The open row track is `grid-template-rows: 1fr`, which grows to match the content automatically.',
  });
}
