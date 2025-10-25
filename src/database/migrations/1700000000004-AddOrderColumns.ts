import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderColumns1700000000004 implements MigrationInterface {
  name = 'AddOrderColumns1700000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    console.log('Adding missing columns to orders table...');

    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "customer_phone" character varying(255),
        ADD COLUMN IF NOT EXISTS "delivery_address" text,
        ADD COLUMN IF NOT EXISTS "notes" text,
        ADD COLUMN IF NOT EXISTS "confirmed_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "preparing_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "ready_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "delivered_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "estimated_minutes" integer;
    `);

    console.log('Order columns added successfully!');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "customer_phone",
        DROP COLUMN IF EXISTS "delivery_address",
        DROP COLUMN IF EXISTS "notes",
        DROP COLUMN IF EXISTS "confirmed_at",
        DROP COLUMN IF EXISTS "preparing_at",
        DROP COLUMN IF EXISTS "ready_at",
        DROP COLUMN IF EXISTS "delivered_at",
        DROP COLUMN IF EXISTS "cancelled_at",
        DROP COLUMN IF EXISTS "estimated_minutes";
    `);
  }
}
