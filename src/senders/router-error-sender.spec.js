import {expect} from 'chai';
import HttpErrors from 'http-errors';
import {createRequestMock, createResponseMock} from '../utils/index.js';

import {
  RouterErrorSender,
  EXPOSED_ERROR_PROPERTIES,
} from './router-error-sender.js';

describe('RouterErrorSender', function () {
  describe('send', function () {
    it('should send an error response as utf-8 JSON', async function () {
      const error = HttpErrors.Unauthorized();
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
      const error = HttpErrors.Unauthorized();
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

    it('should use 500 when the error status code is not a number', async function () {
      const error = new Error();
      error.statusCode = 'NaN';
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      const json = await res.getBody();
      const data = JSON.parse(json);
      expect(data).to.be.eql({error: {message: 'Internal Server Error'}});
      expect(res.statusCode).to.be.eq(500);
    });

    it('should use 500 when the error status code is out of range', async function () {
      const error = new Error();
      error.statusCode = 99;
      const req = createRequestMock();
      const res = createResponseMock();
      const S = new RouterErrorSender();
      S.send(req, res, error);
      expect(res.statusCode).to.be.eq(500);
    });

    it('should send a message-only body when the error body has circular references', async function () {
      const error = HttpErrors.Unauthorized();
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
