import { createClient } from 'redis';

export function createRedisClient(configService, onError, { waitForever = false } = {}) {
    const client = createClient({
        url: configService.getValue('redisUrl'),
        // node-redis rejects queued commands after 5s; pub/sub keeps them queued until Redis is back
        ...(waitForever ? { commandOptions: { timeout: undefined } } : {})
    });

    client.on('error', onError);
    client.connect().catch(onError);

    return client;
}
