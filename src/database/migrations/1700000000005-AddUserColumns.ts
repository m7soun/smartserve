import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserColumns1700000000005 implements MigrationInterface {
  name = 'AddUserColumns1700000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    console.log('Adding missing columns to users table...');

    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "refreshToken" character varying,
        ADD COLUMN IF NOT EXISTS "last_login" TIMESTAMP WITH TIME ZONE;
    `);

    console.log('User columns added successfully!');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN IF EXISTS "refreshToken",
        DROP COLUMN IF EXISTS "last_login";
    `);
  }
}
