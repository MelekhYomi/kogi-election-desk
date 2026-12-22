-- Run once, after running every migration and adding yourself under Authentication > Users.
-- Put in your email, first name, surname and phone number.
update public.profiles set role = 'admin', active = true,
  first_name = 'FIRST_NAME', surname = 'SURNAME', full_name = 'FIRST_NAME SURNAME', phone = 'PHONE'
where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');
