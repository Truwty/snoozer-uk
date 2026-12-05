begin;

-- Published page lookups expose only the active immutable public snapshot.
-- Never grant anonymous access to Studio draft/page-id lookup functions.
revoke all on function public.get_published_profile_page(text,text),
  public.list_published_profile_pages(text)
  from public, anon, authenticated, service_role;

grant execute on function public.get_published_profile_page(text,text),
  public.list_published_profile_pages(text)
  to anon, authenticated;

notify pgrst, 'reload schema';
commit;
