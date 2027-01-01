-- দোকান খাতা: Supabase SQL Editor এ পুরো ফাইল একবার চালান
create table plans(name text primary key, price numeric(12,2) not null check(price>=0), max_users int not null check(max_users>0), max_products int not null check(max_products>0));
insert into plans values('Basic',300,1,200),('Standard',600,3,2000),('Premium',1200,15,100000);
create table shops(id uuid primary key default gen_random_uuid(), name text not null check(name<>''), phone text default '', address text default '',
  vat_percent numeric(5,2) not null default 0 check(vat_percent between 0 and 100), plan text not null default 'Standard' references plans,
  expires_on date not null default ((now() at time zone 'Asia/Dhaka')::date+15), active boolean not null default true, bill_seq bigint not null default 0, created_at timestamptz default now());
create table platform_admins(user_id uuid primary key references auth.users on delete cascade);
create table members(shop_id uuid references shops on delete cascade, user_id uuid references auth.users on delete cascade,
  email text not null, role text not null check(role in('owner','manager','seller')), created_at timestamptz default now(),
  primary key(shop_id,user_id), unique(user_id));
create table products(id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops on delete cascade,
  name text not null check(name<>''), category text default '', unit text not null default 'পিস', barcode text default '',
  pack_name text default '', pack_size numeric(12,3) not null default 1 check(pack_size>0),
  cost numeric(14,4) not null default 0 check(cost>=0), price numeric(14,2) not null default 0 check(price>=0),
  wholesale_price numeric(14,2) not null default 0 check(wholesale_price>=0),
  stock numeric(16,5) not null default 0 check(stock>=0), low_stock numeric(14,3) not null default 5, expiry date,
  archived boolean not null default false, created_at timestamptz default now(), unique(shop_id,id));
create unique index on products(shop_id,lower(name)) where not archived;
create table parties(id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops on delete cascade,
  type text not null check(type in('customer','supplier')), name text not null check(name<>''), phone text default '',
  opening numeric(14,2) not null default 0 check(opening>=0), created_at timestamptz default now(), unique(shop_id,id));
create unique index on parties(shop_id,type,lower(name));
create table bills(id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops on delete cascade, no bigint,
  kind text not null check(kind in('sale','purchase','sale_return','purchase_return')), date date not null, party_id uuid,
  ref_id uuid references bills, discount numeric(14,2) not null default 0, vat numeric(14,2) not null default 0,
  total numeric(14,2) not null, paid numeric(14,2) not null, method text not null default 'নগদ', created_by uuid default auth.uid(), created_at timestamptz default now(),
  foreign key(shop_id,party_id) references parties(shop_id,id));
create table bill_items(id uuid primary key default gen_random_uuid(), bill_id uuid not null references bills on delete cascade,
  shop_id uuid not null references shops on delete cascade, product_id uuid references products, ref_item uuid references bill_items,
  name text not null, unit text not null, qty numeric(16,5) not null check(qty>0), price numeric(14,4) not null check(price>=0), cost numeric(14,4) not null default 0);
create table payments(id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops on delete cascade,
  party_id uuid not null, date date not null default (now() at time zone 'Asia/Dhaka')::date, amount numeric(14,2) not null check(amount>0), method text not null default 'নগদ',
  foreign key(shop_id,party_id) references parties(shop_id,id));
create table expenses(id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops on delete cascade,
  date date not null, category text not null default 'অন্যান্য', title text not null, amount numeric(14,2) not null check(amount>0));
create table adjustments(id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops on delete cascade,
  product_id uuid not null references products, name text not null, date date not null default (now() at time zone 'Asia/Dhaka')::date,
  qty numeric(16,5) not null check(qty>0), cost numeric(14,4) not null, reason text not null);
create table cash_moves(id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops on delete cascade,
  date date not null, amount numeric(14,2) not null, note text default '');
create table cash_days(shop_id uuid references shops on delete cascade, date date, opening numeric(14,2) not null default 0, counted numeric(14,2), primary key(shop_id,date));
create table renewals(id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops on delete cascade,
  plan text not null references plans, months int not null check(months between 1 and 12), amount numeric(12,2) not null,
  trx text not null unique, status text not null default 'pending' check(status in('pending','approved','rejected')), created_at timestamptz default now());

-- অনুমতি যাচাই
create function is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from platform_admins where user_id=auth.uid()) $$;
create function my_role(s uuid) returns text language sql stable security definer set search_path=public as
$$ select role from members where shop_id=s and user_id=auth.uid() $$;
create function can_write(s uuid, roles text[]) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from members m join shops h on h.id=m.shop_id where m.shop_id=s and m.user_id=auth.uid() and m.role=any(roles)
   and h.active and h.expires_on>=(now() at time zone 'Asia/Dhaka')::date) $$;

