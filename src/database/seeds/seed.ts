import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from '../../app.module';
import { UsersRepository } from '../../modules/auth/repositories/users.repository';
import { OrdersRepository } from '../../modules/orders/repositories/orders.repository';
import { CustomersSeeder } from './customers.seeder';
import { AgentsSeeder } from './agents.seeder';
import { OrdersSeeder } from './orders.seeder';

async function seed() {
  const logger = new Logger('DatabaseSeeder');
  const startTime = Date.now();

  logger.log('🌱 Starting database seed...');

  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const usersRepository = app.get(UsersRepository);
    const ordersRepository = app.get(OrdersRepository);

    const customersSeeder = new CustomersSeeder();
    const agentsSeeder = new AgentsSeeder();
    const ordersSeeder = new OrdersSeeder();

    const customers = await customersSeeder.seed(usersRepository, 1000);

    const agents = await agentsSeeder.seed(usersRepository, 100);

    const ordersCount = await ordersSeeder.seed(ordersRepository, customers, agents, 100000);

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    logger.log('');
    logger.log('🎉 Seed completed successfully!');
    logger.log('═'.repeat(50));
    logger.log(`Summary:`);
    logger.log(`  • Customers: ${customers.length.toLocaleString()}`);
    logger.log(`  • Agents: ${agents.length.toLocaleString()}`);
    logger.log(`  • Orders: ${ordersCount.toLocaleString()}`);
    logger.log(`  • Duration: ${duration}s`);
    logger.log('═'.repeat(50));
    logger.log('');
    logger.log('Default password for all users: password123');

  } catch (error) {
    logger.error('Seed failed:', error.message);
    logger.error(error.stack);
    process.exit(1);
  } finally {
    await app.close();
  }
}

seed();
