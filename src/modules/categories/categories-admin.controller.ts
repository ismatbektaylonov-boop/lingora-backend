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
import { CategoriesService } from './categories.service.js';
import {
  CategoryDto,
  CategoryPageDto,
  CreateCategoryDto,
  UpdateCategoryDto,
} from './dto/category.dto.js';

@AdminContent('Admin Categories')
@Controller('admin/categories')
export class CategoriesAdminController {
  constructor(
    @Inject(CategoriesService) private readonly categories: CategoriesService,
  ) {}

  @Get()
  @ApiOkResponse({ type: CategoryPageDto })
  list(@Query() query: AdminPageQueryDto): Promise<CategoryPageDto> {
    return this.categories.listAdmin(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: CategoryDto })
  detail(@Param() { id }: ContentIdDto): Promise<CategoryDto> {
    return this.categories.getAdmin(id);
  }

  @Post()
  @ApiCreatedResponse({ type: CategoryDto })
  create(@Body() input: CreateCategoryDto): Promise<CategoryDto> {
    return this.categories.create(input);
  }

  @Patch(':id')
  @ApiOkResponse({ type: CategoryDto })
  update(
    @Param() { id }: ContentIdDto,
    @Body() input: UpdateCategoryDto,
  ): Promise<CategoryDto> {
    return this.categories.update(id, input);
  }
}