create view party_balances with (security_invoker=true) as
 select p.*, p.opening
  + coalesce((select sum(case when b.kind in('sale','purchase') then b.total-b.paid else -(b.total-b.paid) end) from bills b where b.party_id=p.id),0)
  - coalesce((select sum(amount) from payments y where y.party_id=p.id),0) as balance from parties p;

create function create_shop(p_name text) returns uuid language plpgsql security definer set search_path=public as $$
declare s uuid; begin
 if auth.uid() is null then raise exception 'লগইন করুন'; end if;
 if exists(select 1 from members where user_id=auth.uid()) then raise exception 'আপনার দোকান আগেই আছে'; end if;
 insert into shops(name) values(trim(p_name)) returning id into s;
 insert into members values(s,auth.uid(),(select email from auth.users where id=auth.uid()),'owner');
 return s; end $$;

create function add_member(p_shop uuid, p_email text, p_role text) returns void language plpgsql security definer set search_path=public as $$
declare u uuid; begin
 if not can_write(p_shop,array['owner']) then raise exception 'অনুমতি নেই'; end if;
 if p_role not in('manager','seller') then raise exception 'দায়িত্ব ঠিক নয়'; end if;
 perform 1 from shops where id=p_shop for update;
 if (select count(*) from members where shop_id=p_shop) >= (select max_users from plans join shops on shops.plan=plans.name where shops.id=p_shop)
   then raise exception 'প্যাকেজের ইউজার সীমা শেষ'; end if;
 select id into u from auth.users where lower(email)=lower(trim(p_email));
 if u is null then raise exception 'আগে ওই ইমেইলে সাইন আপ করতে হবে'; end if;
 if exists(select 1 from members where user_id=u) then raise exception 'এই ইমেইল আগেই কোনো দোকানে আছে'; end if;
 insert into members values(p_shop,u,lower(trim(p_email)),p_role); end $$;

create function product_limit() returns trigger language plpgsql security definer set search_path=public as $$
begin
 perform 1 from shops where id=new.shop_id for update;
 if (select count(*) from products where shop_id=new.shop_id and not archived) >= (select max_products from plans join shops on shops.plan=plans.name where shops.id=new.shop_id)
   then raise exception 'প্যাকেজের পণ্য সীমা শেষ'; end if;
 return new; end $$;
create trigger product_limit before insert on products for each row execute function product_limit();

-- প্রতি দোকানের নিজস্ব বিল নম্বর
create function bill_number() returns trigger language plpgsql security definer set search_path=public as $$
begin update shops set bill_seq=bill_seq+1 where id=new.shop_id returning bill_seq into new.no; return new; end $$;
create trigger bill_number before insert on bills for each row execute function bill_number();

-- বিক্রি ও কেনা: সব হিসাব এক ট্রানজেকশনে
-- p_items: [{"product_id":uuid|null,"name":text,"qty":number,"price":number}]
create function create_bill(p_shop uuid, p_kind text, p_date date, p_party text, p_items jsonb, p_discount numeric default 0, p_paid numeric default null, p_method text default 'নগদ')
returns uuid language plpgsql security definer set search_path=public as $$
declare i jsonb; p products; b uuid; party uuid; q numeric; pr numeric; sub numeric:=0; v numeric:=0; tot numeric; pd numeric; old numeric;
begin
 if p_kind='sale' then if not can_write(p_shop,array['owner','manager','seller']) then raise exception 'অনুমতি নেই বা প্যাকেজের মেয়াদ শেষ'; end if;
 elsif p_kind='purchase' then if not can_write(p_shop,array['owner','manager']) then raise exception 'অনুমতি নেই বা প্যাকেজের মেয়াদ শেষ'; end if;
 else raise exception 'ভুল ধরন'; end if;
 if coalesce(jsonb_array_length(p_items),0)=0 then raise exception 'অন্তত একটা পণ্য দিন'; end if;
 if trim(coalesce(p_party,''))<>'' then
   insert into parties(shop_id,type,name) values(p_shop,case p_kind when 'sale' then 'customer' else 'supplier' end,trim(p_party))
   on conflict(shop_id,type,lower(name)) do update set name=parties.name returning id into party;
 end if;
 insert into bills(shop_id,kind,date,party_id,total,paid,method) values(p_shop,p_kind,p_date,party,0,0,p_method) returning id into b;
 for i in select * from jsonb_array_elements(p_items) order by value->>'product_id' loop
   q:=(i->>'qty')::numeric; pr:=(i->>'price')::numeric;
   if q is null or q<=0 or pr is null or pr<0 then raise exception 'পরিমাণ বা দাম ঠিক নয়'; end if;
   if i->>'product_id' is null then
     if p_kind<>'sale' then raise exception 'কেনার জন্য তালিকার পণ্য দিন'; end if;
     insert into bill_items(bill_id,shop_id,name,unit,qty,price,cost) values(b,p_shop,i->>'name','টি',q,pr,pr);
   else
     select * into p from products where id=(i->>'product_id')::uuid and shop_id=p_shop for update;
     if p.id is null then raise exception 'পণ্য পাওয়া যায়নি'; end if;
     if p_kind='sale' then
       if p.stock<q then raise exception '%: স্টকে আছে মাত্র %',p.name,trim_scale(p.stock); end if;
       update products set stock=stock-q where id=p.id;
     else
       old:=p.stock; update products set stock=stock+q, cost=round((old*cost+q*pr)/(old+q),4) where id=p.id;
     end if;
     insert into bill_items(bill_id,shop_id,product_id,name,unit,qty,price,cost) values(b,p_shop,p.id,p.name,p.unit,q,pr,case p_kind when 'sale' then p.cost else pr end);
   end if;
   sub:=sub+round(q*pr,2);
 end loop;
 if coalesce(p_discount,0)<0 or coalesce(p_discount,0)>sub then raise exception 'ছাড় ঠিক নয়'; end if;
 if p_kind='sale' then v:=round((sub-coalesce(p_discount,0))*(select vat_percent from shops where id=p_shop)/100,2); end if;
 tot:=sub-coalesce(p_discount,0)+v; pd:=least(coalesce(p_paid,tot),tot);
 if pd<0 then raise exception 'জমা ঠিক নয়'; end if;
 if pd<tot and party is null then raise exception 'বাকি রাখলে নাম দিন'; end if;
 update bills set discount=coalesce(p_discount,0),vat=v,total=tot,paid=pd where id=b;
 return b; end $$;

