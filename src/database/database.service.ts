import { setTimeout as delay } from 'node:timers/promises';
import {
  Inject,
  Injectable,
  type BeforeApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { STATES, type Connection } from 'mongoose';
import type { Configuration } from '../config/environment.js';

@Injectable()
export class DatabaseService
  implements OnModuleInit, BeforeApplicationShutdown
{
  private readonly shutdown = new AbortController();
  private initialConnection?: Promise<void>;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @Inject(ConfigService)
    private readonly config: ConfigService<Configuration>,
  ) {}

  onModuleInit(): void {
    this.initialConnection = this.connectUntilReady();
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.shutdown.abort();
    await this.initialConnection;
  }

  async isReady(): Promise<boolean> {
    const { db, readyState } = this.connection;
    if (!db || readyState !== STATES.connected) {
      return false;
    }

    try {
      await db.command({ ping: 1 }, { timeoutMS: 1000 });
      return true;
    } catch {
      return false;
    }
  }

  private async connectUntilReady(): Promise<void> {
    const { uri, options } = this.config.getOrThrow('database', {
      infer: true,
    });
    // The driver reconnects after a successful initial connection.
    let connected = await this.connection.asPromise().catch(() => undefined);
    while (!connected && !this.shutdown.signal.aborted) {
      const retry = await delay(5000, true, {
        signal: this.shutdown.signal,
      }).catch(() => false);
      if (!retry || this.shutdown.signal.aborted) {
        return;
      }
      connected = await this.connection
        .openUri(uri, options)
        .catch(() => undefined);
    }
  }
}
