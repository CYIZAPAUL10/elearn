-- CreateTable
CREATE TABLE "user_at_profile" (
    "user_id" UUID NOT NULL,
    "self_report" TEXT NOT NULL,
    "consent_at" TIMESTAMP(3) NOT NULL,
    "consent_text_version" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_at_profile_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "user_at_profile" ADD CONSTRAINT "user_at_profile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
