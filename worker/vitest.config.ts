import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Bounded worker pool. The default (one worker per file, 77 files) starves the wall-clock budget in
    // test/calc/symbolic/bench.test.ts under coverage (317 ms vs 300 ms, reproduced 2/2); 4 workers pass 2/2.
    maxWorkers: 4,
  },
});
