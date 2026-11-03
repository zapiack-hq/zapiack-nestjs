# @zapiack/nestjs

Zapiack for NestJS. Inject the client anywhere, and verify webhooks with a guard.

```bash
npm install @zapiack/nestjs @zapiack/node
```

Needs NestJS 10 or 11 and Node.js 18 or later.

## Set up

```ts
import { Module } from '@nestjs/common';
import { ZapiackModule } from '@zapiack/nestjs';

@Module({
  imports: [ZapiackModule.forRoot({ apiKey: process.env.ZAPIACK_API_KEY, webhookSecret: process.env.ZAPIACK_WEBHOOK_SECRET })],
})
export class AppModule {}
```

Or read the options from your configuration first:

```ts
ZapiackModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({ apiKey: config.getOrThrow('ZAPIACK_API_KEY') }),
});
```

The module is global, so import it once. The options are those of the [Node client](../node/README.md), plus `webhookSecret`.

## Send

```ts
import { Injectable } from '@nestjs/common';
import { Zapiack } from '@zapiack/node';
import { InjectZapiack } from '@zapiack/nestjs';

@Injectable()
export class Orders {
  constructor(@InjectZapiack() private readonly zapiack: Zapiack) {}

  shipped(userId: string) {
    return this.zapiack.push.send({ target: { externalUserIds: [userId] }, title: 'Your order has shipped', body: 'Tap to track it' });
  }
}
```

What you inject is the Node client itself, so every call is available: `email` (with contacts, segments, templates and their images, domains), `sms` and `push`. The [Node README](../node/README.md) lists them.

## Receive webhooks

Webhook signatures are computed over the exact bytes sent, so the app has to keep the raw body:

```ts
const app = await NestFactory.create(AppModule, { rawBody: true });
```

```ts
import { Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import type { PushWebhookEvent } from '@zapiack/node';
import { ZapiackEvents, ZapiackWebhookGuard } from '@zapiack/nestjs';

@Controller('hooks')
export class Hooks {
  @Post('zapiack')
  @HttpCode(204)
  @UseGuards(ZapiackWebhookGuard)
  receive(@ZapiackEvents() events: PushWebhookEvent[]) {
    for (const event of events) {
      if (event.type === 'push.clicked') console.log(event.externalUserId, event.messageId);
    }
  }
}
```

A request with a missing, wrong or old signature gets `400` and never reaches your handler. A missing `webhookSecret` or a missing
raw body is a setup mistake and fails with `500`, so it cannot pass unnoticed.

## Tests

```
npm test
```
