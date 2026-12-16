// The lines drawn in specs/architecture.md, "Parts of the code".
const rule = (name, from, to, comment) => ({ name, severity: "error", comment, from, to });

module.exports = {
  forbidden: [
    rule("no-circles", {}, { circular: true }, "Two files that need each other are one part."),
    rule("no-missing-imports", {}, { couldNotResolve: true }, "The import doesn't exist."),
    rule("shared-stands-alone", { path: "^src/shared" }, { path: "^src/(web|server)" }, "shared uses nothing else of ours."),
    rule("shared-runs-anywhere", { path: "^src/shared", pathNot: "\\.test\\.ts$" }, { dependencyTypes: ["core"] }, "shared also runs in the browser."),
    rule("web-not-server", { path: "^src/web" }, { path: "^src/server" }, "web and server only meet in shared."),
    rule("server-not-web", { path: "^src/server" }, { path: "^src/web" }, "web and server only meet in shared."),
    rule("service-worker-is-basic", { path: "^src/web/service-worker" }, { path: "^src/web/(app|data|ui|features)" }, "the service worker uses shared only."),
    rule("ui-is-basic", { path: "^src/web/ui" }, { path: "^src/web/(app|data|features)" }, "ui knows nothing about the app."),
    rule("data-is-basic", { path: "^src/web/data" }, { path: "^src/web/(app|ui|features)" }, "data knows nothing about screens."),
    rule("screens-not-app", { path: "^src/web/features" }, { path: "^src/web/app" }, "app puts screens together, not the other way round."),
    rule("screens-stay-apart", { path: "^src/web/features/([^/]+)" }, { path: "^src/web/features/", pathNot: "^src/web/features/$1/" }, "One area's screens don't reach into another's."),
    rule("db-is-basic", { path: "^src/server/db" }, { path: "^src/server/(http|features|commands)" }, "db knows nothing above it."),
    rule("connect-kept-in-db", { path: "^src", pathNot: ["^src/server/db", "^src/server/commands"] }, { path: "^src/server/db/connect\\.ts$" }, "Only db and the migrate command open connections."),
    rule("features-below-http", { path: "^src/server/features" }, { path: "^src/server/(http|commands)" }, "Features don't know how they're called."),
    rule("areas-use-the-front-door", { path: "^src/server/features/([^/]+)" }, { path: "^src/server/features/", pathNot: ["^src/server/features/$1/", "^src/server/features/[^/]+/index\\.ts$"] }, "Use another area through its index.ts."),
    rule("pg-only-in-db", { path: "^src", pathNot: "^src/server/db" }, { path: "node_modules/pg/" }, "Only db opens connections."),
    rule("app-not-tests", { path: "^src", pathNot: "\\.test\\.tsx?$" }, { path: "(^tests|\\.test\\.tsx?$)" }, "The app never uses test code."),
    rule("no-dev-packages-in-app", { path: "^src", pathNot: "\\.test\\.tsx?$" }, { dependencyTypes: ["npm-dev"], dependencyTypesNot: ["type-only"], pathNot: "node_modules/@types/" }, "The app would fail once installed for real use."),
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default", "types"] },
  },
};
