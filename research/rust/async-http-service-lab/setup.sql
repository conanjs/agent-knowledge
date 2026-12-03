-- Schema the query! macros are checked against (run once per database).
DROP TABLE IF EXISTS users;
CREATE TABLE users (
    id    int  GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name  text NOT NULL,
    email text            -- nullable on purpose: query! maps it to Option<String>
);
INSERT INTO users (name, email) VALUES ('user-one', 'one@example.com'), ('user-two', NULL);
