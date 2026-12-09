import client from '@prometheus-io/client';

client.collectDefaultMetrics();

export const register = client.register;