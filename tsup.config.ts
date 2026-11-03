import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  target: 'node18',
  external: ['@nestjs/common', '@nestjs/core', '@zapiack/node', 'reflect-metadata', 'rxjs'],
});
