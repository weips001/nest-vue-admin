import type { CurrentWxUserType } from '@app/member';
import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WxUser } from '../../common/decorators/wx-user.decorator';
import { FilesService } from './files.service';

@ApiTags('小程序文件')
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}
  @Post('avatar')
  @ApiOperation({ summary: '上传本人头像' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  avatar(
    @WxUser() current: CurrentWxUserType,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.files.avatar(current, file);
  }
}
