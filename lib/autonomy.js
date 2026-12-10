/**
 * 自主挡位：放权程度的单一真源。
 *
 * 挡位只决定停点与展示文案；S/M/L 复杂度挡位仍由 `lib/classify.js` 判定，两者不要混用。
 */

export const AUTONOMY_LEVELS = ['supervised', 'standard', 'delegated'];

export const AUTONOMY_LABELS = {
  supervised: '盯紧',
  standard: '标准',
  delegated: '放权',
};

export const STOP_POINTS = {
  supervised: '需求分诊后、每个 spec 段后、tasks 前、每个任务后、归档前',
  standard: '需求分诊后、spec 全部写完、tasks 确认、每批 3–5 个任务后、归档前',
  delegated: '需求与计划确认后不再逐段或逐任务停；只在 material 偏差、阻塞或归档前停',
};

/**
 * 挡位的中文名；未知值回落到标准。
 * @param {string} level - autonomy 值。
 * @returns {string} label
 */
export function autonomyLabel(level) {
  return AUTONOMY_LABELS[level] ?? AUTONOMY_LABELS.standard;
}

/**
 * 该挡位的停点摘要；未知值回落到标准。
 * @param {string} level - autonomy 值。
 * @returns {string} stop points
 */
export function stopPoints(level) {
  return STOP_POINTS[level] ?? STOP_POINTS.standard;
}

/**
 * 注入系统提示词的挡位说明。
 * @param {string} level - autonomy 值。
 * @returns {string} prompt text
 */
export function autonomyPrompt(level) {
  const current = AUTONOMY_LEVELS.includes(level) ? level : 'standard';
  return (
    `走 se 流程时，当前自主挡位：${autonomyLabel(current)}（${current}）。` +
    `停点：${stopPoints(current)}。` +
    '不要沿用其他挡位的停点；以 se status 的输出为准。'
  );
}
