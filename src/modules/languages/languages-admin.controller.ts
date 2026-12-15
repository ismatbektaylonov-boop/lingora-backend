import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { AdminContent } from '../../common/content/admin-content.decorator.js';
import {
  AdminPageQueryDto,
  ContentIdDto,
} from '../../common/content/content.dto.js';
import {
  CreateLanguageDto,
  LanguageDto,
  LanguagePageDto,
  UpdateLanguageDto,
} from './dto/language.dto.js';
import { LanguagesService } from './languages.service.js';

@AdminContent('Admin Languages')
@Controller('admin/languages')
export class LanguagesAdminController {
  constructor(
    @Inject(LanguagesService) private readonly languages: LanguagesService,
  ) {}

  @Get()
  @ApiOkResponse({ type: LanguagePageDto })
  list(@Query() query: AdminPageQueryDto): Promise<LanguagePageDto> {
    return this.languages.listAdmin(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: LanguageDto })
  detail(@Param() { id }: ContentIdDto): Promise<LanguageDto> {
    return this.languages.getAdmin(id);
  }

  @Post()
  @ApiCreatedResponse({ type: LanguageDto })
  create(@Body() input: CreateLanguageDto): Promise<LanguageDto> {
    return this.languages.create(input);
  }

  @Patch(':id')
  @ApiOkResponse({ type: LanguageDto })
  update(
    @Param() { id }: ContentIdDto,
    @Body() input: UpdateLanguageDto,
  ): Promise<LanguageDto> {
    return this.languages.update(id, input);
  }
}
