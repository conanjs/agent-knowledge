import { type DynamicModule, Global, Module } from '@nestjs/common';
import type { Settings } from './section';

/** Makes the sections a program loaded injectable in every module of that program. */
@Global()
@Module({})
export class SettingsModule {
  static forRoot(settings: Settings): DynamicModule {
    const providers = settings.providers;
    return { module: SettingsModule, providers, exports: providers };
  }
}
