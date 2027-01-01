// ProgressSteps props and words on every platform (ProgressSteps.tsx / .native.tsx).

export type ProgressStep = {
  /** "Introduced", "To President", and where the line stopped "Vetoed" or "Failed". */
  label: string;
  /** Already formatted ("Dec 9, 2026"). */
  date?: string;
  done: boolean;
  /** The line stopped here (a veto or a failed vote). */
  halted?: boolean;
};

export type ProgressStepsProps = {
  steps: ProgressStep[];
  /** The list's name ("Progress"). */
  'aria-label'?: string;
  /** Web only (Tailwind classes). */
  className?: string;
};

export const NOT_YET = 'Not yet';
export const NO_DATE = 'Date not recorded';
export const DONE = 'done';

/** What stands under a step's label: its date, or in words why there is none. */
export const stepNote = ({ date, done, halted }: ProgressStep) => (done || halted ? date || NO_DATE : NOT_YET);

/** Whether a step is said to be done (a halted one says neither that nor "Not yet"). */
export const isDone = ({ done, halted }: ProgressStep) => done && !halted;
