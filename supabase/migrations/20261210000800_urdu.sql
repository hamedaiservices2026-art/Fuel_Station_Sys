-- Urdu joins Arabic and English as a language of the app (Hamed, 10 Dec 2026).
alter table public.profiles drop constraint if exists profiles_language_check;
alter table public.profiles add constraint profiles_language_check check (language in ('ar', 'en', 'ur'));
