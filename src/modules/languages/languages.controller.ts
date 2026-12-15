import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { LanguageCodeParamDto, LanguageDto } from './dto/language.dto.js';
import { LanguagesService } from './languages.service.js';

@ApiTags('Languages')
@Controller('languages')
export class LanguagesController {
  constructor(
    @Inject(LanguagesService) private readonly languages: LanguagesService,
  ) {}

  @Get()
  @ApiOkResponse({ type: [LanguageDto] })
  list(): Promise<LanguageDto[]> {
    return this.languages.listPublic();
  }

  @Get(':code')
  @ApiOkResponse({ type: LanguageDto })
  @ApiNotFoundResponse()
  detail(@Param() { code }: LanguageCodeParamDto): Promise<LanguageDto> {
    return this.languages.getPublic(code);
  }
}
