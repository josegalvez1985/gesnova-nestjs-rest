import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../common/decorators';
import { DatabaseService } from './database.service';

@Controller('db')
export class DatabaseController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Public()
  @Get('health')
  async checkDatabase() {
    try {
      const database = await this.databaseService.checkConnection();
      return {
        status: 'connected',
        database,
      };
    } catch {
      throw new ServiceUnavailableException({
        status: 'disconnected',
        message: 'No se pudo conectar con PostgreSQL',
      });
    }
  }
}
