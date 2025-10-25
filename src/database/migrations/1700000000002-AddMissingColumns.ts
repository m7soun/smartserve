import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMissingColumns1700000000002 implements MigrationInterface {
  name = 'AddMissingColumns1700000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE transcript_frames
        ADD COLUMN IF NOT EXISTS language varchar(10),
        ADD COLUMN IF NOT EXISTS sequence_number integer,
        ADD COLUMN IF NOT EXISTS duration integer,
        ADD COLUMN IF NOT EXISTS is_final boolean DEFAULT false;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE transcript_frames
        DROP COLUMN IF EXISTS language,
        DROP COLUMN IF EXISTS sequence_number,
        DROP COLUMN IF EXISTS duration,
        DROP COLUMN IF EXISTS is_final;
    `);
  }
}