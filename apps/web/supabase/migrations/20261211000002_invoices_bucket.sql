-- Invoices are part of the public record: anyone can read them by URL. Only the server (service role) uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invoices', 'invoices', true, 5242880, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;
