const request = require('supertest');

describe('POST /api/app/analytics', () => {
  let app;
  let analyticsServiceMock;

  beforeEach(() => {
    jest.resetModules();
    analyticsServiceMock = {
      track: jest.fn().mockResolvedValue(undefined),
    };

    jest.doMock('../services/analyticsService', () => analyticsServiceMock);
    ({ app } = require('../server'));
  });

  it('accepts client analytics events', async () => {
    const res = await request(app)
      .post('/api/app/analytics')
      .send({
        eventName: 'page_view',
        sessionId: 'session-1',
        path: '/play',
        properties: { pathname: '/play' },
      })
      .expect(202);

    expect(res.body).toEqual({ accepted: true });
    expect(analyticsServiceMock.track).toHaveBeenCalledWith(
      'page_view',
      expect.objectContaining({
        source: 'client',
        sessionId: 'session-1',
      }),
    );
  });
});
