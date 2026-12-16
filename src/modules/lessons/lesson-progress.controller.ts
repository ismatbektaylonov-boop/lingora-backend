import {
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminPageQueryDto } from '../../common/content/content.dto.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { SceneSlugParamDto } from '../scenes/dto/scene.dto.js';
import {
  LessonProgressDto,
  LessonProgressPageDto,
} from './dto/lesson-progress.dto.js';
import { LessonProgressService } from './lesson-progress.service.js';

@ApiTags('Lesson Progress')
@ApiBearerAuth()
@ApiUnauthorizedResponse()
@UseGuards(JwtAuthGuard)
@Controller('users/me/progress')
export class LessonProgressController {
  constructor(
    @Inject(LessonProgressService)
    private readonly progress: LessonProgressService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: LessonProgressPageDto })
  list(
    @CurrentUser() { userId }: AuthenticatedUser,
    @Query() query: AdminPageQueryDto,
  ): Promise<LessonProgressPageDto> {
    return this.progress.listProgress(userId, query);
  }

  @Get(':slug')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: LessonProgressDto })
  @ApiNotFoundResponse({ description: 'Published scene is unavailable.' })
  detail(
    @CurrentUser() { userId }: AuthenticatedUser,
    @Param() { slug }: SceneSlugParamDto,
  ): Promise<LessonProgressDto> {
    return this.progress.getSceneProgress(userId, slug);
  }
}
