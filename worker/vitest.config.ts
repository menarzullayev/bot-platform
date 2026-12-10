import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Bounded worker pool. The default (one worker per file, 77 files) starves the wall-clock budget in
    // test/calc/symbolic/bench.test.ts under coverage (317 ms vs 300 ms, reproduced 2/2); 4 workers pass 2/2.
    maxWorkers: 4,
    coverage: {
      // Gate for CI's coverage run (0007 Wave C gap 1): the run fails when a total is below these numbers.
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
