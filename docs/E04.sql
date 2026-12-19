-- Esquema de referencia E04. La aplicación instala las tablas y migra cada sede.
CREATE TABLE rates4(id INTEGER PRIMARY KEY,day TEXT NOT NULL,rate INTEGER NOT NULL CHECK(rate BETWEEN 10000 AND 999999),source TEXT NOT NULL,actor TEXT NOT NULL, UNIQUE(day,rate,source)) STRICT;
CREATE TABLE rules4(id INTEGER PRIMARY KEY,rule TEXT NOT NULL,code TEXT NOT NULL REFERENCES chart("Código"),actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;
CREATE TABLE books4(id TEXT PRIMARY KEY,source TEXT NOT NULL,kind TEXT NOT NULL,actor TEXT NOT NULL,rate INTEGER REFERENCES rates4(id),original INTEGER,reverse_of TEXT UNIQUE REFERENCES books4(id)) STRICT;
CREATE TABLE parts4(jid TEXT PRIMARY KEY REFERENCES journal(id),book TEXT NOT NULL REFERENCES books4(id),foreign_amount INTEGER) STRICT;
CREATE TABLE foreign4(operation TEXT PRIMARY KEY REFERENCES operaciones(id),rate INTEGER NOT NULL REFERENCES rates4(id),amount INTEGER NOT NULL CHECK(amount>0),pending INTEGER NOT NULL CHECK(pending BETWEEN 0 AND amount)) STRICT;
CREATE TABLE settlements4(payment TEXT PRIMARY KEY REFERENCES pay(id),rate INTEGER NOT NULL REFERENCES rates4(id),amount INTEGER NOT NULL CHECK(amount>0),book_value INTEGER NOT NULL CHECK(book_value>0),gain INTEGER NOT NULL) STRICT;
CREATE INDEX parts_by_book ON parts4(book);
CREATE INDEX book_source ON books4(source);
CREATE INDEX rate_day ON rates4(day);
