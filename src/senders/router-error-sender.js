import {message as statusMessages} from 'statuses';
import {getRequestPathname} from '../utils/index.js';
import {DebuggableService} from '../debuggable-service.js';

/**
 * Exposed error properties.
 *
 * @type {string[]}
 */
export const EXPOSED_ERROR_PROPERTIES = ['code', 'details'];

/**
 * Normalizes the given value to a valid HTTP status code.
 * Returns the default value when the given one cannot be
 * used as an HTTP status code.
 *
 * @param {*} value
 * @param {number} defaultValue
 * @returns {number}
 */
function normalizeStatusCode(value, defaultValue) {
  const statusCode = Number(value);
  return Number.isInteger(statusCode) && statusCode >= 100 && statusCode <= 999
    ? statusCode
    : defaultValue;
}

/**
 * Returns a message for the given HTTP status code.
 * Unknown codes are represented by their string value.
 *
 * @param {number} statusCode
 * @returns {string}
 */
function getStatusMessage(statusCode) {
  return statusMessages[statusCode] ?? String(statusCode);
}

/**
 * Router error sender.
 */
export class RouterErrorSender extends DebuggableService {
  /**
   * Handle.
   *
   * @param {import('http').IncomingMessage} request
   * @param {import('http').ServerResponse} response
   * @param {Error} error
   * @returns {undefined}
   */
  send(request, response, error) {
    const debug = this.getDebuggerFor(this.send);
    let safeError = {};
    if (error) {
      if (typeof error === 'object') {
        safeError = error;
      } else {
        safeError = {message: String(error)};
      }
    }
    const statusCode = normalizeStatusCode(
      error.statusCode || error.status,
      500,
    );
    const body = {error: {}};
    if (safeError.message && typeof safeError.message === 'string') {
      body.error.message = safeError.message;
    } else {
      body.error.message = getStatusMessage(statusCode);
    }
    EXPOSED_ERROR_PROPERTIES.forEach(name => {
      if (name in safeError) {
        body.error[name] = safeError[name];
      }
    });
    // тело ошибки может содержать данные, которые невозможно
    // сериализовать (циклические ссылки, значения BigInt и т.п.),
    // в таком случае отправляется ответ только с сообщением,
    // чтобы исключение не прервало отправку ответа клиенту
    let payload;
    try {
      payload = JSON.stringify(body, null, 2);
    } catch (error) {
      debug(
        'The error body cannot be serialized (%s), ' +
          'the message-only body has been sent.',
        error instanceof Error ? error.message : String(error),
      );
      payload = JSON.stringify({error: {message: body.error.message}}, null, 2);
    }
    response.statusCode = statusCode;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(payload, 'utf-8');
    debug(
      '%s error has been sent for the request %s %v.',
      statusCode,
      request.method,
      getRequestPathname(request),
    );
  }

  /**
   * Send 404.
   *
   * @param {import('http').IncomingMessage} request
   * @param {import('http').ServerResponse} response
   * @returns {undefined}
   */
  send404(request, response) {
    const debug = this.getDebuggerFor(this.send404);
    response.statusCode = 404;
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.end('404 Not Found', 'utf-8');
    debug(
      '404 error has been sent for the request %s %v.',
      request.method,
      getRequestPathname(request),
    );
  }
}
