-- Fictional interview data for one signed-in test account. Safe to rerun.
-- Replace the placeholder with the UUID from Supabase Authentication > Users.
do $seed$
declare
  demo_owner text := 'REPLACE_WITH_YOUR_TEST_USER_ID';
begin
  if not exists (select 1 from supportiq.profiles where id=demo_owner) then
    raise exception 'Sign in to SupportIQ first and copy that test user ID';
  end if;

  -- Five product families, each with ten different models.
  insert into supportiq.products (id, name, price, kind)
  select 'demo-' || family || case when n = 1 then '' else '-' || n::text end,
         models[n] || ' ' || product, prices[n], kind
    from (values
      ('a','Wireless Headphones','audio',
        array['Studio','Echo','Nova','Arc','Tempo','Halo','Sonic','Drift','Focus','Aero'],
        array[4999,2799,3299,1899,2199,3999,5499,3499,6299,7999]),
      ('b','Smartwatch','watch',
        array['Orbit','Summit','Stride','Flow','Pace','Trail','Zenith','Motion','Core','Peak'],
        array[3299,4199,2499,1699,2199,5299,6999,3699,1599,5999]),
      ('c','Daypack','bag',
        array['Canvas','Urban','Transit','Trek','Alpine','Ridge','Harbour','Vista','Scout','Nomad'],
        array[1999,1599,2299,2699,3499,2899,1799,2399,1299,3199]),
      ('d','Bluetooth Speaker','audio',
        array['Pulse','Wave','Bass','Mini','Cove','Booth','Air','Soundbox','Boom','Signal'],
        array[2499,1799,3899,999,1999,4999,2799,3199,4299,2299]),
      ('e','Running Shoes','shoe',
        array['Metro','Sprint','Glide','Tempo','Cloud','Dash','Road','Swift','Coast','Fleet'],
        array[2799,3299,3699,2999,4499,2199,1899,3799,2899,4199])
    ) as catalog(family,product,kind,models,prices)
    cross join generate_series(1,10) as variant(n)
  on conflict (id) do nothing;

  insert into supportiq.orders (id,owner,product,status,ordered,eta,delivered)
  select order_id, demo_owner, sku, state, (current_date-age_days)::text,
         (current_date-age_days+4)::text,
         case when state='Delivered' then (current_date-age_days+4)::text end
    from (values
      ('ORD1024','demo-a',  'In transit', 2),
      ('ORD1025','demo-b',  'Delivered',  6),
      ('ORD1026','demo-c',  'Processing', 1),
      ('ORD1027','demo-d',  'Delivered', 19),
      ('ORD1028','demo-e',  'Delayed',    8),
      ('ORD1029','demo-a-2','Delivered', 13),
      ('ORD1030','demo-b-2','Cancelled', 26),
      ('ORD1031','demo-c-2','Delivered', 34),
      ('ORD1032','demo-d-2','Delivered', 48),
      ('ORD1033','demo-e-2','Delivered', 62)
    ) as scenarios(order_id,sku,state,age_days)
  on conflict (id) do nothing;

  -- Reject collisions rather than reassigning another customer's orders.
  if (select count(*) from supportiq.orders
      where owner=demo_owner and id in
        (select 'ORD' || n::text from generate_series(1024,1033) as ids(n))) <> 10 then
    raise exception 'Sample order IDs are already in use by a different account';
  end if;
end $seed$;
