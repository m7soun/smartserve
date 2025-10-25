import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';

@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(User)
    private readonly repository: Repository<User>,
  ) {}

  async create(data: Partial<User>): Promise<User> {
    const user = this.repository.create(data);
    return this.repository.save(user);
  }

  async findById(id: string): Promise<User | null> {
    return this.repository.findOne({ where: { id } });
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.repository.findOne({ where: { email } });
  }

  async updateRefreshToken(id: string, refreshToken: string | null): Promise<boolean> {
    const result = await this.repository.update(id, { refreshToken: refreshToken || undefined });
    return (result.affected || 0) > 0;
  }

  async updateLastLogin(id: string): Promise<boolean> {
    const result = await this.repository.update(id, { lastLogin: new Date() });
    return (result.affected || 0) > 0;
  }

  async validateUserCredentials(email: string, password: string): Promise<User | null> {
    const user = await this.findByEmail(email);
    if (!user) {
      return null;
    }
    const isValid = await user.validatePassword(password);
    return isValid ? user : null;
  }

  async findAll(): Promise<User[]> {
    return this.repository.find({
      select: ['id', 'email', 'role', 'createdAt'],
      order: { createdAt: 'DESC' },
    });
  }
}
