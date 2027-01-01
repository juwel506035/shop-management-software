'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb, all, fd, tk, sum, today } from '@/lib/db';
import { Form, Table, Stats } from '@/lib/ui';

export default function Admin() {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    try {
      const { data: u } = await sb.auth.getUser();
      if (!u.user) { location.href = '/'; return; }
      const { data: admin, error } = await sb.from('platform_admins').select('user_id');
      if (error) throw error;
      if (!admin.length) { setMsg('এই পাতা শুধু সফটওয়্যার মালিকের।'); return; }
      const [shops, plans, renewals] = await Promise.all([all('shops'), all('plans'), all('renewals')]);
      setD({ shops, plans, renewals });
    } catch (e: any) { setMsg(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function run(p: PromiseLike<{ error: any }>) {
    const { error } = await p;
    setMsg(error ? error.message : 'সেভ হয়েছে');
    await load();
    return !error;
  }
  if (!d) return <main className="admin-gate"><div className="admin-gate-card"><img src="/profile.jpg" alt="" /><span className="admin-kicker">DOKAN KHATA · CONTROL CENTER</span><h1>{msg || 'লোড হচ্ছে'}</h1><p>Platform owner access is required to manage shops, plans, and payments.</p><a href="/app">দোকানের ড্যাশবোর্ডে ফিরুন</a></div></main>;
  const live = d.shops.filter((s: any) => s.active && s.expires_on >= today());
  const price = (n: string) => d.plans.find((p: any) => p.name === n)?.price;
  const pending = d.renewals.filter((r: any) => r.status === 'pending');
  const signOut = async () => { await sb.auth.signOut(); location.href = '/'; };
  return (
    <main className="admin-shell">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="#overview"><span className="admin-brand-icon">DK</span><span><strong>Dokan Khata</strong><small>Platform admin</small></span></a>
        <div className="admin-side-caption">CONTROL PANEL</div>
        <nav className="admin-nav"><a className="selected" href="#overview"><span>⌂</span>Overview</a><a href="#payments"><span>◷</span>Payments{pending.length > 0 && <b>{pending.length}</b>}</a><a href="#shops"><span>▦</span>Shops</a><a href="#plans"><span>◇</span>Plans</a></nav>
        <div className="admin-side-bottom"><div className="admin-profile"><img src="/profile.jpg" alt="Profile" /><span><strong>Platform owner</strong><small>Administrator</small></span></div><button className="admin-signout" onClick={signOut}>↪ <span>লগআউট</span></button></div>
      </aside>
      <section className="admin-workspace">
        <header className="admin-topbar"><div className="admin-breadcrumb">Control panel <span>/</span> <strong>Overview</strong></div><div className="admin-top-actions"><span className="admin-date">◷ &nbsp;{fd(today())}</span><button className="admin-refresh" onClick={load} title="Refresh" aria-label="Refresh">↻</button><button onClick={signOut}>লগআউট</button></div></header>
        <div className="admin-content" id="overview">
          <div className="admin-welcome"><div className="admin-welcome-copy"><span className="admin-kicker">PLATFORM OVERVIEW</span><h1>মেইন ড্যাশবোর্ড</h1><p>দোকান, সাবস্ক্রিপশন আর পেমেন্ট এক জায়গা থেকে পরিচালনা করুন।</p><div className="admin-hero-meta"><span><i /> সব সিস্টেম চালু</span><span>আজ · {fd(today())}</span></div></div><div className="admin-hero-visual"><div className="admin-hero-orbit" /><span>ACTIVE SHOPS</span><strong>{live.length}</strong><div className="admin-hero-track"><i style={{ width: `${d.shops.length ? Math.round(live.length / d.shops.length * 100) : 0}%` }} /></div><small>{live.length} / {d.shops.length} মোট দোকান</small></div></div>
          {msg && <div className="admin-alert" role="status">{msg}<button onClick={() => setMsg('')} aria-label="Dismiss">×</button></div>}
          <div className="admin-kpi-grid">
            <article className="admin-kpi-card"><div className="admin-kpi-top"><span>মোট দোকান</span><i>▦</i></div><strong>{d.shops.length}</strong><small>সব registered account</small></article>
            <article className="admin-kpi-card"><div className="admin-kpi-top"><span>সক্রিয় দোকান</span><i className="kpi-green">↗</i></div><strong>{live.length}</strong><small>বর্তমানে চালু আছে</small></article>
            <article className="admin-kpi-card"><div className="admin-kpi-top"><span>মাসিক আয়</span><i className="kpi-gold">৳</i></div><strong>{tk(sum(live, (s: any) => price(s.plan)))}</strong><small>চালু subscription থেকে</small></article>
            <article className="admin-kpi-card pending-kpi"><div className="admin-kpi-top"><span>অপেক্ষায় পেমেন্ট</span><i className="kpi-rose">◷</i></div><strong>{pending.length}</strong><small>{pending.length ? 'Review দরকার' : 'কোনো pending request নেই'}</small></article>
          </div>
          <section className="admin-section" id="payments"><div className="admin-section-heading"><div><span className="admin-kicker">REVIEW QUEUE</span><h2>পেমেন্ট অনুরোধ</h2><p>bKash-এ টাকা মিলিয়ে তারপর অনুমোদন দিন।</p></div><span className="admin-count">{pending.length} pending</span></div>
            <div className="admin-surface"><Table head={['তারিখ', 'দোকান', 'প্যাকেজ', 'মাস', 'টাকা', 'ট্রানজেকশন', 'অ্যাকশন']} rows={pending.map((r: any) => [
              fd(r.created_at), d.shops.find((s: any) => s.id === r.shop_id)?.name || '—', r.plan, r.months, tk(r.amount), <code>{r.trx}</code>,
              <span className="admin-row-actions"><button className="pri" onClick={() => run(sb.rpc('decide_renewal', { p_id: r.id, p_ok: true }))}>অনুমোদন</button><button onClick={() => run(sb.rpc('decide_renewal', { p_id: r.id, p_ok: false }))}>বাতিল</button></span>,
            ])} /></div>
          </section>
          <section className="admin-section" id="shops"><div className="admin-section-heading"><div><span className="admin-kicker">CUSTOMER ACCOUNTS</span><h2>দোকানসমূহ</h2><p>দোকানের অবস্থা দেখুন এবং মেয়াদ পরিচালনা করুন।</p></div><span className="admin-count">{d.shops.length} total</span></div>
            <div className="admin-surface">
              <Table
                head={['দোকান', 'ফোন', 'প্যাকেজ', 'শুরু', 'মেয়াদ শেষ', 'অবস্থা', 'অ্যাকশন']}
                rows={d.shops.map((s: any) => ([
                  <span className="admin-shop-name"><span>{s.name?.[0] || 'দ'}</span><strong>{s.name}</strong></span>,
                  s.phone || '—',
                  s.plan,
                  fd(s.created_at),
                  <span className={s.expires_on < today() ? 'bad' : ''}>{fd(s.expires_on)}</span>,
                  <span className={`admin-status ${s.active && s.expires_on >= today() ? 'status-active' : 'status-paused'}`}><i />{s.active && s.expires_on >= today() ? 'চালু' : 'বন্ধ'}</span>,
                  <span className="admin-row-actions"><button onClick={() => run(sb.rpc('admin_set_shop', { p_shop: s.id, p_active: !s.active }))}>{s.active ? 'বন্ধ করুন' : 'চালু করুন'}</button><button onClick={() => run(sb.rpc('admin_set_shop', { p_shop: s.id, p_active: true, p_add_days: 15 }))}>+১৫ দিন</button></span>,
                ]))}
              />
            </div>
          </section>
          <section className="admin-section" id="plans"><div className="admin-section-heading"><div><span className="admin-kicker">SUBSCRIPTION SETUP</span><h2>প্যাকেজ পরিচালনা</h2><p>দাম বা সীমা বদলাতে একই package name ব্যবহার করুন।</p></div></div>
            <Form button="প্যাকেজ সেভ করুন" fields={[{ n: 'name', l: 'প্যাকেজের নাম', required: true }, { n: 'price', l: 'মাসিক দাম', type: 'number', required: true }, { n: 'max_users', l: 'ইউজার সীমা', type: 'number', required: true }, { n: 'max_products', l: 'পণ্য সীমা', type: 'number', required: true }]}
              onSubmit={v => run(sb.from('plans').upsert({ name: v.name, price: +v.price, max_users: +v.max_users, max_products: +v.max_products }))} />
            <div className="admin-plan-grid">{d.plans.map((p: any) => <article className="admin-plan-card" key={p.name}><span className="admin-plan-mark">◇</span><strong>{p.name}</strong><b>{tk(p.price)}<small>/মাস</small></b><span>{p.max_users} জন · {Number(p.max_products).toLocaleString('en-IN')} পণ্য</span></article>)}</div>
          </section>
        </div>
      </section>
    </main>
  );
}
