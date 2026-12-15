import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  PublicSceneDetailDto,
  PublicScenePageDto,
  PublicSceneQueryDto,
  SceneSlugParamDto,
} from './dto/scene.dto.js';
import { ScenesService } from './scenes.service.js';

@ApiTags('Scenes')
@ApiBadRequestResponse({
  description: 'Invalid catalog filters or pagination.',
})
@Controller('scenes')
export class ScenesController {
  constructor(@Inject(ScenesService) private readonly scenes: ScenesService) {}

  @Get()
  @ApiOkResponse({ type: PublicScenePageDto })
  list(@Query() query: PublicSceneQueryDto): Promise<PublicScenePageDto> {
    return this.scenes.listPublic(query);
  }

  @Get(':slug')
  @ApiOkResponse({ type: PublicSceneDetailDto })
  @ApiNotFoundResponse()
  detail(@Param() { slug }: SceneSlugParamDto): Promise<PublicSceneDetailDto> {
    return this.scenes.getPublic(slug);
  }
}
