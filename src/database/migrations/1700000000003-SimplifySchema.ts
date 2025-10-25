import { MigrationInterface, QueryRunner } from 'typeorm';

export class SimplifySchema1700000000003 implements MigrationInterface {
  name = 'SimplifySchema1700000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    console.log('Simplifying database schema to non-partitioned tables...');

    await queryRunner.query(`DROP TABLE IF EXISTS transcript_frames CASCADE;`);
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
        CONSTRAINT "UQ_orders_order_number" UNIQUE ("order_number"),
        CONSTRAINT "PK_orders_id" PRIMARY KEY ("id")
      );
    `);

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
        "metadata" jsonb,
        "confidence" float,
        "language" varchar(10),
        "sequence_number" integer,
        "duration" integer,
        "is_final" boolean DEFAULT false,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_transcript_frames_id" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD CONSTRAINT "FK_orders_customer_id"
        FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
    `);

    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD CONSTRAINT "FK_orders_agent_id"
        FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
    `);

    await queryRunner.query(`
      ALTER TABLE "transcript_frames"
        ADD CONSTRAINT "FK_transcript_frames_order_id"
        FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
    `);

    await queryRunner.query(`
      ALTER TABLE "transcript_frames"
        ADD CONSTRAINT "FK_transcript_frames_agent_id"
        FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
    `);

    await queryRunner.query(`
      ALTER TABLE "transcript_frames"
        ADD CONSTRAINT "FK_transcript_frames_customer_id"
        FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
    `);

    await queryRunner.query(`CREATE INDEX "IDX_orders_customer_id" ON "orders" ("customer_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_orders_status" ON "orders" ("status")`);
    await queryRunner.query(`CREATE INDEX "IDX_orders_created_at" ON "orders" ("created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_orders_session_id" ON "orders" ("session_id")`);

    await queryRunner.query(`CREATE INDEX "IDX_transcript_frames_order_id" ON "transcript_frames" ("order_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_transcript_frames_session_id" ON "transcript_frames" ("session_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_transcript_frames_timestamp" ON "transcript_frames" ("timestamp")`);

    console.log('Schema simplified successfully!');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS transcript_frames CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS orders CASCADE`);
  }
}