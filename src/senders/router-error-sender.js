import {STATUS_CODES} from 'node:http';
import {getRequestPathname} from '../utils/index.js';
import {InvalidArgumentError} from '@e22m4u/js-format';
import {DebuggableService} from '../debuggable-service.js';

/**
 * Exposed error properties.
 *
 * @type {string[]}
 */
export const EXPOSED_ERROR_PROPERTIES = ['code', 'details'];

/**
 * Отсутствие кода статуса означает использование значения
 * по умолчанию, а некорректный код статуса приводит
 * к исключению (см. метод send), чтобы ошибка приложения
 * не была скрыта подменой статуса ответа.
 *
 * @param {*} value
 * @param {number} defaultValue
 * @returns {number}
 */
function getStatusCode(value, defaultValue) {
  if (value === undefined || value === null) {
    return defaultValue;
  }
  const statusCode = Number(value);
  if (!Number.isInteger(statusCode) || statusCode < 100 || statusCode > 999) {
    throw new InvalidArgumentError(
      'Property "statusCode" must be an Integer from 100 to 999, ' +
        'but %v was given.',
      value,
    );
  }
  return statusCode;
}

/**
 * Тексты статусов берутся из встроенного словаря Node.js.
 * Он совпадает со словарем пакета "statuses" версии 2,
 * который используется пакетом "http-errors" для
 * автозаполнения сообщения ошибки, поэтому сообщение
 * по умолчанию и автозаполненное сообщение совпадают.
 *
 * @param {number} statusCode
 * @returns {string}
 */
function getStatusMessage(statusCode) {
  return STATUS_CODES[statusCode] ?? String(statusCode);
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
    // некорректный код статуса ошибки не должен скрывать причину
    // за абстрактным "Internal Server Error", поэтому клиенту
    // отправляется 500 с текстом допущенного нарушения
    let statusCode;
    let statusCodeError;
    try {
      statusCode = getStatusCode(safeError.statusCode ?? safeError.status, 500);
    } catch (caughtError) {
      statusCode = 500;
      statusCodeError = caughtError;
    }
    if (statusCodeError) {
      debug(
        'The error status code is invalid (%s), the 500 response ' +
          'with the violation text has been sent.',
        statusCodeError.message,
      );
    }
    const body = {error: {}};
    // если код статуса некорректен, то сообщением ответа
    // становится текст нарушения (он указывает разработчику
    // на причину), а свойства исходной ошибки не передаются,
    // так как ответ описывает не саму ошибку, а нарушение
    // в ее структуре
    if (statusCodeError) {
      body.error.message = statusCodeError.message;
    } else {
      const errorMessage =
        typeof safeError.message === 'string' ? safeError.message : '';
      if (errorMessage) {
        body.error.message = errorMessage;
      } else {
        body.error.message = getStatusMessage(statusCode);
      }
      // свойства исходной ошибки передаются клиенту, только если
      // ответ описывает саму ошибку, а не нарушение в ее структуре
      EXPOSED_ERROR_PROPERTIES.forEach(name => {
        if (name in safeError) {
          body.error[name] = safeError[name];
        }
      });
    }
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
