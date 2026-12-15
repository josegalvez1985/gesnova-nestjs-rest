import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHealth() {
    return {
      status: 'ok',
      application: 'Gesnova API',
      technology: 'NestJS + Node.js + REST',
      timestamp: new Date().toISOString(),
    };
  }
}
