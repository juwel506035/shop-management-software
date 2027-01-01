'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb, all, today, fd } from '@/lib/db';
import { Form } from '@/lib/ui';
import { Home, Trade, Products, Stock, Parties, Expenses, Cash, Reports, Settings } from './views';

const TABS: [string, string, string[]][] = [
  ['home', 'হোম', ['owner', 'manager']], ['sale', 'বিক্রি', ['owner', 'manager', 'seller']], ['buy', 'কেনা', ['owner', 'manager']],
  ['products', 'পণ্য', ['owner', 'manager']], ['stock', 'স্টক হিসাব', ['owner', 'manager']], ['parties', 'বাকি খাতা', ['owner', 'manager', 'seller']],
  ['expenses', 'খরচ', ['owner', 'manager']], ['cash', 'ক্যাশ', ['owner', 'manager']], ['reports', 'রিপোর্ট', ['owner', 'manager']],
  ['settings', 'সেটিংস', ['owner']],
];

export default function ShopApp() {
  const [d, setD] = useState<any>(null);
  const [state, setState] = useState<'loading' | 'new' | 'ok' | 'error'>('loading');
  const [tab, setTab] = useState('home');
  const [msg, setMsg] = useState('');
  const [loadError, setLoadError] = useState('');

  const say = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg(''), 4000); }, []);
  const load = useCallback(async () => {
    setState('loading');
    setLoadError('');
    try {
      const { data: s } = await sb.auth.getSession();
      if (!s.session) { location.href = '/'; return; }
      const uid = s.session.user.id;
      const { data: me, error } = await sb.from('members').select('*').eq('user_id', uid).maybeSingle();
      if (error) throw error;
      if (!me) { setState('new'); return; }
      const mine = (q: any) => q.eq('shop_id', me.shop_id);
      const [shops, plans, products, parties, bills, items, payments, expenses, adjustments, moves, days, members, renewals] = await Promise.all([
        all('shops', q => q.eq('id', me.shop_id)), all('plans'), all('products', mine), all('party_balances', mine), all('bills', mine), all('bill_items', mine),
        all('payments', mine), all('expenses', mine), all('adjustments', mine), all('cash_moves', mine), all('cash_days', mine), all('members', mine), all('renewals', mine),
      ]);
      const byBill: Record<string, any[]> = {};
      items.forEach(i => (byBill[i.bill_id] ||= []).push(i));
      bills.forEach(b => (b.items = byBill[b.id] || []));
      bills.sort((a, b) => b.date.localeCompare(a.date) || b.no - a.no);
      setD({ me, shop: shops[0], plans, products, parties, bills, items, payments, expenses, adjustments, moves, days, members, renewals });
      setState('ok');
    } catch (e: any) {
      setLoadError(e?.message || 'Unknown error');
      setState('error');
    }
  }, [say]);
  useEffect(() => { load(); }, [load]);

  // সব সেভ এখান দিয়ে যায়: ভুল হলে জানায়, ঠিক হলে নতুন তথ্য আনে
  const run = useCallback(async (p: PromiseLike<{ data?: any; error: any }>, ok = 'সেভ হয়েছে') => {
    const { data, error } = await p;
    if (error) { say(error.message); return null; }
    say(ok); await load(); return data ?? true;
  }, [load, say]);

  const logout = async () => { await sb.auth.signOut(); location.href = '/'; };
  const toast = msg && <div className="toast" role="status">{msg}</div>;

  if (state === 'loading') return <main className="app-loading"><span className="loading-spinner" /><strong>আপনার দোকানের হিসাব প্রস্তুত হচ্ছে</strong><small>তথ্য নিরাপদে লোড করা হচ্ছে</small>{toast}</main>;
  if (state === 'error') return <main className="login"><h2>Could not load shop data</h2><p className="bad">{loadError}</p><button onClick={load}>Retry</button><button onClick={logout}>Log out</button></main>;
  if (state === 'new') return (
    <main className="login onboarding-card">
      <div className="onboarding-brand"><span>খ</span><strong>দোকান খাতা</strong></div>
      <span className="onboarding-kicker">শুরু করুন</span>
      <h2>আপনার দোকান খুলুন</h2>
      <p className="mut">১৫ দিন ফ্রি। কর্মচারী হলে মালিককে আপনার ইমেইল যোগ করতে বলুন।</p>
      <Form button="দোকান খুলুন" fields={[{ n: 'name', l: 'দোকানের নাম', required: true }]} onSubmit={async v => { await run(sb.rpc('create_shop', { p_name: v.name })); }} />
      <button onClick={logout}>লগআউট</button>{toast}
    </main>
  );

  const role = d.me.role;
  const allowedTabs = TABS.filter(t => t[2].includes(role));
  const active = allowedTabs.some(t => t[0] === tab) ? tab : allowedTabs[0][0];
  const tabs = TABS;
  const expired = !d.shop.active || d.shop.expires_on < today();
  const props = { d, run, say, reload: load };
  const views: Record<string, any> = { home: Home, products: Products, stock: Stock, parties: Parties, expenses: Expenses, cash: Cash, reports: Reports, settings: Settings };
  const View = views[active];
  const activeTitle = tabs.find(t => t[0] === active)?.[1] || '';
  return (
    <main className="dashboard-shell">
      <aside className="sidebar noprint">
        <div className="brand"><span className="brand-mark">খ</span><span><strong>দোকান খাতা</strong><small>ব্যবসার হিসাব</small></span></div>
        <div className="shop-switch"><img className="shop-avatar" src="/profile.jpg" alt="দোকানের প্রোফাইল ছবি" /><span className="shop-meta"><small>আপনার দোকান</small><strong>{d.shop.name}</strong></span><span className="shop-chevron">⌄</span></div>
        <p className="nav-label">ওয়ার্কস্পেস</p>
        <nav className="side-nav">{tabs.map(t => { const canOpen = t[2].includes(role); return <button key={t[0]} disabled={!canOpen} title={canOpen ? t[1] : 'এই পাতায় আপনার অনুমতি নেই'} aria-current={t[0] === active ? 'page' : undefined} className={`${t[0] === active ? 'active' : ''}${canOpen ? '' : ' locked'}`} onClick={() => canOpen && setTab(t[0])}><span className="nav-icon">{{ home: '⌂', sale: '↗', buy: '↙', products: '▦', stock: '◫', parties: '◎', expenses: '−', cash: '৳', reports: '▤', settings: '⚙' }[t[0]]}</span><span>{t[1]}</span>{!canOpen && <span className="nav-lock">⌑</span>}{t[0] === active && <span className="nav-current" />}</button>; })}</nav>
        <div className="sidebar-bottom"><div className="profile-chip"><img className="profile-avatar" src="/profile.jpg" alt="প্রোফাইল ছবি" /><span className="profile-info"><strong>{d.me.email}</strong><small>{d.me.role}</small></span></div><button className="logout-button" onClick={logout}>↪ <span>লগআউট</span></button></div>
      </aside>
      <section className="workspace">
        <header className="workspace-header noprint"><div className="crumb"><span>ড্যাশবোর্ড</span><span className="crumb-sep">/</span><strong>{activeTitle}</strong></div><div className="header-tools"><span className="today-chip">◷ &nbsp;{fd(today())}</span><button className="header-icon" aria-label="রিফ্রেশ" title="রিফ্রেশ" onClick={load}>↻</button></div></header>
        <div className="workspace-content">
          <div className="page-intro"><div><span className="eyebrow">দোকান পরিচালনা</span><h1>{activeTitle}</h1><p>আপনার দোকানের হিসাব ও কার্যক্রম এক জায়গায়।</p></div><span className="intro-date">আজ · {fd(today())}</span></div>
          {expired && <p className="bad expiry-notice">Subscription expired. You can view your data, but cannot add new entries. Renew from Settings.</p>}
          <section className="content-panel">{active === 'sale' || active === 'buy' ? <Trade key={active} kind={active === 'sale' ? 'sale' : 'purchase'} {...props} /> : <View {...props} />}</section>
        </div>
      </section>
      {toast}
    </main>
  );
}
