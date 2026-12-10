import { UploadModeEnum } from '@app/config/enums/config.enum';
import { FileUploadType } from '@app/config/types/config.type';
import { IUploadService } from '@app/storage/types/upload.type';
import { AliyunOssService } from '@app/storage/upload/oss/aliyun.oss';
import { LocalOssService } from '@app/storage/upload/oss/local.oss';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UploadCommonService {
  private mode: UploadModeEnum;
  private readonly fileUploadConfig: FileUploadType;
  constructor(private readonly configSerive: ConfigService) {
    const fileUploadConfig = this.configSerive.get<FileUploadType>('upload')!;
    this.mode = fileUploadConfig?.mode || UploadModeEnum.LOCAL;
    this.fileUploadConfig = fileUploadConfig;
  }

  createStorage(): IUploadService {
    switch (this.mode) {
      case UploadModeEnum.LOCAL:
        return new LocalOssService(this.fileUploadConfig[UploadModeEnum.LOCAL]);
      case UploadModeEnum.ALIYUN:
        return new AliyunOssService(
          this.fileUploadConfig[UploadModeEnum.ALIYUN],
        );
    }
  }
}
