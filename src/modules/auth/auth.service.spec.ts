import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { UsersRepository } from './repositories/users.repository';
import { UserRole } from './entities/user.entity';

describe('AuthService', () => {
  let service: AuthService;
  let usersRepository: jest.Mocked<UsersRepository>;
  let jwtService: jest.Mocked<JwtService>;
  let configService: jest.Mocked<ConfigService>;

  const mockUser = {
    id: 'user-id-123',
    email: 'test@example.com',
    role: UserRole.CUSTOMER,
    passwordHash: 'hashed-password',
    refreshToken: null,
    lastLogin: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockUsersRepository = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      validateUserCredentials: jest.fn(),
      findAll: jest.fn(),
    };

    const mockJwtService = {
      sign: jest.fn(),
      verify: jest.fn(),
    };

    const mockConfigService = {
      get: jest.fn((key: string) => {
        const config = {
          'jwt.secret': 'test-secret',
          'jwt.accessTokenExpiration': '15m',
          'jwt.refreshTokenExpiration': '7d',
        };
        return config[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersRepository,
          useValue: mockUsersRepository,
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersRepository = module.get(UsersRepository);
    jwtService = module.get(JwtService);
    configService = module.get(ConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    const registerDto = {
      email: 'newuser@example.com',
      password: 'Password123!',
      role: UserRole.CUSTOMER,
    };

    it('should successfully register a new user', async () => {
      usersRepository.findByEmail.mockResolvedValue(null);
      usersRepository.create.mockResolvedValue(mockUser);
      jwtService.sign.mockReturnValueOnce('access-token').mockReturnValueOnce('refresh-token');

      const result = await service.register(registerDto);

      expect(usersRepository.findByEmail).toHaveBeenCalledWith(registerDto.email);
      expect(usersRepository.create).toHaveBeenCalledWith({
        email: registerDto.email,
        passwordHash: registerDto.password,
        role: registerDto.role,
      });
      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        user: {
          id: mockUser.id,
          email: mockUser.email,
          role: mockUser.role,
        },
      });
    });

    it('should throw ConflictException if user already exists', async () => {
      usersRepository.findByEmail.mockResolvedValue(mockUser);

      await expect(service.register(registerDto)).rejects.toThrow(ConflictException);
      expect(usersRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    const loginDto = {
      email: 'test@example.com',
      password: 'Password123!',
    };

    it('should successfully login with valid credentials', async () => {
      usersRepository.validateUserCredentials.mockResolvedValue(mockUser);
      jwtService.sign.mockReturnValueOnce('access-token').mockReturnValueOnce('refresh-token');

      const result = await service.login(loginDto);

      expect(usersRepository.validateUserCredentials).toHaveBeenCalledWith(
        loginDto.email,
        loginDto.password,
      );
      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        user: {
          id: mockUser.id,
          email: mockUser.email,
          role: mockUser.role,
        },
      });
    });

    it('should throw UnauthorizedException with invalid credentials', async () => {
      usersRepository.validateUserCredentials.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
      expect(jwtService.sign).not.toHaveBeenCalled();
    });
  });

  describe('refreshToken', () => {
    it('should successfully refresh token with valid refresh token', async () => {
      const refreshToken = 'valid-refresh-token';
      const payload = { sub: mockUser.id, email: mockUser.email, role: mockUser.role };

      jwtService.verify.mockReturnValue(payload);
      usersRepository.findById.mockResolvedValue(mockUser);
      jwtService.sign.mockReturnValueOnce('new-access-token').mockReturnValueOnce('new-refresh-token');

      const result = await service.refreshToken(refreshToken);

      expect(jwtService.verify).toHaveBeenCalledWith(refreshToken, { secret: 'test-secret' });
      expect(usersRepository.findById).toHaveBeenCalledWith(mockUser.id);
      expect(result).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        user: {
          id: mockUser.id,
          email: mockUser.email,
          role: mockUser.role,
        },
      });
    });

    it('should throw UnauthorizedException with invalid refresh token', async () => {
      const refreshToken = 'invalid-refresh-token';
      jwtService.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await expect(service.refreshToken(refreshToken)).rejects.toThrow(UnauthorizedException);
      expect(usersRepository.findById).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException if user not found', async () => {
      const refreshToken = 'valid-refresh-token';
      const payload = { sub: 'non-existent-user', email: 'test@example.com', role: UserRole.CUSTOMER };

      jwtService.verify.mockReturnValue(payload);
      usersRepository.findById.mockResolvedValue(null);

      await expect(service.refreshToken(refreshToken)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('validateUser', () => {
    it('should return user when credentials are valid', async () => {
      const email = 'test@example.com';
      const password = 'Password123!';
      usersRepository.validateUserCredentials.mockResolvedValue(mockUser);

      const result = await service.validateUser(email, password);

      expect(result).toEqual(mockUser);
      expect(usersRepository.validateUserCredentials).toHaveBeenCalledWith(email, password);
    });

    it('should return null when credentials are invalid', async () => {
      const email = 'test@example.com';
      const password = 'WrongPassword';
      usersRepository.validateUserCredentials.mockResolvedValue(null);

      const result = await service.validateUser(email, password);

      expect(result).toBeNull();
    });
  });

  describe('getUserFromToken', () => {
    it('should return user when token is valid', async () => {
      const token = 'valid-token';
      const payload = { sub: mockUser.id };

      jwtService.verify.mockReturnValue(payload);
      usersRepository.findById.mockResolvedValue(mockUser);

      const result = await service.getUserFromToken(token);

      expect(result).toEqual(mockUser);
      expect(jwtService.verify).toHaveBeenCalledWith(token);
      expect(usersRepository.findById).toHaveBeenCalledWith(mockUser.id);
    });

    it('should return null when token is invalid', async () => {
      const token = 'invalid-token';
      jwtService.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      const result = await service.getUserFromToken(token);

      expect(result).toBeNull();
      expect(usersRepository.findById).not.toHaveBeenCalled();
    });
  });

  describe('getAllUsers', () => {
    it('should return all users without passwords', async () => {
      const users = [
        mockUser,
        { ...mockUser, id: 'user-id-456', email: 'another@example.com', role: UserRole.AGENT },
      ];

      usersRepository.findAll.mockResolvedValue(users);

      const result = await service.getAllUsers();

      expect(result).toEqual([
        { id: mockUser.id, email: mockUser.email, role: mockUser.role },
        { id: 'user-id-456', email: 'another@example.com', role: UserRole.AGENT },
      ]);
      expect(usersRepository.findAll).toHaveBeenCalled();
    });

    it('should return empty array when no users exist', async () => {
      usersRepository.findAll.mockResolvedValue([]);

      const result = await service.getAllUsers();

      expect(result).toEqual([]);
    });
  });
});
