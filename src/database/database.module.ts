import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import type { Configuration } from '../config/environment.js';
import { DatabaseService } from './database.service.js';

const logger = new Logger('DatabaseModule');

@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Configuration>) => {
        const { uri, options } = config.getOrThrow('database', { infer: true });
        return {
          uri,
          ...options,
          lazyConnection: true,
          onConnectionCreate: (connection) => {
            connection.on('error', () =>
              logger.warn('MongoDB connection error.'),
            );
          },
        };
      },
    }),
  ],
  providers: [DatabaseService],
  exports: [DatabaseService],
})
export class DatabaseModule {}
