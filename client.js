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
    const openedReviews = new Set();
    const warnedReviews = new Set();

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
        failed: '保存失败',
        rejected: '宿主拒绝写入（可能被更高层配置覆盖）',
        readonly: '当前宿主未提供可写的配置表单',
        readonlyHint: '可以修改 profile 的 cordis.patch.yml 中 se-workflow 行的 config。',
        panelTitle: 'SDD 工作流',
        panelLoading: '正在读取工作流状态…',
        panelError: '读取工作流状态失败',
        tier: '挡位',
        stage: '阶段',
        next: '下一步',
        evidence: '证据',
        red: '红',
        green: '绿',
        manual: '人工',
        missing: '缺口',
        change: 'change',
        sections: 'spec 段',
        draft: '草稿',
        confirmed: '已确认',
        deviations: '偏差',
        review: '待审文档',
        open: '打开',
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
        failed: 'Save failed',
        rejected: 'The host rejected the write (a higher layer may override it)',
        readonly: 'This host provides no writable configuration form',
        readonlyHint: 'Edit the se-workflow row config in the profile cordis.patch.yml.',
        panelTitle: 'SDD workflow',
        panelLoading: 'Reading workflow state…',
        panelError: 'Could not read the workflow state',
        tier: 'Tier',
        stage: 'Stage',
        next: 'Next',
        evidence: 'Evidence',
        red: 'Red',
        green: 'Green',
        manual: 'Manual',
        missing: 'Missing',
        change: 'Change',
        sections: 'Spec sections',
        draft: 'Draft',
        confirmed: 'Confirmed',
        deviations: 'Deviations',
        review: 'Awaiting review',
        open: 'Open',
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
          setStatus(accepted ? t('saved') : t('rejected'));
        } catch (error) {
          const reason = error && error.message ? error.message : String(error);
          setStatus(`${t('failed')}：${reason}`);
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
          status ? h('span', { role: 'status' }, status) : null,
        ),
      );
    }

    const PANEL_STYLE = `
      .se-workflow-panel {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-width: 0;
        min-height: 0;
        color: var(--dsw-alias-label-primary);
        font-size: var(--dsh-content-font-size-secondary, 13px);
        line-height: 1.5;
      }
      .se-workflow-header {
        display: flex;
        flex: none;
        align-items: center;
        gap: 8px;
        box-sizing: border-box;
        height: 38px;
        padding: 0 12px;
        border-bottom: 0.5px solid var(--dsw-alias-border-l3);
      }
      .se-workflow-title {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 14px;
        line-height: 20px;
        font-weight: 500;
      }
      .se-workflow-scroll {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        gap: 10px;
        min-height: 0;
        padding: 10px 12px 14px;
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      .se-workflow-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
        padding: 10px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-alias-bg-layer-1);
      }
      .se-workflow-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-width: 0;
      }
      .se-workflow-section-title {
        min-width: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 18px;
        font-weight: 500;
      }
      .se-workflow-row {
        display: flex;
        align-items: baseline;
        gap: 8px;
        min-width: 0;
      }
      .se-workflow-label {
        flex: none;
        width: 72px;
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
      }
      .se-workflow-value {
        flex: 1 1 auto;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .se-workflow-badges {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .se-workflow-badge {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 5px;
        box-sizing: border-box;
        height: 20px;
        padding: 0 7px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-sm);
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1;
        white-space: nowrap;
      }
      .se-workflow-badge[data-tone='business'] {
        border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
        color: var(--dsw-alias-state-business-primary);
      }
      .se-workflow-badge[data-tone='error'] {
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
        color: var(--dsw-alias-state-error-primary);
      }
      .se-workflow-badge[data-tone='success'] {
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent);
        color: var(--dsw-alias-state-success-primary);
      }
      .se-workflow-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }
      .se-workflow-next {
        padding: 8px 10px;
        border-left: 2px solid var(--dsw-alias-state-business-primary);
        border-radius: 0 var(--dsw-radius-sm) var(--dsw-radius-sm) 0;
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent);
      }
      .se-workflow-next-label {
        display: block;
        margin-bottom: 2px;
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
      }
      .se-workflow-progress {
        height: 4px;
        overflow: hidden;
        border-radius: 999px;
        background: var(--dsw-alias-bg-layer-3);
      }
      .se-workflow-progress > span {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: var(--dsw-alias-state-business-primary);
      }
      .se-workflow-meta {
        flex: none;
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
        font-variant-numeric: tabular-nums;
      }
      .se-workflow-review-reason {
        color: var(--dsw-alias-label-primary);
        overflow-wrap: anywhere;
      }
      .se-workflow-review-path {
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
        overflow-wrap: anywhere;
      }
      .se-workflow-button {
        flex: none;
        box-sizing: border-box;
        height: 28px;
        padding: 0 11px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-sm);
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 13px;
        line-height: 20px;
        cursor: pointer;
      }
      @media (hover: hover) {
        .se-workflow-button:hover {
          background: var(--dsw-alias-interactive-bg-hover);
        }
      }
      .se-workflow-button:active {
        background: var(--dsw-alias-interactive-bg-active);
      }
      .se-workflow-button:focus-visible {
        outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 1px;
      }
      .se-workflow-footer {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 12px 10px;
        border-top: 0.5px solid var(--dsw-alias-border-l3);
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
      }
      .se-workflow-status {
        margin: 0;
        padding: 12px;
        color: var(--dsw-alias-label-tertiary);
        overflow-wrap: anywhere;
      }
      .se-workflow-status[data-error='true'] {
        color: var(--dsw-alias-state-error-primary);
      }
    `;

    function panelBadge(text, tone) {
      return h('span', { className: 'se-workflow-badge', 'data-tone': tone }, text);
    }

    function panelRow(label, value) {
      return h(
        'div',
        { className: 'se-workflow-row' },
        h('span', { className: 'se-workflow-label' }, label),
        h('span', { className: 'se-workflow-value' }, value),
      );
    }

    function panelShell(t, badges, content, footer) {
      return h(
        'div',
        { className: 'se-workflow-panel' },
        h('style', { dangerouslySetInnerHTML: { __html: PANEL_STYLE } }),
        h(
          'div',
          { className: 'se-workflow-header' },
          h('span', { className: 'se-workflow-title' }, t('panelTitle')),
          ...badges,
        ),
        h('div', { className: 'se-workflow-scroll' }, ...(Array.isArray(content) ? content : [content])),
        footer ?? null,
      );
    }

    /**
     * Render one workflow snapshot (or loading/error state).
     * @param {object | null | undefined} state - snapshot value.
     * @param {string | null} error - read failure.
     * @param {(key: string) => string} t - locale lookup.
     * @param {(path: string) => void} openReview - manual document opener.
     * @returns {object} React element
     */
    function renderPanel(state, error, t, openReview) {
      if (error) {
        return panelShell(t, [], h('p', { className: 'se-workflow-status', 'data-error': true }, `${t('panelError')}：${error}`));
      }
      if (!state) {
        return panelShell(t, [], h('p', { className: 'se-workflow-status' }, t('panelLoading')));
      }

      const evidence = state.evidence ?? {};
      const change = state.change;
      const sections = state.sections ?? {};
      const total = change?.total ?? 0;
      const done = change?.done ?? 0;
      const percent = total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
      const badges = [];
      if (state.tierName ?? state.tier) badges.push(panelBadge(state.tierName ?? state.tier, 'neutral'));
      if (state.stage) badges.push(panelBadge(state.stage, 'business'));

      const overview = h(
        'div',
        { className: 'se-workflow-card', key: 'overview' },
        panelRow(t('autonomy'), state.autonomyLabel ?? state.autonomy ?? '-'),
        state.next
          ? h(
              'div',
              { className: 'se-workflow-next' },
              h('span', { className: 'se-workflow-next-label' }, t('next')),
              h('span', null, state.next),
            )
          : null,
      );

      const evidenceCard = h(
        'div',
        { className: 'se-workflow-card', key: 'evidence' },
        h('div', { className: 'se-workflow-section-title' }, t('evidence')),
        h(
          'div',
          { className: 'se-workflow-badges' },
          h(
            'span',
            { className: 'se-workflow-badge', 'data-tone': 'error' },
            h('span', { className: 'se-workflow-dot' }),
            `${t('red')} ${evidence.red ?? 0}`,
          ),
          h(
            'span',
            { className: 'se-workflow-badge', 'data-tone': 'success' },
            h('span', { className: 'se-workflow-dot' }),
            `${t('green')} ${evidence.green ?? 0}`,
          ),
          h(
            'span',
            { className: 'se-workflow-badge' },
            h('span', { className: 'se-workflow-dot' }),
            `${t('manual')} ${evidence.manual ?? 0}`,
          ),
        ),
        state.missing?.length ? panelRow(t('missing'), state.missing.join('、')) : null,
      );

      const changeCard = h(
        'div',
        { className: 'se-workflow-card', key: 'change' },
        h(
          'div',
          { className: 'se-workflow-card-head' },
          h('span', { className: 'se-workflow-section-title' }, t('change')),
          h('span', { className: 'se-workflow-meta' }, `${done}/${total}`),
        ),
        change ? panelRow(t('change'), change.name) : panelRow(t('change'), '-'),
        h(
          'div',
          {
            className: 'se-workflow-progress',
            role: 'progressbar',
            'aria-valuemin': 0,
            'aria-valuemax': total,
            'aria-valuenow': done,
          },
          h('span', { style: { width: `${percent}%` } }),
        ),
        panelRow(
          t('sections'),
          `${t('draft')} ${sections.drafts?.length ?? 0} · ${t('confirmed')} ${sections.confirmed?.length ?? 0}`,
        ),
        state.deviations?.length ? panelRow(t('deviations'), String(state.deviations.length)) : null,
      );

      const reviewCard = state.review
        ? h(
            'div',
            { className: 'se-workflow-card', key: 'review' },
            h(
              'div',
              { className: 'se-workflow-card-head' },
              h('span', { className: 'se-workflow-section-title' }, t('review')),
              typeof openReview === 'function'
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'se-workflow-button',
                      'data-open-review': true,
                      onClick: () => openReview(state.review.path),
                    },
                    t('open'),
                  )
                : null,
            ),
            h('div', { className: 'se-workflow-review-reason' }, state.review.reason),
            h('div', { className: 'se-workflow-review-path' }, state.review.path),
          )
        : null;

      const footer = h(
        'div',
        { className: 'se-workflow-footer' },
        h('span', null, t('autoOpen')),
        panelBadge(
          state.autoOpenReview === false ? t('off') : t('on'),
          state.autoOpenReview === false ? 'neutral' : 'business',
        ),
      );

      return panelShell(t, badges, [overview, evidenceCard, changeCard, reviewCard], footer);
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
                  try {
                    openReview(next.review.path);
                    openedReviews.add(key);
                  } catch (error) {
                    // 失败不写入去重集合，下一轮轮询会重试；只警告一次并保留
                    // 面板与手动“打开”按钮，避免把整块状态替换成错误页。
                    if (!warnedReviews.has(key)) {
                      warnedReviews.add(key);
                      console.warn('se-workflow: auto-open failed', error);
                    }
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

      return renderPanel(state, error, t, openReview);
    }

    return {
      inject: [
        'slots',
        'sidebarRight',
        'sidebarRightTabs',
        'locale',
        'remote',
        'remote.workspaceFiles',
        'sessions',
      ],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register('seWorkflow', dictionaries),
          'se-workflow: client dictionaries',
        );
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
                  locale: 'seWorkflow',
                  inject: (sessionId) => {
                    const liveRoot = () => {
                      try {
                        const binding = ctx.sessions.binding(sessionId);
                        const value = binding?.session.projections
                          .faceOf('workingDirectory')
                          .getSnapshot();
                        return typeof value === 'string' && value ? value : null;
                      } catch {
                        return null;
                      }
                    };
                    return {
                      sessionId,
                      openReview: (path) => {
                        if (
                          !path ||
                          path.startsWith('/') ||
                          path.startsWith('\\') ||
                          path.includes('..') ||
                          path.includes(':')
                        ) {
                          throw new Error('非法待审路径');
                        }
                        const root = liveRoot();
                        const target = root
                          ? `${root.replace(/\\/g, '/')}/${path}`
                          : path;
                        ctx.sidebarRight.openResource(
                          `dsh-resource://file/session/${sessionId}/${target}`,
                        );
                      },
                      readState: async () => {
                        const root = liveRoot();
                        const path = root
                          ? `${root.replace(/\\/g, '/')}/.sdd/state.json`
                          : '.sdd/state.json';
                        const result = await ctx.remote.workspaceFiles.read(
                          sessionId,
                          path,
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
                    };
                  },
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
