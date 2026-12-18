\set ON_ERROR_STOP 0
insert into auth.users values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'), ('33333333-3333-4333-8333-333333333333');
insert into factory_members values ('00000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'manager');
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select count(*) as ops_before_join from operations;
select join_factory('demo01') is not null as joined;
select count(*) as ops_after_join from v_line_operations;
insert into scan_events (id, factory_id, line_id, operator_id, operation_id, style_code, bundle_key, coupon_key, qty, scanned_at, source)
 values (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000307', '00000000-0000-4000-8000-000000000205', 'PL-100', 'PL-100:C12-001', 'PL-100:C12-001:P05', 10, now(), 'scan');
-- same coupon from another tablet: ignored
insert into scan_events (id, factory_id, line_id, operator_id, operation_id, style_code, bundle_key, coupon_key, qty, scanned_at, source)
 values (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000307', '00000000-0000-4000-8000-000000000205', 'PL-100', 'PL-100:C12-001', 'PL-100:C12-001:P05', 10, now(), 'scan')
 on conflict (factory_id, coupon_key) do nothing;
select count(*) as scans from scan_events;
update operators set operation_id = '00000000-0000-4000-8000-000000000205', updated_at = now() where station = 1;
select station, operation_id from operators where station = 1;
\echo expect permission denied (supervisor renaming):
update operators set name = 'X' where station = 1;
\echo expect no rows deleted (scans are append-only):
delete from scan_events;
select count(*) as scans_still from scan_events;
select * from v_operator_hour;
select * from v_line_day;
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select count(*) as outsider_sees_scans from scan_events;
\echo expect RLS violation (outsider insert):
insert into scan_events (id, factory_id, line_id, operator_id, operation_id, style_code, coupon_key, qty, scanned_at, source)
 values (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000307', '00000000-0000-4000-8000-000000000205', 'PL-100', 'x', 10, now(), 'scan');
set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
\echo manager can rename? (column grant blocks; managers edit from the dashboard with service role)
update operators set name = 'Mercy W.' where station = 1;
