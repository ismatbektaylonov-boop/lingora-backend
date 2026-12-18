import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/current-user.decorator.js';
import { SceneSlugParamDto } from '../scenes/dto/scene.dto.js';
import { AnswerEvaluationService } from './answer-evaluation.service.js';
import {
  LessonAnswerResultDto,
  LessonCharacterFeedbackDto,
  PreviewLessonAnswerDto,
  SubmitLessonAnswerDto,
} from './dto/lesson-answer.dto.js';
import { LessonDto } from './dto/lesson.dto.js';
import { LessonsService } from './lessons.service.js';

@ApiTags('Lessons')
@ApiBearerAuth()
@ApiUnauthorizedResponse()
@ApiNotFoundResponse({ description: 'Lesson or exercise is unavailable.' })
@ApiBadRequestResponse({
  description: 'Invalid scene slug or answer submission.',
})
@UseGuards(JwtAuthGuard)
@Controller('scenes/:slug/lesson')
export class LessonsController {
  constructor(
    @Inject(LessonsService) private readonly lessons: LessonsService,
    @Inject(AnswerEvaluationService)
    private readonly answers: AnswerEvaluationService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Load listening exercises for a published scene' })
  @ApiOkResponse({ type: LessonDto })
  getLesson(@Param() { slug }: SceneSlugParamDto): Promise<LessonDto> {
    return this.lessons.getLesson(slug);
  }

  @Post('answers/preview')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Check typed characters without recording an attempt',
  })
  @ApiOkResponse({ type: LessonCharacterFeedbackDto })
  @ApiConflictResponse({ description: 'The lesson changed. Fetch it again.' })
  preview(
    @Param() { slug }: SceneSlugParamDto,
    @Body() input: PreviewLessonAnswerDto,
  ): Promise<LessonCharacterFeedbackDto> {
    return this.answers.preview(slug, input);
  }

  @Post('answers')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Check a transcription against its published exercise',
  })
  @ApiOkResponse({ type: LessonAnswerResultDto })
  @ApiConflictResponse({
    description: 'The lesson changed. Fetch it again before submitting.',
  })
  evaluate(
    @Param() { slug }: SceneSlugParamDto,
    @Body() input: SubmitLessonAnswerDto,
    @CurrentUser() { userId }: AuthenticatedUser,
  ): Promise<LessonAnswerResultDto> {
    return this.answers.evaluate(slug, input, userId);
  }
}