-- মাল ফেরত (ক্রেতার কাছ থেকে বা সরবরাহকারীকে)। ফেরত দেয় হাতে কত টাকা লেনদেন হবে
create function return_item(p_item uuid, p_qty numeric) returns numeric language plpgsql security definer set search_path=public as $$
declare it bill_items; s bills; b uuid; done numeric; amt numeric; due numeric:=0; cash numeric; k text; sub numeric;
begin
 select * into it from bill_items where id=p_item;
 select * into s from bills where id=it.bill_id for update;
 if s.id is null or s.kind not in('sale','purchase') then raise exception 'বিল পাওয়া যায়নি'; end if;
 if not can_write(s.shop_id,array['owner','manager']) then raise exception 'অনুমতি নেই'; end if;
 select coalesce(sum(qty),0) into done from bill_items where ref_item=p_item;
 if p_qty is null or p_qty<=0 or p_qty>it.qty-done then raise exception 'ফেরতের পরিমাণ ঠিক নয়'; end if;
 select sum(round(qty*price,2)) into sub from bill_items where bill_id=s.id;
 amt:=case when sub=0 then 0 else round(p_qty*it.price*s.total/sub,2) end;
 if s.party_id is not null then
   perform 1 from parties where id=s.party_id for update;
   select balance into due from party_balances where id=s.party_id; end if;
 cash:=amt-greatest(0,least(amt,due));
 if it.product_id is not null then
   if s.kind='sale' then
     update products set stock=stock+p_qty, cost=case when stock+p_qty>0 then round((stock*cost+p_qty*it.cost)/(stock+p_qty),4) else cost end where id=it.product_id;
   else
     update products set stock=stock-p_qty where id=it.product_id and stock>=p_qty;
     if not found then raise exception 'স্টকে এত মাল নেই'; end if;
   end if;
 end if;
 k:=s.kind||'_return';
 insert into bills(shop_id,kind,date,party_id,ref_id,total,paid,method) values(s.shop_id,k,(now() at time zone 'Asia/Dhaka')::date,s.party_id,s.id,amt,cash,s.method) returning id into b;
 insert into bill_items(bill_id,shop_id,product_id,ref_item,name,unit,qty,price,cost) values(b,s.shop_id,it.product_id,it.id,it.name,it.unit,p_qty,it.price,it.cost);
 return cash; end $$;

create function receive_payment(p_party uuid, p_amount numeric, p_method text default 'নগদ') returns void language plpgsql security definer set search_path=public as $$
declare x parties; due numeric; begin
 select * into x from parties where id=p_party for update;
 if x.id is null or not can_write(x.shop_id,case x.type when 'customer' then array['owner','manager','seller'] else array['owner','manager'] end) then raise exception 'অনুমতি নেই'; end if;
 select balance into due from party_balances where id=p_party;
 if p_amount is null or p_amount<=0 or p_amount>due then raise exception 'টাকার অঙ্ক বাকির মধ্যে দিন'; end if;
 insert into payments(shop_id,party_id,amount,method) values(x.shop_id,x.id,p_amount,p_method); end $$;

