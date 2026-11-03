import 'reflect-metadata';
import { Body, Controller, Injectable, Module, Post, UseGuards } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { PushWebhookEvent, Zapiack } from '@zapiack/node';
import { afterEach, describe, expect, it } from 'vitest';
import { InjectZapiack, ZAPIACK, ZapiackEvents, ZapiackModule, ZapiackWebhookGuard } from '../src';

@Injectable()
class Mailer {
  constructor(@InjectZapiack() readonly zapiack: Zapiack) {}
}

@Controller('hooks')
class Hooks {
  @Post('zapiack')
  @UseGuards(ZapiackWebhookGuard)
  receive(@ZapiackEvents() events: PushWebhookEvent[], @Body() _body: unknown) {
    return { count: events.length, first: events[0]?.type ?? null };
  }
}

const SECRET = 'whsec_test_secret';
const body = JSON.stringify({ events: [{ type: 'push.clicked', messageId: 'm', deliveryId: 'd', sessionId: 's', externalUserId: 'u', platform: 'ios', at: '2026-11-01T00:00:00.000Z' }] });
const sign = (b: string, t = Math.floor(Date.now() / 1000)) => new Zapiack('sk_test').webhooks.sign(SECRET, b, t);

let app: NestExpressApplication | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(module: any): Promise<string> {
  app = await NestFactory.create<NestExpressApplication>(module, { rawBody: true, logger: false });
  await app.listen(0);
  return await app.getUrl();
}

describe('the module', () => {
  it('provides one client to any class, built from the options', async () => {
    const ref = await Test.createTestingModule({ imports: [ZapiackModule.forRoot({ apiKey: 'sk_test_1' })], providers: [Mailer] }).compile();
    expect(ref.get(Mailer).zapiack).toBeInstanceOf(Zapiack);
    expect(ref.get(ZAPIACK)).toBe(ref.get(Mailer).zapiack);
  });

  it('is global: a feature module does not have to import it again', async () => {
    @Module({ providers: [Mailer], exports: [Mailer] })
    class Feature {}
    const ref = await Test.createTestingModule({ imports: [ZapiackModule.forRoot({ apiKey: 'sk_test_1' }), Feature] }).compile();
    expect(ref.get(Mailer, { strict: false }).zapiack).toBeInstanceOf(Zapiack);
  });

  it('can be set up from something read later', async () => {
    @Module({ providers: [{ provide: 'KEY', useValue: 'sk_from_config' }], exports: ['KEY'] })
    class Settings {}
    const ref = await Test.createTestingModule({
      imports: [ZapiackModule.forRootAsync({ imports: [Settings], inject: ['KEY'], useFactory: async (key: string) => ({ apiKey: key }) })],
      providers: [Mailer],
    }).compile();
    expect(ref.get(Mailer).zapiack).toBeInstanceOf(Zapiack);
  });

  it('passes the client options on, and keeps the webhook secret out of them', async () => {
    const calls: string[] = [];
    const fetchSpy = (async (url: string, init: any) => {
      calls.push(`${url} ${init.headers.authorization}`);
      return new Response(JSON.stringify({ message: 'ok', status: 'queued', queued: 1 }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const ref = await Test.createTestingModule({
      imports: [ZapiackModule.forRoot({ apiKey: 'sk_test_abc', baseUrl: 'https://example.test/v1', fetch: fetchSpy, webhookSecret: SECRET })],
      providers: [Mailer],
    }).compile();
    await ref.get(Mailer).zapiack.sms.send({ phone: '+2348012345678', country: 'NG', message: 'hi' });
    expect(calls).toEqual(['https://example.test/v1/sms/send Bearer sk_test_abc']);
  });

  it('refuses a public app key, as the plain client does', async () => {
    await expect(Test.createTestingModule({ imports: [ZapiackModule.forRoot({ apiKey: 'pk_public' })] }).compile()).rejects.toThrow(/public app key/);
  });
});

describe('the webhook guard', () => {
  @Module({ imports: [ZapiackModule.forRoot({ apiKey: 'sk_test_1', webhookSecret: SECRET })], controllers: [Hooks] })
  class App {}

  const post = (url: string, payload: string, headers: Record<string, string>) =>
    fetch(`${url}/hooks/zapiack`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: payload });

  it('lets a genuine webhook through and hands the verified events to the handler', async () => {
    const url = await start(App);
    const res = await post(url, body, { 'zapiack-signature': sign(body) });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ count: 1, first: 'push.clicked' });
  });

  it.each([
    ['no signature', undefined],
    ['a wrong signature', `t=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}`],
    ['an old signature', sign(body, Math.floor(Date.now() / 1000) - 3600)],
  ])('answers 400 for %s', async (_name, header) => {
    const url = await start(App);
    const res = await post(url, body, header ? { 'zapiack-signature': header } : {});
    expect(res.status).toBe(400);
    expect(JSON.stringify(await res.json())).not.toMatch(/old|clock|match|malformed/i);
  });

  it('answers 400 when the body was changed after signing', async () => {
    const url = await start(App);
    const res = await post(url, body.replace('ios', 'web'), { 'zapiack-signature': sign(body) });
    expect(res.status).toBe(400);
  });

  it('fails loudly, not silently, when the app was not given the raw body', async () => {
    app = await NestFactory.create<NestExpressApplication>(App, { logger: false });
    await app.listen(0);
    const res = await post(await app.getUrl(), body, { 'zapiack-signature': sign(body) });
    expect(res.status).toBe(500);
  });
});
