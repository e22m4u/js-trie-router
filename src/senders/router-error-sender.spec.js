import {expect} from 'chai';
import HttpErrors from 'http-errors';
import {format} from '@e22m4u/js-format';
import {createRequestMock, createResponseMock} from '../utils/index.js';

import {
  RouterErrorSender,
  EXPOSED_ERROR_PROPERTIES,
} from './router-error-sender.js';

describe('RouterErrorSender', function () {
  describe('send', function () {
    it('should send an error response as utf-8 JSON', async function () {
      const error = new HttpErrors.Unauthorized();
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Unauthorized'}});
      expect(res.statusCode).to.be.eq(401);
      expect(res.getHeader('Content-Type')).to.be.eq(
        'application/json; charset=utf-8',
      );
    });

    it('should expose only specified properties of the given error', async function () {
      const error = new HttpErrors.Unauthorized();
      EXPOSED_ERROR_PROPERTIES.forEach(name => (error[name] = name));
      error.shouldNotBeExposedProp = 'shouldNotBeExposedProp';
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      const expectedData = {error: {message: 'Unauthorized'}};
      EXPOSED_ERROR_PROPERTIES.forEach(
        name => (expectedData.error[name] = name),
      );
      expect(data.error).not.to.have.property('shouldNotBeExposedProp');
      expect(data).to.be.eql(expectedData);
      expect(res.statusCode).to.be.eq(401);
      expect(res.getHeader('Content-Type')).to.be.eq(
        'application/json; charset=utf-8',
      );
    });

    it('should use a status message when the error has no message', async function () {
      const error = new Error();
      error.statusCode = 404;
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Not Found'}});
      expect(res.statusCode).to.be.eq(404);
    });

    it('should use the status message filled in by the error library', async function () {
      const error = new HttpErrors.PayloadTooLarge();
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Payload Too Large'}});
      expect(res.statusCode).to.be.eq(413);
    });

    it('should use the same status message when the error has no message', async function () {
      const error = new Error();
      error.statusCode = 413;
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Payload Too Large'}});
      expect(res.statusCode).to.be.eq(413);
    });

    it('should use the same status message for the 422 status code', async function () {
      const error = new Error();
      error.statusCode = 422;
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Unprocessable Entity'}});
      expect(res.statusCode).to.be.eq(422);
    });

    it('should keep a custom message that differs from the status message', async function () {
      const error = new HttpErrors.PayloadTooLarge('File is too big');
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'File is too big'}});
      expect(res.statusCode).to.be.eq(413);
    });

    it('should use the stringified status code for unknown statuses', async function () {
      const error = new Error();
      error.statusCode = 599;
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: '599'}});
      expect(res.statusCode).to.be.eq(599);
    });

    it('should send a 500 response with the violation text when the error status code is not an Integer', async function () {
      const values = ['NaN', '404abc', NaN, 3.14];
      for (const statusCode of values) {
        const error = new Error('Something went wrong');
        error.statusCode = statusCode;
        error.code = 'SOMETHING_WENT_WRONG';
        const req = createRequestMock();
        const res = createResponseMock();
        const S = new RouterErrorSender();
        S.send(req, res, error);
        const json = await res.getBody();
        const data = JSON.parse(json);
        const message = format(
          'Property "statusCode" must be an Integer from 100 to 999, ' +
            'but %v was given.',
          statusCode,
        );
        expect(data).to.be.eql({error: {message}});
        expect(res.statusCode).to.be.eq(500);
        expect(res.getHeader('Content-Type')).to.be.eq(
          'application/json; charset=utf-8',
        );
      }
    });

    it('should send a 500 response with the violation text when the error status code is out of range', async function () {
      const values = [0, 99, 1000, -1, '', true];
      for (const statusCode of values) {
        const error = new Error('Something went wrong');
        error.statusCode = statusCode;
        error.details = {reason: 'Something went wrong'};
        const req = createRequestMock();
        const res = createResponseMock();
        const S = new RouterErrorSender();
        S.send(req, res, error);
        const json = await res.getBody();
        const data = JSON.parse(json);
        const message = format(
          'Property "statusCode" must be an Integer from 100 to 999, ' +
            'but %v was given.',
          statusCode,
        );
        expect(data).to.be.eql({error: {message}});
        expect(res.statusCode).to.be.eq(500);
        expect(res.getHeader('Content-Type')).to.be.eq(
          'application/json; charset=utf-8',
        );
      }
    });

    it('should send a message-only body when the error body has circular references', async function () {
      const error = new HttpErrors.Unauthorized();
      error.details = {};
      error.details.self = error.details;
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Unauthorized'}});
      expect(res.statusCode).to.be.eq(401);
      expect(res.getHeader('Content-Type')).to.be.eq(
        'application/json; charset=utf-8',
      );
    });

    it('should send a message-only body when the error body has BigInt values', async function () {
      const error = new Error('Something went wrong');
      error.code = 100n;
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Something went wrong'}});
      expect(res.statusCode).to.be.eq(500);
    });

    it('should accept a non-object error', async function () {
      const values = [
        ['Something went wrong', 'Something went wrong'],
        [42, '42'],
      ];
      for (const [error, message] of values) {
        const req = createRequestMock();
        const res = createResponseMock();
        const S = new RouterErrorSender();
        S.send(req, res, error);
        const json = await res.getBody();
        const data = JSON.parse(json);
        expect(data).to.be.eql({error: {message}});
        expect(res.statusCode).to.be.eq(500);
      }
    });

    it('should send a 500 response when the error is null or undefined', async function () {
      for (const error of [null, undefined]) {
        const req = createRequestMock();
        const res = createResponseMock();
        const S = new RouterErrorSender();
        S.send(req, res, error);
        const json = await res.getBody();
        const data = JSON.parse(json);
        expect(data).to.be.eql({error: {message: 'Internal Server Error'}});
        expect(res.statusCode).to.be.eq(500);
      }
    });

    it('should accept a numeric string as the error status code', async function () {
      const error = new Error();
      error.statusCode = '404';
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Not Found'}});
      expect(res.statusCode).to.be.eq(404);
    });
  });

  describe('send404', function () {
    it('should send a plain text', async function () {
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send404(req, res);
      const body = await res.getBody();
      expect(body).to.be.eql('404 Not Found');
      expect(res.statusCode).to.be.eq(404);
      expect(res.getHeader('Content-Type')).to.be.eq(
        'text/plain; charset=utf-8',
      );
    });
  });
});
