/**
 * Project-root resolution for the `sdd` tool and the TDD gate.
 *
 * `agent.session.header.cwd` is the directory the Session was *created* in.
 * The `working_directory` tool later records changes in a Session projection
 * (`workingDirectory.get(session)`), so the header may be stale — e.g. a
 * Session started in default-workspace, then `cd E:\ordo`. Prefer the live
 * directory; fall back to the header only when the service cannot answer.
 */

/**
 * Read the working-directory service without requiring it in `inject`.
 *
 * Cordis throws on `ctx.workingDirectory` when the service is not injected, so
 * use the safe getter first; plain test contexts still expose the property.
 *
 * @param {object | undefined} ctx - plugin context
 * @returns {object | undefined} service
 */
function workingDirectoryOf(ctx) {
  if (!ctx) return undefined;
  if (typeof ctx.get === 'function') {
    try {
      const service = ctx.get('workingDirectory');
      if (service) return service;
    } catch {
      /* fall through */
    }
  }
  try {
    return ctx.workingDirectory;
  } catch {
    return undefined;
  }
}

/**
 * Build the root resolver.
 *
 * @param {object} options
 * @param {object} [options.ctx] - plugin context; may expose `workingDirectory`
 * @param {object} [options.config] - resolved config; `projectRoot` overrides everything
 * @param {string} [options.fallbackCwd] - process cwd, injectable for tests
 * @returns {(agent: object | undefined) => Promise<string>} resolver
 */
export function createRootOf({ ctx, config, fallbackCwd = process.cwd() }) {
  return async (agent) => {
    if (config && typeof config.projectRoot === 'string' && config.projectRoot) {
      return config.projectRoot;
    }

    const directory = workingDirectoryOf(ctx);

    // 1) Live directory: follows `working_directory` (the projection), not the
    //    Session's original cwd. No I/O, no side effects.
    if (directory && typeof directory.get === 'function') {
      try {
        const session = agent && agent.session;
        const live = session ? directory.get(session) : undefined;
        if (typeof live === 'string' && live) return live;
      } catch {
        /* fall through */
      }
    }

    // 2) Let the service validate / restore a vanished directory.
    if (directory && typeof directory.ensure === 'function') {
      try {
        const resolved = await directory.ensure(agent);
        if (typeof resolved === 'string' && resolved) return resolved;
      } catch {
        /* fall through */
      }
    }

    // 3) Session's original directory (works without the working-directory service).
    try {
      const header = agent && agent.session && agent.session.header;
      if (header && typeof header.cwd === 'string' && header.cwd) return header.cwd;
    } catch {
      /* fall through */
    }

    // 4) Service default, then the process directory.
    if (directory && typeof directory.defaultDirectory === 'string' && directory.defaultDirectory) {
      return directory.defaultDirectory;
    }
    return fallbackCwd;
  };
}
