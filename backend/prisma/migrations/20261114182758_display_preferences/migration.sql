-- CreateTable
CREATE TABLE "display_preference" (
    "user_id" UUID NOT NULL,
    "font_family" TEXT NOT NULL DEFAULT 'system',
    "text_scale" INTEGER NOT NULL DEFAULT 100,
    "line_spacing" TEXT NOT NULL DEFAULT 'normal',
    "letter_spacing" TEXT NOT NULL DEFAULT 'normal',
    "reading_width" TEXT NOT NULL DEFAULT 'medium',
    "theme" TEXT NOT NULL DEFAULT 'system',
    "reduce_motion" TEXT NOT NULL DEFAULT 'system',
    "underline_links" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "display_preference_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "display_preference" ADD CONSTRAINT "display_preference_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
