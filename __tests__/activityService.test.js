describe('activityService', () => {
  let activityService;
  let userModelMock;
  let redisClientMock;

  beforeEach(() => {
    jest.resetModules();

    userModelMock = {
      update: jest.fn().mockResolvedValue([1]),
    };

    redisClientMock = {
      isOpen: false,
      set: jest.fn().mockResolvedValue('OK'),
    };

    jest.doMock('../models', () => ({
      User: userModelMock,
    }));
    jest.doMock('../redis/redisClient', () => ({
      redisClient: redisClientMock,
    }));

    activityService = require('../services/activityService');
    activityService.setLastActiveWriteIntervalMs(60_000);
    activityService.setRedisThrottlePrefix('activity:last-active:');
  });

  it('throttles repeated local writes inside the configured interval', async () => {
    const first = await activityService.markUserActive('user-1');
    const second = await activityService.markUserActive('user-1');

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(userModelMock.update).toHaveBeenCalledTimes(1);
  });

  it('uses redis NX throttle when redis is connected', async () => {
    redisClientMock.isOpen = true;
    redisClientMock.set
      .mockResolvedValueOnce('OK')
      .mockResolvedValueOnce(null);

    const first = await activityService.markUserActive('user-2');
    const second = await activityService.markUserActive('user-2');

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(redisClientMock.set).toHaveBeenCalledWith(
      'activity:last-active:user-2',
      '1',
      expect.objectContaining({
        NX: true,
        PX: 60_000,
      }),
    );
    expect(userModelMock.update).toHaveBeenCalledTimes(1);
  });
});
