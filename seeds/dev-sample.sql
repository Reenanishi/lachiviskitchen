-- DEV ONLY: sample reviews to preview the layout. Do NOT run against production.
INSERT OR IGNORE INTO users (id, email, name, password_hash, role) VALUES
 (9001, 'sample1@example.invalid', 'Maria G.', '!disabled', 'customer'),
 (9002, 'sample2@example.invalid', 'Daniel R.', '!disabled', 'customer'),
 (9003, 'sample3@example.invalid', 'Priya S.', '!disabled', 'customer');
INSERT OR IGNORE INTO reviews (user_id, rating, body) VALUES
 (9001, 5, 'The empanadas tasted exactly like my grandmother''s. We ordered for a birthday and nothing was left.'),
 (9002, 5, 'Catering for 25 people was effortless. Everything arrived warm and on time.'),
 (9003, 4, 'Lentil soup is cozy perfection. Wish the portions came in bigger jars!');
