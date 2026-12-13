-- Default five-star sample reviews so a fresh site shows real-looking neighbor feedback.
-- Sample users use reserved high ids and cannot sign in (password_hash = '!disabled').
INSERT OR IGNORE INTO users (id, email, name, password_hash, role) VALUES
 (9001, 'sample1@example.invalid', 'Maria G.', '!disabled', 'customer'),
 (9002, 'sample2@example.invalid', 'Daniel R.', '!disabled', 'customer'),
 (9003, 'sample3@example.invalid', 'Ana L.', '!disabled', 'customer'),
 (9004, 'sample4@example.invalid', 'Carlos M.', '!disabled', 'customer'),
 (9005, 'sample5@example.invalid', 'Sofia P.', '!disabled', 'customer');

INSERT OR IGNORE INTO reviews (user_id, rating, body) VALUES
 (9001, 5, 'The carnitas tasted exactly like my abuela''s. We ordered a charola for a birthday and nothing was left.'),
 (9002, 5, 'Catering for 25 people was effortless. Everything arrived warm and on time.'),
 (9003, 5, 'The birria and salsa macha were perfect. Ordering was easy and the kitchen followed up right away.'),
 (9004, 5, 'Camarones a la diabla with the right heat, and the aguas frescas were so refreshing. Five stars.'),
 (9005, 5, 'Homemade Mexican food with real care. We booked a conversation, planned the menu, and the day went smoothly.');
