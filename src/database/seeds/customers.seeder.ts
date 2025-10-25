import { Logger } from '@nestjs/common';
import { UsersRepository } from '../../modules/auth/repositories/users.repository';
import { UserRole } from '../../modules/auth/entities/user.entity';
import { faker } from '@faker-js/faker';
import * as bcrypt from 'bcrypt';

export class CustomersSeeder {
  private readonly logger = new Logger(CustomersSeeder.name);

  async seed(usersRepository: UsersRepository, count: number = 1000) {
    this.logger.log(`Seeding ${count} customers...`);
    const customers = [];

    for (let i = 0; i < count; i++) {
      try {
        const customer = await usersRepository.create({
          email: faker.internet.email(),
          passwordHash: await bcrypt.hash('password123', 10),
          role: UserRole.CUSTOMER,
        });
        customers.push(customer);

        if ((i + 1) % 100 === 0) {
          this.logger.log(`Created ${i + 1} customers...`);
        }
      } catch (error) {
      }
    }

    this.logger.log(`✓ Created ${customers.length} customers`);
    return customers;
  }
}
