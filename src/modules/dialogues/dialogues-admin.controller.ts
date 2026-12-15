import {
  Body,
  Controller,
  Delete,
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
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { AdminContent } from '../../common/content/admin-content.decorator.js';
import {
  AdminPageQueryDto,
  ContentIdDto,
} from '../../common/content/content.dto.js';
import { DialoguesService } from './dialogues.service.js';
import {
  CreateDialogueDto,
  DialogueDto,
  DialoguePageDto,
  ReorderDialoguesDto,
  SceneIdParamDto,
  UpdateDialogueDto,
} from './dto/dialogue.dto.js';

@AdminContent('Admin Dialogues')
@Controller('admin')
export class DialoguesAdminController {
  constructor(
    @Inject(DialoguesService) private readonly dialogues: DialoguesService,
  ) {}

  @Get('scenes/:sceneId/dialogues')
  @ApiOkResponse({ type: DialoguePageDto })
  list(
    @Param() { sceneId }: SceneIdParamDto,
    @Query() query: AdminPageQueryDto,
  ): Promise<DialoguePageDto> {
    return this.dialogues.list(sceneId, query);
  }

  @Post('scenes/:sceneId/dialogues')
  @ApiCreatedResponse({ type: DialogueDto })
  create(
    @Param() { sceneId }: SceneIdParamDto,
    @Body() input: CreateDialogueDto,
  ): Promise<DialogueDto> {
    return this.dialogues.create(sceneId, input);
  }

  @Put('scenes/:sceneId/dialogues/order')
  @ApiOperation({
    summary: 'Atomically renumber the complete set of draft dialogues',
  })
  @ApiOkResponse({ type: [DialogueDto] })
  reorder(
    @Param() { sceneId }: SceneIdParamDto,
    @Body() input: ReorderDialoguesDto,
  ): Promise<DialogueDto[]> {
    return this.dialogues.reorder(sceneId, input.dialogueIds);
  }

  @Get('dialogues/:id')
  @ApiOkResponse({ type: DialogueDto })
  detail(@Param() { id }: ContentIdDto): Promise<DialogueDto> {
    return this.dialogues.get(id);
  }

  @Patch('dialogues/:id')
  @ApiOkResponse({ type: DialogueDto })
  update(
    @Param() { id }: ContentIdDto,
    @Body() input: UpdateDialogueDto,
  ): Promise<DialogueDto> {
    return this.dialogues.update(id, input);
  }

  @Delete('dialogues/:id')
  @HttpCode(204)
  @ApiNoContentResponse()
  delete(@Param() { id }: ContentIdDto): Promise<void> {
    return this.dialogues.delete(id);
  }
}
