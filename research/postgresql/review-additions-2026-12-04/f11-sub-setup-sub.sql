-- F11 end to end, subscriber database "sub": same columns, no primary key, no index
\set VERBOSITY verbose
CREATE TABLE full_t (a int, b text);
CREATE TABLE pk_pub_only (id int, b text);
CREATE SUBSCRIPTION s_e2e CONNECTION 'dbname=pub user=postgres host=/var/run/postgresql'
  PUBLICATION p_e2e WITH (create_slot = false, slot_name = 's_e2e');
