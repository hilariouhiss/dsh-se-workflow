/**
 * Dependency declaration changes.
 *
 * The tier escalator used to fire on the manifest path alone, so a version-only
 * package.json edit cost an L. This module answers the narrower question: does
 * this write touch a dependency declaration?
 */

const LOCKFILE_RE =
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|go\.sum|Cargo\.lock|poetry\.lock|Pipfile\.lock|composer\.lock)$/i;
const COMPARABLE_RE = /(^|\/)(package\.json|pyproject\.toml|requirements[\w.-]*\.txt)$/i;
const PACKAGE_JSON_RE = /(^|\/)package\.json$/i;
const FIELD_RE = /dependencies|devdependencies|peerdependencies|optionaldependencies|overrides|resolutions/i;

const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
  'overrides',
  'resolutions',
];

/**
 * Normalize separators so Windows and POSIX spellings agree.
 * @param {unknown} path - file path.
 * @returns {string} slash-separated path
 */
function normalized(path) {
  return String(path ?? '').replace(/\\/g, '/');
}

/**
 * Lockfiles and resolved graphs carry the dependency state itself.
 * @param {unknown} path - file path.
 * @returns {boolean} whether a write must count as a dependency change
 */
export function isLockfile(path) {
  return LOCKFILE_RE.test(normalized(path));
}

/**
 * Manifests whose declarations can be compared when the old content is known.
 * @param {unknown} path - file path.
 * @returns {boolean} whether the file is a comparable manifest
 */
export function isComparableManifest(path) {
  return COMPARABLE_RE.test(normalized(path));
}

/**
 * Pull the old and new text out of a write tool's arguments.
 * @param {unknown} args - parsed tool arguments.
 * @returns {{ input: string, oldText: string, newText: string, kind: 'patch'|'edit'|'write'|'none' }} change
 */
function textsOf(args) {
  const record = args && typeof args === 'object' ? args : {};
  const input = typeof record.input === 'string' ? record.input : '';
  const oldText =
    typeof record.old_string === 'string'
      ? record.old_string
      : typeof record.oldText === 'string'
        ? record.oldText
        : '';
  const newText =
    typeof record.new_string === 'string'
      ? record.new_string
      : typeof record.newText === 'string'
        ? record.newText
        : typeof record.content === 'string'
          ? record.content
          : '';
  const kind = input ? 'patch' : newText ? (oldText ? 'edit' : 'write') : 'none';
  return { input, oldText, newText, kind };
}

/**
 * Rebuild the written document when the tool supplies enough text.
 * @param {{ input: string, oldText: string, newText: string, kind: string }} change - payload.
 * @param {string} before - current file content.
 * @returns {string | undefined} after content, or undefined when it cannot be rebuilt
 */
function afterOf(change, before) {
  if (change.kind === 'write') return change.newText;
  const normalizedBefore = before.replace(/\r\n?/g, '\n');
  const oldText = change.oldText.replace(/\r\n?/g, '\n');
  if (change.kind === 'edit' && oldText && normalizedBefore.includes(oldText)) {
    return normalizedBefore.split(oldText).join(change.newText.replace(/\r\n?/g, '\n'));
  }
  return undefined;
}

/**
 * Read the dependency declarations of one package.json text.
 * @param {unknown} path - file path.
 * @param {string} text - JSON text.
 * @returns {Array<[string, unknown]> | undefined} declarations, or undefined when unparsable
 */
function dependencyMaps(path, text) {
  if (!PACKAGE_JSON_RE.test(normalized(path))) return undefined;
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!json || typeof json !== 'object') return undefined;
  return DEPENDENCY_FIELDS.map((field) => [field, json[field] === undefined ? null : json[field]]);
}

/**
 * Compare declarations exactly, when both documents are parsable.
 * @param {unknown} path - file path.
 * @param {string} before - current document.
 * @param {string} after - written document.
 * @returns {boolean | undefined} verdict, or undefined when unparsable
 */
function mapsDiffer(path, before, after) {
  const oldMap = dependencyMaps(path, before);
  const newMap = dependencyMaps(path, after);
  if (oldMap === undefined || newMap === undefined) return undefined;
  return JSON.stringify(oldMap) !== JSON.stringify(newMap);
}

/**
 * Changed lines per side: patch hunks use only +/- lines, edits use the fragments.
 * @param {{ input: string, oldText: string, newText: string, kind: string }} change - payload.
 * @returns {{ added: string[], removed: string[] }} lines
 */
function changedLines(change) {
  if (change.kind === 'patch') {
    const added = [];
    const removed = [];
    for (const line of change.input.split('\n')) {
      if (line.startsWith('+++') || line.startsWith('---')) continue;
      if (line.startsWith('+')) added.push(line.slice(1));
      else if (line.startsWith('-')) removed.push(line.slice(1));
    }
    return { added, removed };
  }
  return { added: [change.newText], removed: [change.oldText] };
}

/**
 * Keyword fallback: a field name enters or leaves the changed text.
 * @param {{ input: string, oldText: string, newText: string, kind: string }} change - payload.
 * @returns {boolean} whether a dependency field is mentioned on one side only
 */
function keywordChanged(change) {
  const { added, removed } = changedLines(change);
  const has = (lines) => lines.some((line) => FIELD_RE.test(line));
  return has(added) !== has(removed);
}

/**
 * Decide whether one write touches a dependency declaration.
 * @param {{ path?: string, args?: object, before?: string }} input - one observed write.
 * @returns {boolean} whether newDependency should fire
 */
export function dependencyChanged({ path, args, before } = {}) {
  if (isLockfile(path)) return true;
  if (!isComparableManifest(path)) return false;
  const change = textsOf(args);
  if (typeof before === 'string') {
    const after = afterOf(change, before);
    if (typeof after === 'string') {
      const verdict = mapsDiffer(path, before, after);
      if (verdict !== undefined) return verdict;
    }
  }
  return keywordChanged(change);
}
