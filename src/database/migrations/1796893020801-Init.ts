import { MigrationInterface, QueryRunner } from "typeorm";

export class Init1796893020801 implements MigrationInterface {
    name = 'Init1796893020801'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid, "actor_id" uuid, "action" character varying(48) NOT NULL, "ip_hash" character varying(64), "meta" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_bd2726fd31b35443f2245b93ba" ON "audit_logs"  ("user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_cee5459245f652b75eb2759b4c" ON "audit_logs"  ("action") `);
        await queryRunner.query(`CREATE INDEX "IDX_2cd10fda8276bb995288acfbfb" ON "audit_logs"  ("created_at") `);
        await queryRunner.query(`CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "key" character varying(48) NOT NULL, "name_es" character varying(60) NOT NULL, "name_en" character varying(60) NOT NULL, "icon" character varying(32) NOT NULL DEFAULT 'tag', "color" character varying(7) NOT NULL DEFAULT '#8b9cff', "type" character varying(8) NOT NULL, "user_id" uuid, "is_fallback" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2296b7fe012d95646fa41921c8" ON "categories"  ("user_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_5bb43d24e2cf05c836b9fd848e" ON "categories"  ("user_id", "key") `);
        await queryRunner.query(`CREATE TABLE "category_rules" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "category_id" uuid NOT NULL, "pattern" text NOT NULL, "priority" integer NOT NULL DEFAULT '100', "user_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3001e05a8ef4840599a676769a5" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a0e8e884cd7eafdda1aa8ac1b4" ON "category_rules"  ("user_id") `);
        await queryRunner.query(`CREATE TABLE "import_batches" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "file_name_enc" text NOT NULL, "file_type" character varying(8) NOT NULL, "file_hash" character varying(64) NOT NULL, "rows_total" integer NOT NULL DEFAULT '0', "rows_imported" integer NOT NULL DEFAULT '0', "rows_duplicated" integer NOT NULL DEFAULT '0', "period_start" date, "period_end" date, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6162597a2576c03e04bb2c1a2dd" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b75a8496dcd95067be919bba66" ON "import_batches"  ("user_id") `);
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email_hash" character varying(64) NOT NULL, "email_enc" text NOT NULL, "name_enc" text NOT NULL, "password_hash" text NOT NULL, "role" character varying(16) NOT NULL DEFAULT 'user', "status" character varying(16) NOT NULL DEFAULT 'active', "language" character varying(2) NOT NULL DEFAULT 'es', "dek_wrapped" text NOT NULL, "totp_secret_enc" text, "totp_enabled" boolean NOT NULL DEFAULT false, "totp_last_step" bigint, "failed_logins" integer NOT NULL DEFAULT '0', "locked_until" TIMESTAMP WITH TIME ZONE, "token_version" integer NOT NULL DEFAULT '0', "onboarding_completed" boolean NOT NULL DEFAULT false, "last_login_at" TIMESTAMP WITH TIME ZONE, "password_changed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_73c6d38fdf47c60c087e985769" ON "users"  ("email_hash") `);
        await queryRunner.query(`CREATE TABLE "refresh_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "token_hash" character varying(64) NOT NULL, "family_id" uuid NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "revoked_at" TIMESTAMP WITH TIME ZONE, "rotated_at" TIMESTAMP WITH TIME ZONE, "user_agent" character varying(200), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9190032f6967b7971dca07d69f3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a7ab4fd82c654c85b9de53d971" ON "refresh_sessions"  ("user_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d76f5941d821678137ef15d965" ON "refresh_sessions"  ("token_hash") `);
        await queryRunner.query(`CREATE INDEX "IDX_f22ad614014a610b9851827b84" ON "refresh_sessions"  ("family_id") `);
        await queryRunner.query(`CREATE TABLE "transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "import_id" uuid, "date" date NOT NULL, "amount_enc" text NOT NULL, "description_enc" text NOT NULL, "category_id" uuid, "manual_category" boolean NOT NULL DEFAULT false, "dedup_hash" character varying(64) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a219afd8dd77ed80f5a862f1db9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_d70b5c1cf157c6e2c47d20c095" ON "transactions"  ("import_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_fe815e76e6d1e733cebfd0f903" ON "transactions"  ("user_id", "date") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_38fb9e5441028d769617619ab5" ON "transactions"  ("user_id", "dedup_hash") `);
        await queryRunner.query(`ALTER TABLE "category_rules" ADD CONSTRAINT "FK_edd050f44b3f46d0e0768973dae" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "refresh_sessions" ADD CONSTRAINT "FK_a7ab4fd82c654c85b9de53d971a" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "refresh_sessions" DROP CONSTRAINT "FK_a7ab4fd82c654c85b9de53d971a"`);
        await queryRunner.query(`ALTER TABLE "category_rules" DROP CONSTRAINT "FK_edd050f44b3f46d0e0768973dae"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_38fb9e5441028d769617619ab5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fe815e76e6d1e733cebfd0f903"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d70b5c1cf157c6e2c47d20c095"`);
        await queryRunner.query(`DROP TABLE "transactions"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f22ad614014a610b9851827b84"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d76f5941d821678137ef15d965"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a7ab4fd82c654c85b9de53d971"`);
        await queryRunner.query(`DROP TABLE "refresh_sessions"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_73c6d38fdf47c60c087e985769"`);
        await queryRunner.query(`DROP TABLE "users"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b75a8496dcd95067be919bba66"`);
        await queryRunner.query(`DROP TABLE "import_batches"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a0e8e884cd7eafdda1aa8ac1b4"`);
        await queryRunner.query(`DROP TABLE "category_rules"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_5bb43d24e2cf05c836b9fd848e"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2296b7fe012d95646fa41921c8"`);
        await queryRunner.query(`DROP TABLE "categories"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2cd10fda8276bb995288acfbfb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_cee5459245f652b75eb2759b4c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bd2726fd31b35443f2245b93ba"`);
        await queryRunner.query(`DROP TABLE "audit_logs"`);
    }

}
