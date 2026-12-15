import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DatabaseService } from '../../database/database.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  @Get()
  @ApiOkResponse({
    description: 'The API process is running.',
    schema: { example: { status: 'ok' } },
  })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOkResponse({
    description: 'MongoDB responded to a ping.',
    schema: { example: { status: 'ready' } },
  })
  @ApiServiceUnavailableResponse({
    description: 'MongoDB is unavailable.',
    schema: { example: { status: 'unavailable' } },
  })
  async ready(): Promise<{ status: 'ready' }> {
    if (!(await this.database.isReady())) {
      throw new ServiceUnavailableException({ status: 'unavailable' });
    }
    return { status: 'ready' };
  }
}
