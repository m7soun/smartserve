import { Logger } from '@nestjs/common';
import { UsersRepository } from '../../modules/auth/repositories/users.repository';
import { UserRole } from '../../modules/auth/entities/user.entity';
import { faker } from '@faker-js/faker';
import * as bcrypt from 'bcrypt';

export class AgentsSeeder {
  private readonly logger = new Logger(AgentsSeeder.name);

  async seed(usersRepository: UsersRepository, count: number = 100) {
    this.logger.log(`Seeding ${count} agents...`);
    const agents = [];

    for (let i = 0; i < count; i++) {
      try {
        const agent = await usersRepository.create({
          email: faker.internet.email(),
          passwordHash: await bcrypt.hash('password123', 10),
          role: UserRole.AGENT,
        });
        agents.push(agent);

        if ((i + 1) % 20 === 0) {
          this.logger.log(`Created ${i + 1} agents...`);
        }
      } catch (error) {
      }
    }

    this.logger.log(`✓ Created ${agents.length} agents`);
    return agents;
  }
}
