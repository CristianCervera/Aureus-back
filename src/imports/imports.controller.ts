import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { ClientIp, CurrentUser } from '../common/decorators/index.js';
import type { User } from '../database/entities/index.js';
import { ImportsService, type UploadedFileLike } from './imports.service.js';

@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get('onboarding')
  onboarding(@CurrentUser() user: User) {
    return this.imports.onboardingStatus(user);
  }

  @Get()
  list(@CurrentUser() user: User) {
    return this.imports.list(user);
  }

  /** Files are processed in memory and discarded: they never touch the disk. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 0, parts: 2 },
    }),
  )
  upload(@CurrentUser() user: User, @UploadedFile() file: UploadedFileLike, @ClientIp() ip: string) {
    return this.imports.import(user, file, ip);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    return this.imports.remove(user, id, ip);
  }
}
