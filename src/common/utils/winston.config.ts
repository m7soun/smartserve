import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import { ConfigService } from '@nestjs/config';

export const createWinstonLogger = (configService: ConfigService) => {
  return WinstonModule.createLogger({
    level: configService.get('logging.level'),
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json(),
    ),
    transports: [
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.simple(),
        ),
      }),
      new winston.transports.File({
        filename: `${configService.get('logging.filePath')}/error.log`,
        level: 'error',
      }),
      new winston.transports.File({
        filename: `${configService.get('logging.filePath')}/combined.log`,
      }),
    ],
  });
};
