/** Layer rules for src/ (0007 L3, PR2). Enforced by `pnpm run depcruise` and the caller's `dependency-cruiser: true`. */
module.exports = {
  forbidden: [
    {
      name: "domain-is-pure",
      severity: "error",
      comment: "domain code depends on nothing above it (shared texts and types are allowed)",
      from: { path: "^src/modules/[^/]+/domain/" },
      to: { path: "^src/(modules/[^/]+/(application|infrastructure)|infrastructure|presentation|runtime)/" },
    },
    {
      name: "application-no-presentation",
      severity: "error",
      comment: "use cases never reach HTTP or the entry point",
      from: { path: "^src/(modules/[^/]+/application|modules/[^/]+/domain)/" },
      to: { path: "^src/(presentation|runtime)/" },
    },
    {
      name: "infrastructure-no-upper-layers",
      severity: "error",
      comment: "adapters do not call use cases or HTTP",
      from: { path: "^src/(infrastructure|modules/[^/]+/infrastructure)/" },
      to: { path: "^src/(modules/[^/]+/application|presentation|runtime)/" },
    },
    {
      name: "shared-is-leaf",
      severity: "error",
      comment: "shared/ imports nothing outside shared/",
      from: { path: "^src/shared/" },
      to: { path: "^src/(?!shared/)" },
    },
    {
      name: "runtime-is-entry-only",
      severity: "error",
      comment: "only the Worker entry (runtime/) may import runtime/",
      from: { path: "^src/(?!runtime/)" },
      to: { path: "^src/runtime/" },
    },
    {
      name: "no-circular",
      severity: "error",
      comment:
        "shortcut: the template registry (modules/templates/application) is imported for its types by the templates it registers, a type-only cycle; move the Template contract to modules/templates/domain when Env/AppConfig/RateLimitOptions are split out (PR3)",
      from: { pathNot: ["^src/modules/templates/application/index\\.ts$"] },
      to: { circular: true, pathNot: ["^src/modules/templates/application/index\\.ts$"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { extensions: [".ts", ".js"] },
    exclude: { path: "^src/.*\\.test\\.ts$" },
  },
};
