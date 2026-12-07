/**
 * Client half of the software-engineering workflow bundle.
 *
 * T5 registered the Web module; T6 adds the Plugins config page for the
 * `se-workflow` row. The right-sidebar "SDD 工作流" panel follows in T7.
 * React comes from the browser module table; no Harness client package is
 * imported as a module.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-se-workflow',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const AUTONOMY = ['supervised', 'standard', 'delegated'];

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
          status ? h('span', { role: 'status' }, status) : null,
        ),
      );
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
    };
  },
});
