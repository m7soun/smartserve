import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMetadataColumn1700000000001 implements MigrationInterface {
  name = 'AddMetadataColumn1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE transcript_frames ADD COLUMN IF NOT EXISTS metadata jsonb;
    `);

    await queryRunner.query(`
      ALTER TABLE transcript_frames ADD COLUMN IF NOT EXISTS confidence float;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE transcript_frames DROP COLUMN IF EXISTS metadata;
    `);

    await queryRunner.query(`
      ALTER TABLE transcript_frames DROP COLUMN IF EXISTS confidence;
    `);
  }
}