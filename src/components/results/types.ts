import type { Run } from "@/lib/types";

/** Props shared by the three result tabs. `refresh` re-fetches the run after a mutation. */
export type TabProps = {
  run: Run;
  refresh: () => Promise<void>;
};
