import 'reflect-metadata';
import {
  Controller, FileTypeValidator, MaxFileSizeValidator, Module, ParseFilePipe, Post, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FileInterceptor } from '@nestjs/platform-express';
import { CaptureLogger, header, section } from './util';

/** The fields of multer's file object this probe reads. */
type UploadedFileInfo = { originalname: string; mimetype: string; size: number; buffer: Buffer };

@Controller('upload')
class UploadController {
  @Post('raw') @UseInterceptors(FileInterceptor('file'))
  raw(@UploadedFile() file: UploadedFileInfo) {
    return file ? { originalname: file.originalname, mimetype: file.mimetype, size: file.size, inMemory: Buffer.isBuffer(file.buffer) } : { file: null };
  }
  @Post('checked') @UseInterceptors(FileInterceptor('file'))
  checked(@UploadedFile(new ParseFilePipe({ validators: [new MaxFileSizeValidator({ maxSize: 1000 }), new FileTypeValidator({ fileType: 'image/png' })] })) file: UploadedFileInfo) {
    return { accepted: file.originalname, size: file.size };
  }
  @Post('limited') @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2000 } }))
  limited(@UploadedFile() file: UploadedFileInfo) { return { accepted: file.originalname, size: file.size }; }
}
@Module({ controllers: [UploadController] }) class AppModule {}

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4830000000049454e44ae426082', 'hex');
async function upload(base: string, path: string, name: string, type: string, bytes: Buffer | null) {
  const form = new FormData();
  if (bytes) form.append('file', new Blob([new Uint8Array(bytes)], { type }), name);
  else form.append('note', 'no file');
  const res = await fetch(base + path, { method: 'POST', body: form });
  console.log(`POST ${path} file=${bytes ? `${name} (${type}, ${bytes.length} B)` : 'none'} -> ${res.status} ${await res.text()}`);
}

async function main() {
  header('upload', ['@nestjs/platform-express', 'multer']);
  const app = await NestFactory.create(AppModule, { logger: new CaptureLogger() });
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  section('FileInterceptor, no validation');
  await upload(base, '/upload/raw', 'pixel.png', 'image/png', PNG);
  await upload(base, '/upload/raw', '-', '-', null);
  section('ParseFilePipe: MaxFileSizeValidator(1000) + FileTypeValidator(image/png)');
  await upload(base, '/upload/checked', 'pixel.png', 'image/png', PNG);
  await upload(base, '/upload/checked', 'fake.png', 'image/png', Buffer.from('this is plain text, not a PNG'));
  await upload(base, '/upload/checked', 'big.png', 'image/png', Buffer.concat([PNG, Buffer.alloc(2000)]));
  await upload(base, '/upload/checked', '-', '-', null);
  section('multer limits.fileSize 2000');
  await upload(base, '/upload/limited', 'small.bin', 'application/octet-stream', Buffer.alloc(100));
  await upload(base, '/upload/limited', 'big.bin', 'application/octet-stream', Buffer.alloc(5000));
  await app.close();
}
main();
