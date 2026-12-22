-- Run once, after adding yourself under Authentication > Users.
update public.profiles set role = 'admin', active = true, full_name = 'Admin'
where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');
