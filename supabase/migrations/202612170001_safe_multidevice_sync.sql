-- Brothers Cold Traders POS: safe multi-device save function
-- Run this once in Supabase SQL Editor before using the updated app.
create or replace function public.save_pos_data(
  p_data jsonb,
  p_expected_updated_at timestamptz
)
returns table(updated_at timestamptz)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_updated_at timestamptz := clock_timestamp();
begin
  insert into public.pos_data (user_id, data, updated_at)
  values (auth.uid(), p_data, v_updated_at)
  on conflict (user_id) do update
    set data = excluded.data,
        updated_at = excluded.updated_at
    where public.pos_data.updated_at = p_expected_updated_at
  returning public.pos_data.updated_at into v_updated_at;

  if not found then
    raise exception 'POS_DATA_CONFLICT';
  end if;

  return query select v_updated_at;
end;
$$;

revoke all on function public.save_pos_data(jsonb, timestamptz) from public;
grant execute on function public.save_pos_data(jsonb, timestamptz) to authenticated;