create function adjust_stock(p_product uuid, p_qty numeric, p_reason text) returns void language plpgsql security definer set search_path=public as $$
declare p products; begin
 select * into p from products where id=p_product for update;
 if p.id is null or not can_write(p.shop_id,array['owner','manager']) then raise exception 'অনুমতি নেই'; end if;
 if p_qty is null or p_qty<=0 or p_qty>p.stock then raise exception 'পরিমাণ ঠিক নয়'; end if;
 update products set stock=stock-p_qty where id=p.id;
 insert into adjustments(shop_id,product_id,name,qty,cost,reason) values(p.shop_id,p.id,p.name,p_qty,p.cost,p_reason); end $$;

create function request_renewal(p_shop uuid, p_plan text, p_months int, p_trx text) returns void language plpgsql security definer set search_path=public as $$
begin
 if my_role(p_shop) is distinct from 'owner' then raise exception 'অনুমতি নেই'; end if;
 insert into renewals(shop_id,plan,months,amount,trx) select p_shop,name,p_months,price*p_months,trim(p_trx) from plans where name=p_plan; end $$;

create function decide_renewal(p_id uuid, p_ok boolean) returns void language plpgsql security definer set search_path=public as $$
declare r renewals; begin
 if not is_admin() then raise exception 'অনুমতি নেই'; end if;
 update renewals set status=case when p_ok then 'approved' else 'rejected' end where id=p_id and status='pending' returning * into r;
 if r.id is null then raise exception 'অনুরোধটি আর বাকি নেই'; end if;
 if p_ok then update shops set plan=r.plan, active=true,
   expires_on=(greatest(expires_on,(now() at time zone 'Asia/Dhaka')::date)+make_interval(months=>r.months))::date where id=r.shop_id; end if; end $$;

-- Row Level Security: এক দোকান আরেক দোকানের তথ্য দেখতে পারে না
do $$ declare t text; begin
 foreach t in array array['plans','shops','platform_admins','members','products','parties','bills','bill_items','payments','expenses','adjustments','cash_moves','cash_days','renewals'] loop
   execute format('alter table %I enable row level security',t);
   execute format('revoke all on %I from anon, authenticated',t);
   execute format('grant select on %I to authenticated',t);
 end loop;
 foreach t in array array['products','parties','bills','bill_items','payments','expenses','adjustments','cash_moves','cash_days'] loop
   execute format('create policy read on %I for select to authenticated using (my_role(shop_id) is not null)',t);
 end loop; end $$;
revoke all on party_balances from anon, authenticated;
grant select on party_balances to authenticated;
create policy read on plans for select to authenticated using(true);
create policy admin on plans for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update on plans to authenticated;
create policy read on shops for select to authenticated using(my_role(id) is not null or is_admin());
create policy edit on shops for update to authenticated using(can_write(id,array['owner']) or is_admin());
grant update(name,phone,address,vat_percent) on shops to authenticated;
create policy read on platform_admins for select to authenticated using(user_id=auth.uid());
create policy read on members for select to authenticated using(my_role(shop_id) is not null);
create policy remove on members for delete to authenticated using(can_write(shop_id,array['owner']) and role<>'owner');
grant delete on members to authenticated;
create policy read on renewals for select to authenticated using(my_role(shop_id)='owner' or is_admin());

create policy add on products for insert to authenticated with check(can_write(shop_id,array['owner','manager']));
create policy edit on products for update to authenticated using(can_write(shop_id,array['owner','manager'])) with check(can_write(shop_id,array['owner','manager']));
grant insert on products to authenticated;
grant update(name,category,unit,barcode,pack_name,pack_size,cost,price,wholesale_price,low_stock,expiry,archived) on products to authenticated;
create policy add on parties for insert to authenticated with check(can_write(shop_id,array['owner','manager','seller']));
grant insert on parties to authenticated;
create policy add on expenses for insert to authenticated with check(can_write(shop_id,array['owner','manager']));
create policy del on expenses for delete to authenticated using(can_write(shop_id,array['owner','manager']));
grant insert,delete on expenses to authenticated;
create policy add on cash_moves for insert to authenticated with check(can_write(shop_id,array['owner']));
grant insert on cash_moves to authenticated;
create policy add on cash_days for insert to authenticated with check(can_write(shop_id,array['owner','manager']));
create policy edit on cash_days for update to authenticated using(can_write(shop_id,array['owner','manager']));
grant insert,update on cash_days to authenticated;

-- অ্যাডমিন দোকানের মেয়াদ/অবস্থা বদলান
create function admin_set_shop(p_shop uuid, p_active boolean, p_add_days int default 0) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'অনুমতি নেই'; end if;
 update shops set active=p_active, expires_on=case when p_add_days>0 then greatest(expires_on,(now() at time zone 'Asia/Dhaka')::date)+p_add_days else expires_on end where id=p_shop; end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
