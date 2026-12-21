# Grading runs in the browser

`ts-challenges`, the app this one is modelled on, grades on a server, where the TypeScript compiler can judge an answer
without running it. An animation can only be judged by running it: correctness lives in computed styles, the Web
Animations API, layout, and frame timing, none of which exist outside a real browser engine. So an answer is run and
graded in a hidden same-origin iframe, on a virtual clock, and the app is a static Vite site with no server that it
depends on.

## Considered Options

- **Next.js with grading on the server, as in `ts-challenges`.** Rejected: the server would have to drive a headless
  browser for every submission, to learn what the browser already on the screen can say directly.
- **Grading in a simulated DOM such as jsdom.** Rejected: it has no layout and no Web Animations API, so graders would
  pass or fail without having looked at anything.

## Consequences

- The iframe keeps a person's code away from the app's own page, styles and globals. It is not a security boundary: the
  code shares the app's origin and can read its storage. That is acceptable while the only code run is the person's own.
  Running code written by someone else needs this decision made again first.
- Results are only as portable as the engine. Graders are proved against Chromium alone.
- A pass is reported by the browser and can be forged. Nothing is ranked or shared, so nothing is gained by it.
