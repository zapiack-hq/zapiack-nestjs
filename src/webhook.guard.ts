import { BadRequestException, CanActivate, createParamDecorator, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { PushWebhookEvent, Zapiack } from '@zapiack/node';
import { ZAPIACK, ZAPIACK_EVENTS_KEY, ZAPIACK_OPTIONS } from './constants';
import type { ZapiackModuleOptions } from './module';

interface WebhookRequest {
  rawBody?: Buffer | string;
  headers: Record<string, string | string[] | undefined>;
  [ZAPIACK_EVENTS_KEY]?: PushWebhookEvent[];
}

/**
 * Checks the `Zapiack-Signature` of a request before your handler runs, and answers 400 when it is missing, wrong or old.
 *
 * It needs the raw body, so create the app with `NestFactory.create(AppModule, { rawBody: true })`.
 */
@Injectable()
export class ZapiackWebhookGuard implements CanActivate {
  constructor(
    @Inject(ZAPIACK) private readonly zapiack: Zapiack,
    @Inject(ZAPIACK_OPTIONS) private readonly options: ZapiackModuleOptions,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<WebhookRequest>();
    const secret = this.options.webhookSecret;
    if (!secret) throw new Error('ZapiackWebhookGuard needs `webhookSecret` in the module options.');
    if (request.rawBody === undefined) {
      throw new Error('ZapiackWebhookGuard needs the raw request body. Create the app with NestFactory.create(AppModule, { rawBody: true }).');
    }

    const header = request.headers['zapiack-signature'];
    try {
      const payload = this.zapiack.webhooks.verify<{ events: PushWebhookEvent[] }>(request.rawBody, Array.isArray(header) ? header[0] : header, secret);
      request[ZAPIACK_EVENTS_KEY] = payload.events ?? [];
      return true;
    } catch {
      // The reason stays out of the answer: it tells a forger which part of the signature to fix.
      throw new BadRequestException('Invalid webhook signature');
    }
  }
}

/** The verified events of a webhook request. Use it together with `ZapiackWebhookGuard`. */
export const ZapiackEvents = createParamDecorator((_data: unknown, context: ExecutionContext): PushWebhookEvent[] => {
  return context.switchToHttp().getRequest<WebhookRequest>()[ZAPIACK_EVENTS_KEY] ?? [];
});
