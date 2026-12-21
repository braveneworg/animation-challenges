# Animation Challenges

A practice app for web animation. One person works through a closed catalog of exercises, is graded on each, and sees
honest progress.

## Language

### Catalog

**Challenge**:
One exercise: a brief, starter files, and a way to tell whether the answer is right.
_Avoid_: exercise, problem, kata. The Challenges Dashboard uses "Challenge" for a whole app such as this one.

**Category**:
A group of **Challenges** on one area of animation. Every **Challenge** belongs to exactly one.
_Avoid_: topic, section, module

**Series**:
The same animation built with different techniques, one **Challenge** for each, across different **Categories**.
_Avoid_: track, collection, path

**Difficulty**:
How hard a **Challenge** is: novice, intermediate, advanced or expert.
_Avoid_: level, Tier (the word `ts-challenges` uses for the same thing)

**Starter**:
The files a **Challenge** opens with. They run, but never pass.
_Avoid_: template, boilerplate

**Reference solution**:
The answer that proves a **Challenge** can be solved.
_Avoid_: model answer, official solution

**Target**:
The **Reference solution** running, for the person to compare their own work with.
_Avoid_: demo, expected output, preview

### Grading

**Grade mode**:
What decides a pass: assertions (auto), the person's own judgement against a **Rubric** (rubric), or both (hybrid).
_Avoid_: grading type, check type

**Grader**:
The assertions that judge an auto or hybrid **Challenge**.
_Avoid_: test, checker, validator

**Rubric**:
The checklist a person confirms by eye where correctness is a matter of perception.
_Avoid_: self-assessment, survey

**Run**:
Playing the current files without judging them. It is not an **Attempt**.
_Avoid_: execute, test

**Attempt**:
One graded submission, whether it passed or failed.
_Avoid_: try, run

### Progress

**Reveal**:
Showing the **Reference solution** and its explanation. It is always available, and is remembered.
_Avoid_: spoiler, give up

**Clean solve**:
A **Challenge** first passed without a **Reveal** beforehand. Hints do not count against it.
_Avoid_: perfect, unaided

**Assisted solve**:
A **Challenge** first passed after a **Reveal**. A **Reveal** after the first pass changes nothing.
_Avoid_: cheated, partial

**Reset**:
Putting the **Starter** back in the editor. Progress is untouched.
_Avoid_: clear, restart

**Clear**:
Making a **Challenge** unsolved again, with its **Starter** back and any **Reveal** forgotten, so that it can earn a
**Clean solve**. Its **Attempts** are kept.
_Avoid_: reset, delete
