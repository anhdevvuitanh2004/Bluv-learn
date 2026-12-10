CREATE TABLE "book_translations" (
	"book_id" text NOT NULL,
	"locale" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"roadmap" text NOT NULL,
	"is_fallback" boolean DEFAULT false NOT NULL,
	CONSTRAINT "book_translations_book_id_locale_pk" PRIMARY KEY("book_id","locale"),
	CONSTRAINT "book_translations_locale_check" CHECK ("book_translations"."locale" in ('en', 'vi'))
);
--> statement-breakpoint
CREATE TABLE "books" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"sort_order" integer NOT NULL,
	"level" text NOT NULL,
	"status" text NOT NULL,
	"prerequisites" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "books_slug_unique" UNIQUE("slug"),
	CONSTRAINT "books_order_positive" CHECK ("books"."sort_order" > 0),
	CONSTRAINT "books_level_check" CHECK ("books"."level" in ('beginner', 'intermediate', 'advanced')),
	CONSTRAINT "books_status_check" CHECK ("books"."status" in ('draft', 'published'))
);
--> statement-breakpoint
ALTER TABLE "book_translations" ADD CONSTRAINT "book_translations_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;