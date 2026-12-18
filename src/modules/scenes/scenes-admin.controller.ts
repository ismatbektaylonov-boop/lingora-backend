import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { AdminContent } from '../../common/content/admin-content.decorator.js';
import { ContentIdDto } from '../../common/content/content.dto.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/current-user.decorator.js';
import {
  AdminSceneDto,
  AdminScenePageDto,
  AdminSceneQueryDto,
  CreateSceneDto,
  UpdateSceneDto,
} from './dto/scene.dto.js';
import { ScenesService } from './scenes.service.js';
import {
  ImportSceneTranscriptDto,
  SceneTranscriptResultDto,
} from './dto/scene-transcript.dto.js';

@AdminContent('Admin Scenes')
@Controller('admin/scenes')
export class ScenesAdminController {
  constructor(@Inject(ScenesService) private readonly scenes: ScenesService) {}

  @Get()
  @ApiOkResponse({ type: AdminScenePageDto })
  list(@Query() query: AdminSceneQueryDto): Promise<AdminScenePageDto> {
    return this.scenes.listAdmin(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: AdminSceneDto })
  detail(@Param() { id }: ContentIdDto): Promise<AdminSceneDto> {
    return this.scenes.getAdmin(id);
  }

  @Post()
  @ApiCreatedResponse({
    type: AdminSceneDto,
    description: 'Draft created. Publish it explicitly after adding dialogues.',
  })
  create(
    @Body() input: CreateSceneDto,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<AdminSceneDto> {
    return this.scenes.create(input, admin.userId);
  }

  @Patch(':id')
  @ApiOkResponse({ type: AdminSceneDto })
  update(
    @Param() { id }: ContentIdDto,
    @Body() input: UpdateSceneDto,
  ): Promise<AdminSceneDto> {
    return this.scenes.update(id, input);
  }

  @Put(':id/transcript')
  @ApiOperation({
    summary: 'Extend a scene with an authorized timed transcript',
  })
  @ApiOkResponse({ type: SceneTranscriptResultDto })
  importTranscript(
    @Param() { id }: ContentIdDto,
    @Body() input: ImportSceneTranscriptDto,
  ): Promise<SceneTranscriptResultDto> {
    return this.scenes.importTranscript(id, input);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Publish a valid draft after rights confirmation' })
  @ApiOkResponse({ type: AdminSceneDto })
  publish(@Param() { id }: ContentIdDto): Promise<AdminSceneDto> {
    return this.scenes.publish(id);
  }

  @Post(':id/unpublish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Return a published scene to draft' })
  @ApiOkResponse({ type: AdminSceneDto })
  unpublish(@Param() { id }: ContentIdDto): Promise<AdminSceneDto> {
    return this.scenes.unpublish(id);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiOperation({ summary: 'Archive a draft or published scene' })
  @ApiOkResponse({ type: AdminSceneDto })
  archive(@Param() { id }: ContentIdDto): Promise<AdminSceneDto> {
    return this.scenes.archive(id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({ summary: 'Restore an archived scene to draft' })
  @ApiOkResponse({ type: AdminSceneDto })
  restore(@Param() { id }: ContentIdDto): Promise<AdminSceneDto> {
    return this.scenes.restore(id);
  }
}
