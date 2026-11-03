import { DynamicModule, Global, Inject, Module, Provider } from '@nestjs/common';
import { Zapiack, ZapiackOptions } from '@zapiack/node';
import { ZAPIACK, ZAPIACK_OPTIONS } from './constants';
import { ZapiackWebhookGuard } from './webhook.guard';

export interface ZapiackModuleOptions extends ZapiackOptions {
  /**
   * The signing secret of your webhook endpoint (`whsec_…`). Set it here to let `@UseGuards(ZapiackWebhookGuard)` check
   * incoming webhooks without naming the secret again.
   */
  webhookSecret?: string;
}

export interface ZapiackModuleAsyncOptions {
  imports?: any[];
  inject?: any[];
  useFactory: (...args: any[]) => ZapiackModuleOptions | Promise<ZapiackModuleOptions>;
}

const clientProvider: Provider = {
  provide: ZAPIACK,
  inject: [ZAPIACK_OPTIONS],
  useFactory: (options: ZapiackModuleOptions) => {
    const { webhookSecret: _unused, ...clientOptions } = options;
    return new Zapiack(clientOptions);
  },
};

@Global()
@Module({})
export class ZapiackModule {
  /** Set the client up once, with options you have in hand. */
  static forRoot(options: ZapiackModuleOptions = {}): DynamicModule {
    return {
      module: ZapiackModule,
      providers: [{ provide: ZAPIACK_OPTIONS, useValue: options }, clientProvider, ZapiackWebhookGuard],
      exports: [ZAPIACK, ZAPIACK_OPTIONS, ZapiackWebhookGuard],
    };
  }

  /** Set the client up from something that has to be read first, such as `ConfigService`. */
  static forRootAsync(options: ZapiackModuleAsyncOptions): DynamicModule {
    return {
      module: ZapiackModule,
      imports: options.imports ?? [],
      providers: [{ provide: ZAPIACK_OPTIONS, inject: options.inject ?? [], useFactory: options.useFactory }, clientProvider, ZapiackWebhookGuard],
      exports: [ZAPIACK, ZAPIACK_OPTIONS, ZapiackWebhookGuard],
    };
  }
}

/** Puts the client into a constructor: `constructor(@InjectZapiack() private readonly zapiack: Zapiack) {}` */
export const InjectZapiack = () => Inject(ZAPIACK);
