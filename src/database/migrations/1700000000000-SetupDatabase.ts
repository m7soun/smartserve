import { MigrationInterface, QueryRunner } from 'typeorm';

export class SetupDatabase1700000000000 implements MigrationInterface {
  name = 'SetupDatabase1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    console.log('Starting database setup migration...');

    await queryRunner.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      CREATE EXTENSION IF NOT EXISTS "pg_trgm";
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."order_status" AS ENUM ('pending', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."user_role" AS ENUM ('admin', 'manager', 'agent', 'customer', 'user');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."transcript_frame_type" AS ENUM ('transcript', 'partial', 'end', 'system', 'error');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" character varying(255) NOT NULL,
        "password_hash" character varying(255) NOT NULL,
        "role" "public"."user_role" NOT NULL DEFAULT 'user',
        "first_name" character varying(100),
        "last_name" character varying(100),
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "PK_users_id" PRIMARY KEY ("id")
      );
    `);

    console.log('Setting up orders table...');

    await queryRunner.query(`
      ALTER TABLE IF EXISTS transcript_frames
      DROP CONSTRAINT IF EXISTS "FK_transcript_frames_order_id";
    `);

    await queryRunner.query(`DROP TABLE IF EXISTS orders CASCADE;`);

    await queryRunner.query(`
      CREATE TABLE "orders" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "order_number" character varying(50) NOT NULL,
        "session_id" character varying(255),
        "customer_id" uuid NOT NULL,
        "agent_id" uuid,
        "restaurant_id" uuid NOT NULL,
        "status" "public"."order_status" NOT NULL DEFAULT 'pending',
        "items" jsonb NOT NULL,
        "total_price" decimal(10,2) NOT NULL,
        "currency" character varying(3) NOT NULL DEFAULT 'USD',
        "metadata" jsonb,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_orders_id_created" PRIMARY KEY ("id", "created_at")
      ) PARTITION BY RANGE (created_at);
    `);

    await queryRunner.query(`
      CREATE TABLE "orders_2024_q4" PARTITION OF orders
        FOR VALUES FROM ('2024-10-01') TO ('2025-01-01');
    `);

    await queryRunner.query(`
      CREATE TABLE "orders_2025_q1" PARTITION OF orders
        FOR VALUES FROM ('2025-01-01') TO ('2025-04-01');
    `);

    await queryRunner.query(`
      CREATE TABLE "orders_2025_q2" PARTITION OF orders
        FOR VALUES FROM ('2025-04-01') TO ('2025-07-01');
    `);

    console.log('Setting up transcript_frames table...');

    await queryRunner.query(`DROP TABLE IF EXISTS transcript_frames CASCADE;`);

    await queryRunner.query(`
      CREATE TABLE "transcript_frames" (
        "id" BIGSERIAL NOT NULL,
        "order_id" uuid,
        "session_id" character varying(255) NOT NULL,
        "agent_id" uuid,
        "customer_id" uuid,
        "type" "public"."transcript_frame_type" NOT NULL DEFAULT 'transcript',
        "text" text NOT NULL,
        "timestamp" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_transcript_frames_id_timestamp" PRIMARY KEY ("id", "timestamp")
      ) PARTITION BY RANGE (timestamp);
    `);

    await queryRunner.query(`
      CREATE TABLE "transcript_frames_2024_q4" PARTITION OF transcript_frames
        FOR VALUES FROM ('2024-10-01') TO ('2025-01-01');
    `);

    await queryRunner.query(`
      CREATE TABLE "transcript_frames_2025_q1" PARTITION OF transcript_frames
        FOR VALUES FROM ('2025-01-01') TO ('2025-04-01');
    `);

    await queryRunner.query(`
      CREATE TABLE "transcript_frames_2025_q2" PARTITION OF transcript_frames
        FOR VALUES FROM ('2025-04-01') TO ('2025-07-01');
    `);

    console.log('Adding foreign key constraints...');

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "transcript_frames"
          ADD CONSTRAINT "FK_a2bf55550df47da2863e621f077"
          FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "transcript_frames"
          ADD CONSTRAINT "FK_8e4e3a0a1b5d4e3c8f5e6e1f088"
          FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
          ADD CONSTRAINT "FK_orders_customer_id"
          FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
          ADD CONSTRAINT "FK_orders_agent_id"
          FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    console.log('Creating indexes...');

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_users_email" ON "users" ("email")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_users_role" ON "users" ("role")`);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_orders_customer_id" ON "orders" ("customer_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_orders_agent_id" ON "orders" ("agent_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_orders_restaurant_id" ON "orders" ("restaurant_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_orders_status" ON "orders" ("status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_orders_created_at" ON "orders" ("created_at" DESC)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_orders_session_id" ON "orders" ("session_id")`);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_transcript_frames_order_id" ON "transcript_frames" ("order_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_transcript_frames_session_id" ON "transcript_frames" ("session_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_transcript_frames_timestamp" ON "transcript_frames" ("timestamp" DESC)`);

    console.log('Creating triggers...');

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = CURRENT_TIMESTAMP;
        RETURN NEW;
      END;
      $$ language 'plpgsql';
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON orders
          FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
          FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    console.log('Database setup complete!');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS update_users_updated_at ON users`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS update_orders_updated_at ON orders`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS update_updated_at_column()`);

    await queryRunner.query(`DROP TABLE IF EXISTS transcript_frames CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS orders CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS users CASCADE`);

    await queryRunner.query(`DROP TYPE IF EXISTS "public"."transcript_frame_type"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."user_role"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."order_status"`);
  }
}