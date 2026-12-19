-- E05 · Solo referencia. El servidor aplica la migración por sede.
CREATE TABLE profiles5(person TEXT PRIMARY KEY REFERENCES pac(id),kind TEXT NOT NULL,channel TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1))) STRICT;
CREATE TABLE links5(id INTEGER PRIMARY KEY,patient TEXT NOT NULL REFERENCES pac(id),contact TEXT NOT NULL REFERENCES pac(id),relation TEXT NOT NULL,payer INTEGER NOT NULL CHECK(payer IN(0,1)),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,actor TEXT NOT NULL,CHECK(patient<>contact)) STRICT;
CREATE UNIQUE INDEX pair5 ON links5(patient,contact) WHERE active=1;
CREATE UNIQUE INDEX payer5 ON links5(patient) WHERE active=1 AND payer=1;
