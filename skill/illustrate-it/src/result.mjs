/**
 * @typedef {{ code: string, path: string, message: string }} Problem
 * @typedef {'VALIDATION_ERROR' | 'NOT_FOUND' | 'FORBIDDEN' | 'INTERNAL_ERROR'} ErrorCode
 * @typedef {{ ok: false, code: ErrorCode, problems: Problem[] }} Failure
 */

/**
 * @template T
 * @typedef {{ ok: true, value: T }} Success
 */

/**
 * @template T
 * @typedef {Success<T> | Failure} Result
 */

/**
 * @template T
 * @param {T} value
 * @returns {Success<T>}
 */
export const ok = (value) => ({ ok: true, value });

/**
 * @param {ErrorCode} code
 * @param {Problem[]} problems
 * @returns {Failure}
 */
export const fail = (code, problems) => ({ ok: false, code, problems });

/**
 * @param {string} code
 * @param {string} path
 * @param {string} message
 * @returns {Problem}
 */
export const problem = (code, path, message) => ({ code, path, message });
