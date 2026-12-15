import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CategoriesService } from './categories.service.js';
import { CategoryDto, CategorySlugParamDto } from './dto/category.dto.js';

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(
    @Inject(CategoriesService) private readonly categories: CategoriesService,
  ) {}

  @Get()
  @ApiOkResponse({ type: [CategoryDto] })
  list(): Promise<CategoryDto[]> {
    return this.categories.listPublic();
  }

  @Get(':slug')
  @ApiOkResponse({ type: CategoryDto })
  @ApiNotFoundResponse()
  detail(@Param() { slug }: CategorySlugParamDto): Promise<CategoryDto> {
    return this.categories.getPublic(slug);
  }
}
