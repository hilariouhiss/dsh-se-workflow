/**
 * Client half of the software-engineering workflow bundle.
 *
 * T5 registered the Web module; T6 added the Plugins config page. T7 adds the
 * "软件工程工作流" right-sidebar page: it reads `.sdd/state.json` through the
 * workspace-files Remote and polls while mounted. T8 adds auto-open for review
 * documents.
 *
 * React comes from the browser module table; no Harness client package is
 * imported as a module.
 */
window.__ModuleLoader__.load({
  id: 'dsh-se-workflow',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const AUTONOMY = ['supervised', 'standard', 'delegated'];
    const PLACEMENTS = ['sidebar', 'input'];
    // shortcut: only the npm package name and this repo's local link alias open the
    // config page; upgrade to plugin-manager bundle discovery if another alias is used.
    const CONFIG_PAGE_KEYS = ['dsh-se-workflow#se-workflow', '@local/dsh-se-workflow#se-workflow'];
    const PANEL_ID = 'dsh-se-workflow/workflow-panel';
    const PANEL_KIND = 'se-workflow';
    const openedReviews = new Set();
    const warnedReviews = new Set();
    const STEP_KEYS = ['triage', 'spec', 'tasks', 'implement', 'verify', 'archive'];
    const TIER_LABELS = { s: 'tierS', m: 'tierM', l: 'tierL' };
    const GAP_LABELS = { 'review-record': 'reviewRecord' };

    const dictionaries = {
      zh: {
        label: '软件工程工作流',
        confirmPace: '确认节奏',
        placement: '显示位置',
        placementSidebar: '右侧栏',
        placementInput: '输入框上方',
        placementSidebarHint: '在右侧栏页签中打开工作流面板',
        placementInputHint: '在输入框上方的 Todo 位置显示流程',
        supervised: '步步确认',
        standard: '关键点确认',
        delegated: '少打断',
        supervisedHint: '每个 spec 段和每个任务后都停下来确认',
        standardHint: '分诊、规格、tasks、每批任务和归档前确认',
        delegatedHint: '只在 material 偏差、阻塞或归档前确认',
        autoOpen: '自动打开待审文档',
        save: '保存',
        saved: '已保存',
        failed: '保存失败',
        rejected: '宿主拒绝写入（可能被更高层配置覆盖）',
        readonly: '当前宿主未提供可写的配置表单',
        readonlyHint: '可以修改 profile 的 cordis.patch.yml 中 se-workflow 行的 config。',
        panelTitle: '软件工程工作流',
        panelDescription: '查看挡位、规格与验证进度',
        shortcutNoSession: '先打开一个会话',
        panelLoading: '正在读取工作流状态…',
        panelError: '读取工作流状态失败',
        tier: '挡位',
        stage: '阶段',
        evidence: '证据',
        red: '红',
        green: '绿',
        manual: '人工',
        missing: '缺口',
        reviewRecord: '审查中·结论未记录',
        change: 'change',
        sections: 'spec 段',
        draft: '草稿',
        confirmed: '已确认',
        deviations: '偏差',
        review: '待审文档',
        open: '打开',
        idle: '空闲',
        idleHint: '没有进行中的 change',
        waitingTriage: '等待分诊',
        autonomyShort: '自主',
        autonomyLevel: '放权程度',
        changeSize: '改动规模',
        currentStage: '当前阶段',
        currentStatus: '当前状态',
        tierS: '小修',
        tierM: '中等',
        tierL: '重大',
        stageAssess: '影响面',
        stageRed: '红测试',
        stageGreen: '绿测试',
        stageVerify: '验证',
        stageQuick: '小修',
        triage: '分诊',
        spec: '规格',
        tasks: '任务',
        implement: '实现',
        verify: '验证',
        archive: '归档',
        current: '当前',
        skipped: '跳过',
        noChange: '无进行中的 change',
        noMissing: '无缺口',
        archiveReady: '待归档',
        archiveAfterVerify: '待验证后归档',
        on: '开',
        off: '关',
      },
      en: {
        label: 'Software engineering workflow',
        confirmPace: 'Confirmation pace',
        placement: 'Panel location',
        placementSidebar: 'Right sidebar',
        placementInput: 'Above the input',
        placementSidebarHint: 'Open the workflow panel as a right sidebar tab',
        placementInputHint: 'Show the flow above the input, in the Todo position',
        supervised: 'Every step',
        standard: 'Key points',
        delegated: 'Minimal interruptions',
        supervisedHint: 'Stop after every spec section and every task',
        standardHint: 'Stop at triage, spec, tasks, each batch, and before archive',
        delegatedHint: 'Stop only on material deviations, blockers, or before archive',
        autoOpen: 'Open documents awaiting review automatically',
        save: 'Save',
        saved: 'Saved',
        failed: 'Save failed',
        rejected: 'The host rejected the write (a higher layer may override it)',
        readonly: 'This host provides no writable configuration form',
        readonlyHint: 'Edit the se-workflow row config in the profile cordis.patch.yml.',
        panelTitle: 'Software engineering workflow',
        panelDescription: 'Tier, spec, and verification progress',
        shortcutNoSession: 'Open a session first',
        panelLoading: 'Reading workflow state…',
        panelError: 'Could not read the workflow state',
        tier: 'Tier',
        stage: 'Stage',
        evidence: 'Evidence',
        red: 'Red',
        green: 'Green',
        manual: 'Manual',
        missing: 'Missing',
        reviewRecord: 'Review in progress (conclusion not recorded)',
        change: 'Change',
        sections: 'Spec sections',
        draft: 'Draft',
        confirmed: 'Confirmed',
        deviations: 'Deviations',
        review: 'Awaiting review',
        open: 'Open',
        idle: 'Idle',
        idleHint: 'No active change',
        waitingTriage: 'Waiting at triage',
        autonomyShort: 'Autonomy',
        autonomyLevel: 'Autonomy',
        changeSize: 'Change size',
        currentStage: 'Stage',
        currentStatus: 'Status',
        tierS: 'Small',
        tierM: 'Medium',
        tierL: 'Large',
        stageAssess: 'Impact',
        stageRed: 'Red test',
        stageGreen: 'Green test',
        stageVerify: 'Verify',
        stageQuick: 'Quick fix',
        triage: 'Triage',
        spec: 'Spec',
        tasks: 'Tasks',
        implement: 'Implement',
        verify: 'Verify',
        archive: 'Archive',
        current: 'Current',
        skipped: 'Skipped',
        noChange: 'No active change',
        noMissing: 'No gaps',
        archiveReady: 'Ready to archive',
        archiveAfterVerify: 'Archive after verification',
        on: 'on',
        off: 'off',
      },
    };

    /**
     * Read the current values into a local draft.
     * @param {object | undefined} form - config page form.
     * @returns {{ autonomy: string, autoOpenReview: boolean, panelPlacement: string }} draft
     */
    function readDraft(form) {
      const value = form && form.state && form.state.value ? form.state.value : {};
      return {
        autonomy: AUTONOMY.includes(value.autonomy) ? value.autonomy : 'standard',
        autoOpenReview: value.autoOpenReview !== false,
        panelPlacement: PLACEMENTS.includes(value.panelPlacement) ? value.panelPlacement : 'input',
      };
    }

    /**
     * Build the config-editor path operations for one draft.
     * @param {{ autonomy: string, autoOpenReview: boolean, panelPlacement: string }} draft - draft values.
     * @returns {Array<object>} ops
     */
    function configOps(draft) {
      return [
        { op: 'set', path: ['autonomy'], value: draft.autonomy },
        { op: 'set', path: ['autoOpenReview'], value: draft.autoOpenReview },
        { op: 'set', path: ['panelPlacement'], value: draft.panelPlacement },
      ];
    }

    const CONFIG_STYLE = `
      .se-workflow-config {
        display: flex;
        flex-direction: column;
        gap: 14px;
        max-width: 720px;
        color: var(--dsw-alias-label-primary);
        font-size: var(--dsh-content-font-size-secondary, 13px);
        line-height: 1.5;
      }
      .se-workflow-config-title {
        font-size: 14px;
        font-weight: 500;
        line-height: 20px;
      }
      .se-workflow-config-hint {
        margin: 0;
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
      }
      .se-workflow-options {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        margin-top: 8px;
      }
      .se-workflow-options.se-workflow-placement-options {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      @media (max-width: 560px) {
        .se-workflow-options {
          grid-template-columns: 1fr;
        }
        .se-workflow-options.se-workflow-placement-options {
          grid-template-columns: 1fr;
        }
      }
      .se-workflow-option {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        box-sizing: border-box;
        padding: 10px 12px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-alias-bg-layer-1);
        cursor: pointer;
        transition: background-color 0.12s ease, border-color 0.12s ease;
      }
      @media (hover: hover) {
        .se-workflow-option:hover {
          background: var(--dsw-alias-interactive-bg-hover);
        }
      }
      .se-workflow-option[data-selected='true'] {
        border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent);
      }
      .se-workflow-option:focus-within {
        outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 1px;
      }
      .se-workflow-option input {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
      }
      .se-workflow-option-name {
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        font-weight: 500;
        line-height: 20px;
      }
      .se-workflow-option-desc {
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
      }
      .se-workflow-config-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-alias-bg-layer-1);
        cursor: pointer;
      }
      .se-workflow-config-copy {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .se-workflow-switch {
        position: relative;
        display: inline-flex;
        flex: none;
        width: 32px;
        height: 18px;
      }
      .se-workflow-switch input {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        opacity: 0;
        cursor: pointer;
      }
      .se-workflow-switch-track {
        position: absolute;
        inset: 0;
        border-radius: 999px;
        background: var(--dsw-alias-bg-layer-3);
        pointer-events: none;
        transition: background-color 0.12s ease;
      }
      .se-workflow-switch-track::after {
        content: '';
        position: absolute;
        top: 2px;
        left: 2px;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--dsw-alias-label-inverse, var(--dsw-alias-bg-layer-1));
        transition: transform 0.12s ease;
      }
      .se-workflow-switch input:checked + .se-workflow-switch-track {
        background: var(--dsw-alias-state-business-primary);
      }
      .se-workflow-switch input:checked + .se-workflow-switch-track::after {
        transform: translateX(14px);
      }
      .se-workflow-switch input:focus-visible + .se-workflow-switch-track {
        outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 2px;
      }
      .se-workflow-config-actions {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .se-workflow-save {
        box-sizing: border-box;
        height: 28px;
        padding: 0 12px;
        border: 0.5px solid transparent;
        border-radius: var(--dsw-radius-sm);
        background: var(--dsw-alias-state-business-primary);
        color: var(--dsw-alias-label-inverse, white);
        font: inherit;
        font-size: 13px;
        line-height: 20px;
        cursor: pointer;
      }
      @media (hover: hover) {
        .se-workflow-save:hover {
          background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 88%, white);
        }
      }
      .se-workflow-save:active {
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 78%, black);
      }
      .se-workflow-save:focus-visible {
        outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 1px;
      }
      .se-workflow-form-status {
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
      }
    `;

    function ConfigPage({ t, view, form }) {
      const [draft, setDraft] = React.useState(() => readDraft(form));
      const [status, setStatus] = React.useState(null);

      if (view === 'summary') {
        return h('span', null, `${t('label')} · ${t(draft.autonomy)}`);
      }
      if (!form || form.state.status !== 'ready' || !form.state.writable) {
        return h(
          'div',
          { className: 'se-workflow-config' },
          h('style', { dangerouslySetInnerHTML: { __html: CONFIG_STYLE } }),
          h('p', { className: 'se-workflow-config-hint' }, t('readonly')),
          h('p', { className: 'se-workflow-config-hint' }, t('readonlyHint')),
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
        { className: 'se-workflow-config' },
        h('style', { dangerouslySetInnerHTML: { __html: CONFIG_STYLE } }),
        h(
          'div',
          null,
          h('div', { className: 'se-workflow-config-title' }, t('confirmPace')),
          h(
            'div',
            { className: 'se-workflow-options', role: 'radiogroup', 'aria-label': t('confirmPace') },
            ...AUTONOMY.map((level) =>
              h(
                'label',
                {
                  key: level,
                  className: 'se-workflow-option',
                  'data-selected': draft.autonomy === level,
                },
                h('input', {
                  type: 'radio',
                  name: 'se-workflow-autonomy',
                  value: level,
                  checked: draft.autonomy === level,
                  'data-autonomy': level,
                  onChange: () => setDraft({ ...draft, autonomy: level }),
                }),
                h('span', { className: 'se-workflow-option-name' }, t(level)),
                h('span', { className: 'se-workflow-option-desc' }, t(`${level}Hint`)),
              ),
            ),
          ),
        ),
        h(
          'div',
          null,
          h('div', { className: 'se-workflow-config-title' }, t('placement')),
          h(
            'div',
            {
              className: 'se-workflow-options se-workflow-placement-options',
              role: 'radiogroup',
              'aria-label': t('placement'),
            },
            ...PLACEMENTS.map((level) =>
              h(
                'label',
                {
                  key: level,
                  className: 'se-workflow-option',
                  'data-selected': draft.panelPlacement === level,
                  'data-placement-card': level,
                },
                h('input', {
                  type: 'radio',
                  name: 'se-workflow-placement',
                  value: level,
                  checked: draft.panelPlacement === level,
                  'data-placement': level,
                  onChange: () => setDraft({ ...draft, panelPlacement: level }),
                }),
                h(
                  'span',
                  { className: 'se-workflow-option-name' },
                  t(level === 'sidebar' ? 'placementSidebar' : 'placementInput'),
                ),
                h(
                  'span',
                  { className: 'se-workflow-option-desc' },
                  t(level === 'sidebar' ? 'placementSidebarHint' : 'placementInputHint'),
                ),
              ),
            ),
          ),
        ),
        h(
          'label',
          { className: 'se-workflow-config-row' },
          h(
            'span',
            { className: 'se-workflow-config-copy' },
            h('span', { className: 'se-workflow-option-name' }, t('autoOpen')),
          ),
          h(
            'span',
            { className: 'se-workflow-switch' },
            h('input', {
              type: 'checkbox',
              checked: draft.autoOpenReview,
              role: 'switch',
              'aria-checked': draft.autoOpenReview,
              'data-auto-open': true,
              onChange: (event) => setDraft({ ...draft, autoOpenReview: event.target.checked }),
            }),
            h('span', { className: 'se-workflow-switch-track', 'aria-hidden': true }),
          ),
        ),
        h(
          'div',
          { className: 'se-workflow-config-actions' },
          h('button', { type: 'button', className: 'se-workflow-save', onClick: save }, t('save')),
          status
            ? h('span', { className: 'se-workflow-form-status', role: 'status' }, status)
            : null,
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
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 8px;
        box-sizing: border-box;
        min-height: 38px;
        padding: 8px 12px;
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
        flex-direction: column;
        gap: 6px;
        padding: 8px 12px 10px;
        border-top: 0.5px solid var(--dsw-alias-border-l3);
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
      }
      .se-workflow-footer-line {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
      }
      .se-workflow-steps {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .se-workflow-step {
        position: relative;
        display: flex;
        gap: 10px;
        min-width: 0;
        padding: 0 0 14px;
      }
      .se-workflow-step:last-child {
        padding-bottom: 0;
      }
      .se-workflow-step::before {
        content: '';
        position: absolute;
        left: 5px;
        top: 15px;
        bottom: 0;
        width: 1px;
        background: var(--dsw-alias-border-l3);
      }
      .se-workflow-step:last-child::before {
        display: none;
      }
      .se-workflow-step-marker {
        position: relative;
        z-index: 1;
        flex: none;
        box-sizing: border-box;
        width: 11px;
        height: 11px;
        margin-top: 4px;
        border: 1.5px solid var(--dsw-alias-border-l2);
        border-radius: 50%;
        background: var(--dsw-alias-bg-layer-1);
      }
      .se-workflow-step[data-status='done'] .se-workflow-step-marker {
        border-color: var(--dsw-alias-state-success-primary);
        background: var(--dsw-alias-state-success-primary);
      }
      .se-workflow-step[data-status='current'] .se-workflow-step-marker {
        border-color: var(--dsw-alias-state-business-primary);
        background: var(--dsw-alias-state-business-primary);
        box-shadow: 0 0 0 3px var(--dsw-alias-bg-layer-2);
      }
      .se-workflow-step[data-status='pending'] .se-workflow-step-marker {
        opacity: 0.45;
      }
      .se-workflow-step[data-status='skipped'] .se-workflow-step-marker {
        border-style: dashed;
        opacity: 0.5;
      }
      .se-workflow-step-marker[data-status='waiting'] {
        border-style: dashed;
        opacity: 0.55;
      }
      .se-workflow-idle {
        display: flex;
        gap: 10px;
        min-width: 0;
        padding: 2px 0 4px;
      }
      .se-workflow-step-content {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        padding: 0 8px 8px;
        border-radius: var(--dsw-radius-sm);
      }
      .se-workflow-step[data-status='current'] .se-workflow-step-content {
        background: var(--dsw-alias-bg-layer-2);
      }
      .se-workflow-step-head {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .se-workflow-step-title {
        font-size: 13px;
        font-weight: 500;
        line-height: 20px;
        color: var(--dsw-alias-label-primary);
      }
      .se-workflow-step[data-status='pending'] .se-workflow-step-title,
      .se-workflow-step[data-status='skipped'] .se-workflow-step-title {
        color: var(--dsw-alias-label-tertiary);
      }
      .se-workflow-step-detail {
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 18px;
        overflow-wrap: anywhere;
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

    const DOCK_STYLE = `
      .se-workflow-dock {
        box-sizing: border-box;
        flex: none;
        width: calc(
          100% - var(--dsh-composer-side-clearance) - var(--dsh-composer-side-clearance)
          - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset)
          - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset)
        );
        max-width: calc(
          var(--dsh-composer-card-max-width) - var(--dsh-composer-dock-inset)
          - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset)
          - var(--dsh-composer-dock-inset)
        );
        margin: 0 auto;
        border: 0.5px solid var(--dsw-alias-border-l1);
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-specific-menu);
        backdrop-filter: var(--dsw-menu-backdrop-filter);
        box-shadow: var(--dsw-elevation-panel);
        overflow: hidden;
        color: var(--dsw-alias-label-primary);
        font-size: var(--dsh-content-font-size-secondary, 13px);
        line-height: 1.5;
      }
      .se-workflow-dock-head {
        display: flex;
        align-items: center;
        gap: 10px;
        box-sizing: border-box;
        width: 100%;
        padding: 6px 12px;
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }
      .se-workflow-dock[data-error] .se-workflow-dock-head {
        cursor: default;
      }
      @media (hover: hover) {
        .se-workflow-dock-head:hover {
          background: var(--dsw-alias-interactive-bg-hover);
        }
        .se-workflow-dock[data-error] .se-workflow-dock-head:hover {
          background: transparent;
        }
      }
      .se-workflow-dock-head:focus-visible {
        outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: -2px;
      }
      .se-workflow-dock-icon {
        display: grid;
        flex: none;
        place-items: center;
        color: var(--dsw-alias-label-tertiary);
      }
      .se-workflow-dock-title {
        min-width: 0;
        flex: 0 1 auto;
        overflow: hidden;
        color: var(--dsw-alias-label-primary);
        font-weight: 500;
        line-height: 24px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .se-workflow-dock-step {
        flex: none;
        color: var(--dsw-alias-label-secondary);
      }
      .se-workflow-dock-detail {
        min-width: 0;
        flex: 1 1 auto;
        overflow: hidden;
        color: var(--dsw-alias-label-tertiary);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .se-workflow-dock-chevron {
        flex: none;
        color: var(--dsw-alias-label-tertiary);
      }
      .se-workflow-dock-body {
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-sizing: border-box;
        max-height: 240px;
        padding: 0 12px 10px;
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      .se-workflow-dock-error {
        min-width: 0;
        flex: 1 1 auto;
        overflow: hidden;
        color: var(--dsw-alias-state-error-primary);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `;

    /**
     * Guide icon that follows the active theme: the plate uses currentColor and
     * the chart uses DSH state tokens, so it reads on light and dark cards.
     * @param {{ size?: number, className?: string }} props - icon props.
     * @returns {object} React element
     */
    function WorkflowIcon({ size = 22, className } = {}) {
      const ink = 'var(--dsw-alias-state-success-primary)';
      const accent = 'var(--dsw-alias-state-warn-primary)';
      return h(
        'svg',
        {
          xmlns: 'http://www.w3.org/2000/svg',
          viewBox: '0 0 64 64',
          width: size,
          height: size,
          className,
          'aria-hidden': true,
        },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 14, fill: 'currentColor', opacity: 0.12 }),
        h('path', { d: 'M14 46V18', stroke: ink, strokeWidth: 3, strokeLinecap: 'round' }),
        h('path', { d: 'M14 46h36', stroke: ink, strokeWidth: 3, strokeLinecap: 'round' }),
        h('rect', { x: 19, y: 30, width: 8, height: 12, rx: 2, fill: ink, opacity: 0.55 }),
        h('rect', { x: 30, y: 22, width: 8, height: 20, rx: 2, fill: ink, opacity: 0.78 }),
        h('rect', { x: 41, y: 14, width: 8, height: 28, rx: 2, fill: ink }),
        h('circle', { cx: 19, cy: 20, r: 3, fill: accent }),
        h('path', {
          d: 'M19 20l7-6 6 4 8-8',
          stroke: accent,
          strokeWidth: 2,
          fill: 'none',
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }

    /**
     * Sidebar tab title: the same theme icon at the native title size, before
     * the live panel title.
     * @param {{ t: (key: string) => string }} props - locale lookup.
     * @returns {Array<object | string>} icon and label
     */
    function WorkflowTitle({ t }) {
      return [h(WorkflowIcon, { key: 'icon', size: 16 }), t('panelTitle')];
    }

    function panelBadge(text, tone) {
      return h('span', { className: 'se-workflow-badge', 'data-tone': tone }, text);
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
     * Human label for a coarse workflow stage.
     * @param {string} stage - raw stage name.
     * @param {(key: string) => string} t - locale lookup.
     * @returns {string} label
     */
    /**
     * Human label for a change-size tier.
     * @param {string} tier - s/m/l.
     * @param {(key: string) => string} t - locale lookup.
     * @returns {string} label
     */
    function tierLabel(tier, t) {
      return t(TIER_LABELS[tier] ?? tier);
    }

    /**
     * User-facing label for the confirmation pace.
     * @param {object} state - workflow snapshot.
     * @param {(key: string) => string} t - locale lookup.
     * @returns {string} label
     */
    function paceLabel(state, t) {
      const value = state.autonomy;
      if (value === 'supervised' || value === 'standard' || value === 'delegated') {
        return t(value);
      }
      return state.autonomyLabel ?? value ?? '-';
    }

    /**
     * Derive the six-step progress model from a snapshot.
     * @param {object} state - workflow snapshot.
     * @returns {{ current: string, steps: Array<{ key: string, status: string }>, idle: boolean }} model
     */
    function deriveSteps(state) {
      const snapshot = state ?? {};
      const sections = snapshot.sections ?? {};
      const drafts = sections.drafts?.length ?? 0;
      const confirmed = sections.confirmed?.length ?? 0;
      const change = snapshot.change;
      const total = change?.total ?? 0;
      const done = change?.done ?? 0;
      const evidence = snapshot.evidence ?? {};
      const missing = snapshot.missing ?? [];
      const tier = snapshot.tier;
      const stage = snapshot.stage;
      const idle = !change && drafts === 0 && confirmed === 0;

      let current = 'triage';
      if (idle) {
        current = 'triage';
      } else if (tier === 's') {
        current = 'implement';
        if (stage === 'verify') current = 'verify';
        if (change && total > 0 && done === total) {
          current = evidence.green > 0 && missing.length === 0 ? 'archive' : 'verify';
        }
      } else if (drafts > 0) {
        current = 'spec';
      } else if (change && total > 0 && done < total) {
        current = 'tasks';
      } else if (change && total > 0 && done === total) {
        current = evidence.green > 0 && missing.length === 0 ? 'archive' : 'verify';
      } else if (!change && confirmed > 0) {
        current = 'tasks';
      } else if (stage === 'verify') {
        current = 'verify';
      } else if (stage === 'red' || stage === 'green' || stage === 'quick') {
        current = 'implement';
      } else if (confirmed > 0) {
        current = 'tasks';
      }

      const currentIndex = STEP_KEYS.indexOf(current);
      const steps = STEP_KEYS.map((key, index) => {
        let status;
        if (tier === 's' && (key === 'spec' || key === 'tasks')) status = 'skipped';
        else if (index < currentIndex) status = 'done';
        else if (index === currentIndex) status = 'current';
        else status = 'pending';
        return { key, status };
      });
      return { current, steps, idle };
    }

    /**
     * One line of detail for a step node.
     * @param {string} key - step key.
     * @param {object} state - workflow snapshot.
     * @param {{ current: string, steps: Array<object> }} model - step model.
     * @param {(key: string) => string} t - locale lookup.
     * @returns {string} detail
     */
    function stepDetail(key, state, model, t) {
      const change = state.change;
      const sections = state.sections ?? {};
      const evidence = state.evidence ?? {};
      const missing = state.missing ?? [];
      switch (key) {
        case 'triage':
          return state.tier ? `${t('changeSize')} ${tierLabel(state.tier, t)}` : '—';
        case 'spec':
          return `${sections.confirmed?.length ?? 0} ${t('confirmed')} · ${sections.drafts?.length ?? 0} ${t('draft')}`;
        case 'tasks':
          return change ? `${change.name} · ${change.done}/${change.total}` : t('noChange');
        case 'implement':
          return model.idle ? '—' : `${t('red')} ${evidence.red ?? 0} · ${t('green')} ${evidence.green ?? 0}`;
        case 'verify':
          return model.idle
            ? '—'
            : missing.length
              ? `${t('missing')} ${missing.map((id) => (GAP_LABELS[id] ? t(GAP_LABELS[id]) : id)).join('、')}`
              : t('noMissing');
        case 'archive':
          return model.current === 'archive' ? t('archiveReady') : change ? t('archiveAfterVerify') : t('noChange');
        default:
          return '';
      }
    }

    /**
     * Render one snapshot's step content and footer; shared by the sidebar
     * panel and the input dock so both show the same flow.
     * @param {object} state - snapshot value.
     * @param {(key: string) => string} t - locale lookup.
     * @param {(path: string) => void} openReview - manual document opener.
     * @returns {{ idle: boolean, content: Array<object | null>, footer: object }} sections
     */
    function panelSections(state, t, openReview) {
      const stepModel = deriveSteps(state);
      const idle = stepModel.idle;

      const stepList = h(
        'ol',
        { className: 'se-workflow-steps', 'data-current-step': stepModel.current },
        ...stepModel.steps.map((step) =>
          h(
            'li',
            {
              key: step.key,
              className: 'se-workflow-step',
              'data-step': step.key,
              'data-status': step.status,
            },
            h('span', {
              className: 'se-workflow-step-marker',
              'data-status': step.status,
              'aria-hidden': true,
            }),
            h(
              'div',
              { className: 'se-workflow-step-content' },
              h(
                'div',
                { className: 'se-workflow-step-head' },
                h('span', { className: 'se-workflow-step-title' }, t(step.key)),
                step.status === 'current' ? panelBadge(t('current'), 'business') : null,
                step.status === 'skipped' ? panelBadge(t('skipped'), 'neutral') : null,
              ),
              h('div', { className: 'se-workflow-step-detail' }, stepDetail(step.key, state, stepModel, t)),
            ),
          ),
        ),
      );

      const idleNode = h(
        'div',
        {
          className: 'se-workflow-idle',
          'data-idle': true,
          'data-step': 'triage',
          'data-status': 'waiting',
        },
        h('span', {
          className: 'se-workflow-step-marker',
          'data-status': 'waiting',
          'aria-hidden': true,
        }),
        h(
          'div',
          { className: 'se-workflow-step-content' },
          h(
            'div',
            { className: 'se-workflow-step-head' },
            h('span', { className: 'se-workflow-step-title' }, t('triage')),
            panelBadge(t('waitingTriage'), 'neutral'),
          ),
          h('div', { className: 'se-workflow-step-detail' }, t('idleHint')),
        ),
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
        h(
          'div',
          { className: 'se-workflow-footer-line' },
          h('span', null, t('confirmPace')),
          panelBadge(paceLabel(state, t), 'neutral'),
        ),
        h(
          'div',
          { className: 'se-workflow-footer-line' },
          h('span', null, t('autoOpen')),
          panelBadge(
            state.autoOpenReview === false ? t('off') : t('on'),
            state.autoOpenReview === false ? 'neutral' : 'business',
          ),
        ),
      );

      return { idle, content: idle ? [idleNode, reviewCard] : [stepList, reviewCard], footer };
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
      const { content, footer } = panelSections(state, t, openReview);
      return panelShell(t, [], content, footer);
    }

    /**
     * Render the input-dock panel: one collapsed row, or the shared flow in an
     * expanded body. Idle snapshots and the initial loading state render nothing.
     * @param {object | null | undefined} state - snapshot value.
     * @param {string | null} error - read failure.
     * @param {(key: string) => string} t - locale lookup.
     * @param {(path: string) => void} openReview - manual document opener.
     * @param {boolean} expanded - whether the flow body is open.
     * @param {() => void} onToggle - header click.
     * @returns {object | null} React element or null when the dock stays hidden
     */
    function renderDock(state, error, t, openReview, expanded, onToggle) {
      if (error) {
        return h(
          'section',
          { className: 'se-workflow-dock', 'data-dock': 'workflow', 'data-error': true },
          h('style', { dangerouslySetInnerHTML: { __html: PANEL_STYLE + DOCK_STYLE } }),
          h(
            'div',
            { className: 'se-workflow-dock-head', role: 'status', 'data-error': true },
            h('span', { className: 'se-workflow-dock-icon', 'aria-hidden': true }, h(WorkflowIcon, { size: 16 })),
            h('span', { className: 'se-workflow-dock-title' }, t('panelTitle')),
            h(
              'span',
              { className: 'se-workflow-dock-error', title: error },
              `${t('panelError')}：${error}`,
            ),
          ),
        );
      }
      if (!state) return null;
      const stepModel = deriveSteps(state);
      if (stepModel.idle) return null;
      const current = stepModel.steps.find((step) => step.status === 'current') ?? { key: 'triage' };
      const { content, footer } = expanded
        ? panelSections(state, t, openReview)
        : { content: [], footer: null };
      return h(
        'section',
        {
          className: 'se-workflow-dock',
          'data-dock': 'workflow',
          'data-expanded': expanded,
        },
        h('style', { dangerouslySetInnerHTML: { __html: PANEL_STYLE + DOCK_STYLE } }),
        h(
          'button',
          {
            type: 'button',
            className: 'se-workflow-dock-head',
            'data-dock-head': true,
            'aria-expanded': expanded,
            onClick: typeof onToggle === 'function' ? onToggle : undefined,
          },
          h('span', { className: 'se-workflow-dock-icon', 'aria-hidden': true }, h(WorkflowIcon, { size: 16 })),
          h('span', { className: 'se-workflow-dock-title' }, t('panelTitle')),
          h('span', { className: 'se-workflow-dock-step' }, t(current.key)),
          h('span', { className: 'se-workflow-dock-detail' }, stepDetail(current.key, state, stepModel, t)),
          h('span', { className: 'se-workflow-dock-chevron', 'aria-hidden': true }, expanded ? '▴' : '▾'),
        ),
        expanded ? h('div', { className: 'se-workflow-dock-body', 'data-dock-body': true }, ...content) : null,
        expanded ? footer : null,
      );
    }

    /**
     * Stable identity of one review request, used to open each once.
     * @param {object | null | undefined} state - workflow snapshot.
     * @returns {string | null} key
     */
    function reviewKey(state) {
      if (!state || !state.review || !state.review.path) return null;
      return `${state.review.path}@${state.review.section ?? state.review.reason ?? ''}`;
    }

    /**
     * Component-encode one id or path segment, keeping `:` literal for drive
     * letters. Matches the file-resource address grammar.
     * @param {unknown} segment - segment.
     * @returns {string} encoded segment
     */
    function encodeSegment(segment) {
      return encodeURIComponent(String(segment)).replace(/%3A/gi, ':');
    }

    /**
     * Encode a slash-separated path segment by segment.
     * @param {unknown} path - path.
     * @returns {string} encoded path
     */
    function encodePath(path) {
      return String(path)
        .replace(/\\/g, '/')
        .replace(/^(?:\.\/)+/, '')
        .split('/')
        .map(encodeSegment)
        .join('/');
    }

    /**
     * Empty state shown before the first se action writes a snapshot.
     * @returns {object} idle snapshot
     */
    function idleSnapshot() {
      return {
        version: 1,
        tier: null,
        stage: null,
        autonomy: 'standard',
        autonomyLabel: '',
        stops: '',
        autoOpenReview: true,
        evidence: { red: 0, green: 0, manual: 0 },
        gates: {},
        missing: [],
        sourceFiles: 0,
        sourceLines: 0,
        change: null,
        sections: { drafts: [], confirmed: [] },
        deviations: [],
        review: null,
        revision: 0,
        idle: true,
      };
    }

    /**
     * Follow one session's workflow snapshot while mounted, auto-opening each
     * new review request once. The Host file-change stream is the main refresh
     * path; a bounded poll remains only as the fallback for hosts without it.
     * Shared by the sidebar panel and the input dock.
     * @param {(root: string | null) => Promise<object>} readState - snapshot reader.
     * @param {(root: string | null, path: string) => void} openReview - document opener.
     * @param {(key: string) => string} useProjection - session projection hook.
     * @param {((root: string | null) => AsyncIterable<object> | null) | undefined} watchState - change-stream opener.
     * @returns {{ state: object | undefined, error: string | null, open: ((path: string) => void) | undefined }} snapshot state
     */
    function useWorkflowSnapshot(readState, openReview, useProjection, watchState) {
      const [state, setState] = React.useState(undefined);
      const [error, setError] = React.useState(null);
      const projection =
        typeof useProjection === 'function' ? useProjection('workingDirectory') : undefined;
      const root = typeof projection === 'string' && projection ? projection : null;

      React.useEffect(() => {
        let alive = true;
        let generation = 0;
        let stream = null;
        let timer = null;
        const hiddenNow = () =>
          typeof document !== 'undefined' && document.visibilityState === 'hidden';

        const refresh = async () => {
          try {
            const next = await readState(root);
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
                    openReview(root, next.review.path);
                    openedReviews.add(key);
                  } catch (error) {
                    // 失败不写入去重集合，下一次刷新会重试；只警告一次并保留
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

        const stopPoll = () => {
          if (timer === null) return;
          clearInterval(timer);
          timer = null;
        };
        const startPoll = () => {
          if (!alive || hiddenNow() || timer !== null) return;
          timer = setInterval(refresh, 1000);
        };
        const stopWatch = () => {
          const current = stream;
          stream = null;
          if (current === null) return;
          try {
            const closing = current.dispose();
            if (closing && typeof closing.catch === 'function') closing.catch(() => {});
          } catch {
            /* 释放失败不阻塞卸载 */
          }
        };
        const startWatch = () => {
          if (!alive || hiddenNow() || stream !== null) return;
          let current = null;
          try {
            current = typeof watchState === 'function' ? watchState(root) : null;
          } catch {
            current = null;
          }
          if (!current || typeof current[Symbol.asyncIterator] !== 'function') {
            startPoll();
            return;
          }
          stopPoll();
          stream = current;
          const own = ++generation;
          void (async () => {
            try {
              for await (const item of current) {
                if (!alive || own !== generation) return;
                const frame = item && item.value ? item.value : item;
                if (!frame) continue;
                if (frame.kind === 'ready') {
                  if (typeof item.accept === 'function') item.accept();
                  continue;
                }
                if (frame.kind === 'change') {
                  if (typeof item.accept === 'function') item.accept();
                  await refresh();
                }
              }
              if (alive && own === generation) {
                stream = null;
                startPoll();
              }
            } catch {
              // 宿主拒绝或中断变更流：退回有界轮询，面板照常可用。
              if (alive && own === generation) {
                stream = null;
                startPoll();
              }
            } finally {
              if (own === generation) {
                stream = null;
                try {
                  current.dispose?.();
                } catch {
                  /* 释放失败不阻塞 */
                }
              }
            }
          })();
        };
        const onVisibility = () => {
          if (typeof document === 'undefined') return;
          if (document.visibilityState === 'hidden') {
            generation += 1;
            stopWatch();
            stopPoll();
          } else {
            void refresh();
            startWatch();
          }
        };

        if (!hiddenNow()) {
          void refresh();
          startWatch();
        }
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', onVisibility);
        }
        return () => {
          alive = false;
          generation += 1;
          stopWatch();
          stopPoll();
          if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', onVisibility);
          }
        };
      }, [readState, openReview, root, watchState]);

      const open = typeof openReview === 'function' ? (path) => openReview(root, path) : undefined;
      return { state, error, open };
    }

    function WorkflowPanel({ t, readState, openReview, useProjection, watchState }) {
      const { state, error, open } = useWorkflowSnapshot(readState, openReview, useProjection, watchState);
      return renderPanel(state, error, t, open);
    }

    /**
     * Input-dock panel: collapsed by default, expanded on demand.
     * @param {object} props - slot props.
     * @returns {object | null} React element
     */
    function WorkflowDock({ t, readState, openReview, useProjection, watchState }) {
      const { state, error, open } = useWorkflowSnapshot(readState, openReview, useProjection, watchState);
      const [expanded, setExpanded] = React.useState(false);
      return renderDock(state, error, t, open, expanded, () => {
        setExpanded((value) => !value);
      });
    }

    return {
      inject: [
        'slots',
        'sidebarRight',
        'sidebarRightTabs',
        'locale',
        'shortcuts',
        'remote',
        'remote.workspaceFiles',
        'configForms',
      ],
      apply(ctx) {
        const t = ctx.locale.bind('seWorkflow');
        ctx.effect(
          () => ctx.locale.register('seWorkflow', dictionaries),
          'se-workflow: client dictionaries',
        );
        const statePathFor = (sessionId, root) => {
          const safe = String(sessionId).replace(/[^\w.-]+/g, '-').slice(0, 80) || 'anonymous';
          return root
            ? `${String(root).replace(/\\/g, '/')}/.sdd/sessions/${safe}.json`
            : `.sdd/sessions/${safe}.json`;
        };
        const panelDeps = (sessionId) => ({
          sessionId,
          openReview: (root, path) => {
            if (
              !path ||
              path.startsWith('/') ||
              path.startsWith('\\') ||
              path.includes('..') ||
              path.includes(':')
            ) {
              throw new Error('非法待审路径');
            }
            const target = root
              ? `${String(root).replace(/\\/g, '/')}/${path}`
              : path;
            ctx.sidebarRight.openResource(
              `dsh-resource://file/session/${encodeSegment(sessionId)}/${encodePath(target)}`,
            );
          },
          readState: async (root) => {
            const sessionPath = statePathFor(sessionId, root);
            const legacyPath = root
              ? `${String(root).replace(/\\/g, '/')}/.sdd/state.json`
              : '.sdd/state.json';
            const reasonOf = (result) =>
              String(
                result && result.error
                  ? result.error.code || result.error.message || result.error
                  : '读取失败',
              );
            const isNotFound = (reason) =>
              /not.?found|enoent|no such file|不存在/i.test(reason);
            let result = await ctx.remote.workspaceFiles.read(
              sessionId,
              sessionPath,
              {},
              undefined,
            );
            if (!result || result.ok !== true) {
              const reason = reasonOf(result);
              if (!isNotFound(reason)) return { error: reason };
              result = await ctx.remote.workspaceFiles.read(
                sessionId,
                legacyPath,
                {},
                undefined,
              );
            }
            if (!result || result.ok !== true) {
              const reason = reasonOf(result);
              if (isNotFound(reason)) return idleSnapshot();
              return { error: reason };
            }
            let snapshot;
            try {
              snapshot = JSON.parse(result.value.text);
            } catch {
              return { error: '状态文件不是合法 JSON' };
            }
            const name =
              snapshot && snapshot.change && snapshot.change.name
                ? String(snapshot.change.name)
                : '';
            if (!name || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) return snapshot;
            const changePath = root
              ? `${String(root).replace(/\\/g, '/')}/openspec/changes/${name}/.openspec.yaml`
              : `openspec/changes/${name}/.openspec.yaml`;
            let present;
            try {
              present = await ctx.remote.workspaceFiles.read(
                sessionId,
                changePath,
                {},
                undefined,
              );
            } catch {
              return snapshot;
            }
            if (present && present.ok === true) return snapshot;
            if (!isNotFound(reasonOf(present))) return snapshot;
            return {
              ...snapshot,
              change: null,
              sections: { drafts: [], confirmed: [] },
              evidence: { red: 0, green: 0, manual: 0 },
              missing: [],
              next: null,
              review: null,
            };
          },
          watchState: (root) => {
            const remote = ctx.remote;
            if (
              !remote ||
              typeof remote.$stream !== 'function' ||
              !remote.workspaceFiles ||
              typeof remote.workspaceFiles.changes !== 'function'
            ) {
              return null;
            }
            try {
              return remote.$stream({
                name: `se-workflow state of ${sessionId}`,
                open: (signal) => remote.workspaceFiles.changes(sessionId, statePathFor(sessionId, root), signal),
                ended: () => new Error(`se-workflow state watch of ${sessionId} ended`),
              });
            } catch {
              return null;
            }
          },
          // shortcut: 只监听会话快照；绕过 se 直接跑 openspec archive 时，
          // 面板要等下一次快照写入才清掉旧 change。真遇到再订阅 change 的 yaml。
        });

        const registerSidebar = () => {
          const disposers = [
            ctx.sidebarRightTabs.register({
              id: PANEL_ID,
              kind: PANEL_KIND,
              title: () => t('panelTitle'),
              guide: [
                {
                  id: 'workflow',
                  order: 10,
                  title: () => t('panelTitle'),
                  description: () => t('panelDescription'),
                  icon: WorkflowIcon,
                  commandId: 'se-workflow.open',
                },
              ],
            }),
            ctx.shortcuts.register({
              id: 'se-workflow.open',
              label: () => t('panelTitle'),
              aliases: ['se workflow', 'software engineering workflow'],
              defaults: {
                'desktop:macos': { code: 'KeyS', modifiers: ['meta', 'alt'] },
                'desktop:windows': { code: 'KeyS', modifiers: ['control', 'alt'] },
                'desktop:linux': { code: 'KeyS', modifiers: ['control', 'alt'] },
                'web:macos': { code: 'KeyS', modifiers: ['meta', 'alt'] },
                'web:windows': { code: 'KeyS', modifiers: ['control', 'alt'] },
              },
              regions: ['page'],
              modals: [],
              resolve: ({ target: element }) => {
                const target = ctx.sidebarRight.commandTarget(element);
                if (target === undefined) {
                  return { status: 'blocked', reason: t('shortcutNoSession') };
                }
                return {
                  status: 'handled',
                  run: () => ctx.sidebarRight.openTabFromTarget(PANEL_KIND, target),
                };
              },
            }),
            ctx.slots.inject('sidebar.right.pane.tab', () =>
              ctx.slots.register(
                {
                  name: 'sidebar.right.pane.tab',
                  key: PANEL_ID,
                  locale: 'seWorkflow',
                  inject: panelDeps,
                },
                WorkflowPanel,
              ),
            ),
            ctx.slots.inject('sidebar.right.pane.tab.title', () =>
              ctx.slots.register(
                {
                  name: 'sidebar.right.pane.tab.title',
                  key: PANEL_ID,
                  locale: 'seWorkflow',
                },
                WorkflowTitle,
              ),
            ),
          ];
          return () => {
            for (const dispose of disposers) dispose();
          };
        };

        const registerDock = () =>
          ctx.slots.inject('conversation.input.dock', () =>
            ctx.slots.register(
              {
                name: 'conversation.input.dock',
                id: PANEL_ID,
                order: 5,
                locale: 'seWorkflow',
                inject: panelDeps,
              },
              WorkflowDock,
            ),
          );

        const placementForm = ctx.configForms.get('se-workflow');
        const readPlacement = () => {
          const snapshot = placementForm.getSnapshot();
          const value = snapshot && snapshot.value ? snapshot.value.panelPlacement : undefined;
          return PLACEMENTS.includes(value) ? value : 'input';
        };
        // shortcut: only the on-screen Session's workflow tab is closed before
        // unregistering; saved tabs for other Sessions show the unavailable notice.
        const closeOpenWorkflowTabs = () => {
          const mounted = ctx.sidebarRight.mounted.getSnapshot();
          if (mounted === undefined) return;
          for (const tab of ctx.sidebarRight.openTabs.getSnapshot()) {
            if (tab.sessionId === mounted && tab.kind === PANEL_KIND) ctx.sidebarRight.close(tab.tabId);
          }
        };
        ctx.effect(() => {
          let dispose = () => {};
          let current = null;
          const sync = () => {
            const next = readPlacement();
            if (next === current) return;
            current = next;
            if (next === 'input') closeOpenWorkflowTabs();
            dispose();
            dispose = next === 'input' ? registerDock() : registerSidebar();
          };
          const unsubscribe = placementForm.subscribe(sync);
          sync();
          return () => {
            unsubscribe();
            dispose();
          };
        }, 'se-workflow: panel placement');

        ctx.effect(
          () =>
            ctx.slots.inject('plugins.row.config', () => {
              const disposers = CONFIG_PAGE_KEYS.map((key) =>
                ctx.slots.register(
                {
                  name: 'plugins.row.config',
                  key,
                  locale: 'seWorkflow',
                },
                ConfigPage,
                ),
              );
              return () => {
                for (const dispose of disposers) dispose();
              };
            }),
          'se-workflow: config page',
        );
      },
      __test: {
        PANEL_ID,
        PANEL_KIND,
        configOps,
        deriveSteps,
        readDraft,
        renderDock,
        renderPanel,
        reviewKey,
      },
    };
  },
});
