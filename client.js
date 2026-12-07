/**
 * Client half of the software-engineering workflow bundle.
 *
 * T5 registered the Web module; T6 added the Plugins config page. T7 adds the
 * "SDD 工作流" right-sidebar page: it reads `.sdd/state.json` through the
 * workspace-files Remote and polls while mounted. T8 adds auto-open for review
 * documents.
 *
 * React comes from the browser module table; no Harness client package is
 * imported as a module.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-se-workflow',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const AUTONOMY = ['supervised', 'standard', 'delegated'];
    const PANEL_ID = '@local/dsh-se-workflow/workflow-panel';
    const PANEL_KIND = 'se-workflow';
    let openPanel = () => {};
    const openedReviews = new Set();

    const dictionaries = {
      zh: {
        label: '软件工程工作流',
        autonomy: '自主挡位',
        supervised: '盯紧',
        standard: '标准',
        delegated: '放权',
        autoOpen: '自动打开待审文档',
        save: '保存',
        saved: '已保存',
        failed: '保存失败，草稿已保留',
        readonly: '当前宿主未提供可写的配置表单',
        readonlyHint: '可以修改 profile 的 cordis.patch.yml 中 se-workflow 行的 config。',
        openPanel: '打开工作流面板',
        panelTitle: 'SDD 工作流',
        panelLoading: '正在读取工作流状态…',
        panelError: '读取工作流状态失败',
        tier: '挡位',
        stage: '阶段',
        next: '下一步',
        evidence: '证据',
        missing: '缺口',
        change: 'change',
        sections: 'spec 段',
        deviations: '偏差',
        review: '待审文档',
        on: '开',
        off: '关',
      },
      en: {
        label: 'Software engineering workflow',
        autonomy: 'Autonomy',
        supervised: 'Supervised',
        standard: 'Standard',
        delegated: 'Delegated',
        autoOpen: 'Open documents awaiting review automatically',
        save: 'Save',
        saved: 'Saved',
        failed: 'Save failed; your draft is kept',
        readonly: 'This host provides no writable configuration form',
        readonlyHint: 'Edit the se-workflow row config in the profile cordis.patch.yml.',
        openPanel: 'Open the workflow panel',
        panelTitle: 'SDD workflow',
        panelLoading: 'Reading workflow state…',
        panelError: 'Could not read the workflow state',
        tier: 'Tier',
        stage: 'Stage',
        next: 'Next',
        evidence: 'Evidence',
        missing: 'Missing',
        change: 'Change',
        sections: 'Spec sections',
        deviations: 'Deviations',
        review: 'Awaiting review',
        on: 'on',
        off: 'off',
      },
    };

    /**
     * Read the current values into a local draft.
     * @param {object | undefined} form - config page form.
     * @returns {{ autonomy: string, autoOpenReview: boolean }} draft
     */
    function readDraft(form) {
      const value = form && form.state && form.state.value ? form.state.value : {};
      return {
        autonomy: AUTONOMY.includes(value.autonomy) ? value.autonomy : 'standard',
        autoOpenReview: value.autoOpenReview !== false,
      };
    }

    /**
     * Build the config-editor path operations for one draft.
     * @param {{ autonomy: string, autoOpenReview: boolean }} draft - draft values.
     * @returns {Array<object>} ops
     */
    function configOps(draft) {
      return [
        { op: 'set', path: ['autonomy'], value: draft.autonomy },
        { op: 'set', path: ['autoOpenReview'], value: draft.autoOpenReview },
      ];
    }

    function ConfigPage({ t, view, form }) {
      const [draft, setDraft] = React.useState(() => readDraft(form));
      const [status, setStatus] = React.useState(null);

      if (view === 'summary') {
        return h('span', null, `${t('label')} · ${t(draft.autonomy)}`);
      }
      if (!form || form.state.status !== 'ready' || !form.state.writable) {
        return h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
          h('p', null, t('readonly')),
          h('p', null, t('readonlyHint')),
        );
      }

      const save = async () => {
        try {
          const accepted = await form.mutate(configOps(draft), form.state.revision);
          setStatus(accepted ? t('saved') : t('failed'));
        } catch {
          setStatus(t('failed'));
        }
      };

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
        h(
          'div',
          null,
          h('strong', null, t('autonomy')),
          h(
            'div',
            { style: { display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '6px' } },
            ...AUTONOMY.map((level) =>
              h(
                'label',
                { key: level, style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
                h('input', {
                  type: 'radio',
                  name: 'se-workflow-autonomy',
                  value: level,
                  checked: draft.autonomy === level,
                  'data-autonomy': level,
                  onChange: () => setDraft({ ...draft, autonomy: level }),
                }),
                h('span', null, t(level)),
              ),
            ),
          ),
        ),
        h(
          'label',
          { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          h('input', {
            type: 'checkbox',
            checked: draft.autoOpenReview,
            'data-auto-open': true,
            onChange: (event) => setDraft({ ...draft, autoOpenReview: event.target.checked }),
          }),
          h('span', null, t('autoOpen')),
        ),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
          h('button', { type: 'button', onClick: save }, t('save')),
          h('button', { type: 'button', onClick: () => openPanel() }, t('openPanel')),
          status ? h('span', { role: 'status' }, status) : null,
        ),
      );
    }

    /**
     * Render one workflow snapshot (or loading/error state).
     * @param {object | null | undefined} state - snapshot value.
     * @param {string | null} error - read failure.
     * @param {(key: string) => string} t - locale lookup.
     * @returns {object} React element
     */
    function renderPanel(state, error, t) {
      if (error) return h('div', null, h('p', null, `${t('panelError')}：${error}`));
      if (!state) return h('p', null, t('panelLoading'));

      const evidence = state.evidence ?? {};
      const change = state.change;
      const sections = state.sections ?? {};
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '10px', padding: '4px' } },
        h('h3', { style: { margin: 0 } }, t('panelTitle')),
        h('p', null, `${t('tier')} ${state.tierName ?? state.tier ?? '-'} · ${t('stage')} ${state.stage ?? '-'}`),
        h('p', null, `${t('autonomy')} ${state.autonomyLabel ?? state.autonomy ?? '-'}`),
        h('p', null, `${t('next')} ${state.next ?? '-'}`),
        h('p', null, `${t('evidence')} 红${evidence.red ?? 0} 绿${evidence.green ?? 0} 人工${evidence.manual ?? 0}`),
        state.missing?.length ? h('p', null, `${t('missing')} ${state.missing.join('、')}`) : null,
        change ? h('p', null, `${t('change')} ${change.name} ${change.done}/${change.total}`) : null,
        h('p', null, `${t('sections')} draft ${sections.drafts?.length ?? 0} / confirmed ${sections.confirmed?.length ?? 0}`),
        state.deviations?.length ? h('p', null, `${t('deviations')} ${state.deviations.length}`) : null,
        state.review
          ? h('p', null, `${t('review')} ${state.review.reason} · ${state.review.path}`)
          : null,
        h('p', null, `${t('autoOpen')} ${state.autoOpenReview === false ? t('off') : t('on')}`),
      );
    }

    /**
     * Stable identity of one review request, used to open each once.
     * @param {object | null | undefined} state - workflow snapshot.
     * @returns {string | null} key
     */
    function reviewKey(state) {
      if (!state || !state.review || !state.review.path) return null;
      return `${state.review.path}@${state.revision ?? 0}`;
    }

    function WorkflowPanel({ t, readState, openReview }) {
      const [state, setState] = React.useState(undefined);
      const [error, setError] = React.useState(null);

      React.useEffect(() => {
        let alive = true;
        const tick = async () => {
          try {
            const next = await readState();
            if (!alive) return;
            if (next && next.error) {
              setError(next.error);
            } else {
              setError(null);
              setState(next);
              if (next && next.review && next.autoOpenReview !== false) {
                const key = reviewKey(next);
                if (key && !openedReviews.has(key) && typeof openReview === 'function') {
                  openedReviews.add(key);
                  try {
                    openReview(next.review.path);
                  } catch {
                    /* 打开失败不打断轮询；面板仍显示待审项 */
                  }
                }
              }
            }
          } catch (err) {
            if (alive) setError(String(err));
          }
        };
        tick();
        const timer = setInterval(tick, 1000);
        return () => {
          alive = false;
          clearInterval(timer);
        };
      }, [readState, openReview]);

      return renderPanel(state, error, t);
    }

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
        ctx.effect(
          () => ctx.locale.register('seWorkflow', dictionaries),
          'se-workflow: client dictionaries',
        );
        openPanel = () => ctx.sidebarRight.openTab(PANEL_KIND);
        ctx.effect(
          () =>
            ctx.sidebarRightTabs.register({
              id: PANEL_ID,
              kind: PANEL_KIND,
              title: () => 'SDD 工作流',
              guide: [
                {
                  id: 'workflow',
                  order: 10,
                  title: () => 'SDD 工作流',
                  description: () => '查看当前流程、证据与待审文档',
                },
              ],
            }),
          'se-workflow: workflow panel type',
        );
        ctx.effect(
          () =>
            ctx.slots.inject('sidebar.right.pane.tab', () =>
              ctx.slots.register(
                {
                  name: 'sidebar.right.pane.tab',
                  key: PANEL_ID,
                  inject: (sessionId) => ({
                    sessionId,
                    openReview: (path) => {
                      if (!path) return;
                      ctx.sidebarRight.openResource(
                        `dsh-resource://file/session/${sessionId}/${path}`,
                      );
                    },
                    readState: async () => {
                      const result = await ctx.remote.workspaceFiles.read(
                        sessionId,
                        '.sdd/state.json',
                        {},
                        undefined,
                      );
                      if (!result || result.ok !== true) {
                        return {
                          error: String(
                            result && result.error && result.error.message
                              ? result.error.message
                              : '读取失败',
                          ),
                        };
                      }
                      try {
                        return JSON.parse(result.value.text);
                      } catch {
                        return { error: '状态文件不是合法 JSON' };
                      }
                    },
                  }),
                },
                WorkflowPanel,
              ),
            ),
          'se-workflow: workflow panel body',
        );
        ctx.effect(
          () =>
            ctx.slots.inject('plugins.row.config', () =>
              ctx.slots.register(
                {
                  name: 'plugins.row.config',
                  key: '@local/dsh-se-workflow#se-workflow',
                  locale: 'seWorkflow',
                },
                ConfigPage,
              ),
            ),
          'se-workflow: config page',
        );
      },
      __test: { PANEL_ID, PANEL_KIND, renderPanel, reviewKey },
    };
  },
});
