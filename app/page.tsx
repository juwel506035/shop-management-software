'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/db';
import { Form } from '@/lib/ui';

export default function Login() {
  const [signup, setSignup] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { sb.auth.getSession().then(({ data }) => { if (data.session) location.href = '/app'; }); }, []);
  return (
    <main className="auth-shell">
      <section className="auth-showcase">
        <div className="auth-brand"><span className="auth-logo">খ</span><span><strong>দোকান খাতা</strong><small>আপনার ব্যবসার ডিজিটাল সঙ্গী</small></span></div>
        <div className="auth-copy"><span className="auth-pill"><i /> সহজ ব্যবসা ব্যবস্থাপনা</span><h1>দোকানের হিসাব<br />হোক আরও সহজ।</h1><p>বিক্রি, স্টক, বাকি আর প্রতিদিনের ক্যাশ—সবকিছু এক জায়গায় গুছিয়ে রাখুন।</p></div>
        <div className="auth-feature-grid"><article><span>৳</span><div><strong>পরিষ্কার হিসাব</strong><small>আয়-ব্যয়ের স্পষ্ট চিত্র</small></div></article><article><span>↗</span><div><strong>দ্রুত কাজ</strong><small>কম সময়ে বেশি নিয়ন্ত্রণ</small></div></article></div>
        <div className="auth-art" aria-hidden="true"><div className="auth-ring ring-one" /><div className="auth-ring ring-two" /><div className="auth-glass-card"><span /><span /><span /></div></div>
        <small className="auth-footnote">ছোট দোকান থেকে বড় স্বপ্ন—হিসাব থাকুক হাতের কাছে।</small>
      </section>
      <section className="auth-form-side"><div className="auth-form-card"><span className="auth-form-kicker">{signup ? 'শুরু করুন' : 'আবার স্বাগতম'}</span><h2>{signup ? 'নতুন অ্যাকাউন্ট খুলুন' : 'আপনার অ্যাকাউন্টে লগইন করুন'}</h2><p>{signup ? 'আপনার দোকানের হিসাব গুছিয়ে নিতে কয়েক মুহূর্ত লাগবে।' : 'চালিয়ে যেতে আপনার ইমেইল ও পাসওয়ার্ড দিন।'}</p>
        <Form button={signup ? 'অ্যাকাউন্ট খুলুন' : 'লগইন'}
          fields={[{ n: 'email', l: 'ইমেইল', type: 'email', required: true }, { n: 'password', l: 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)', type: 'password', required: true }]}
          onSubmit={async v => {
            const cred = { email: v.email, password: v.password };
            const { data, error } = signup ? await sb.auth.signUp(cred) : await sb.auth.signInWithPassword(cred);
            if (error) setMsg(error.message);
            else if (data.session) location.href = '/app';
            else setMsg('ইমেইলে পাঠানো লিংকে চাপ দিয়ে অ্যাকাউন্ট নিশ্চিত করুন।');
          }} />
        {msg && <p className="auth-message" role="alert">{msg}</p>}
        <div className="auth-switch"><span>{signup ? 'আগে থেকেই অ্যাকাউন্ট আছে?' : 'নতুন দোকান দিয়ে শুরু করবেন?'}</span><button onClick={() => { setSignup(!signup); setMsg(''); }}>{signup ? 'লগইন করুন' : 'অ্যাকাউন্ট খুলুন'}</button></div>
      </div><div className="auth-secure">নিরাপদ লগইন <span>·</span> আপনার তথ্য সুরক্ষিত</div></section>
    </main>
  );
}
