/**
 * Client half of the software-engineering workflow bundle.
 *
 * T5 only registers the Web module; T6/T7 add the Plugins config page and the
 * "SDD 工作流" right-sidebar panel. Services are injected by name so the
 * registrations can wait for the owning client plugins.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-se-workflow',
  factory(require) {
    // React comes from the browser module table when T6/T7 render UI.
    void require;
    return {
      inject: [
        'slots',
        'sidebarRight',
        'sidebarRightTabs',
        'locale',
        'remote',
        'remote.workspaceFiles',
      ],
      apply(ctx) {
        void ctx;
      },
    };
  },
});
