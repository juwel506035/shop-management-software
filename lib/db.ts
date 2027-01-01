import { createClient } from '@supabase/supabase-js';

export const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'missing-key',
);

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
export const fd = (d?: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');
export const tk = (n: any) => '৳' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const sum = (a: any[], f: (x: any) => any) => Math.round(a.reduce((s, x) => s + Number(f(x)), 0) * 100) / 100;

// Supabase একবারে ১০০০ সারি দেয়, তাই পাতা ধরে সব আনা হয়
export async function all(table: string, filter: (q: any) => any = q => q, cols = '*') {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filter(sb.from(table).select(cols)).order(table === 'cash_days' ? 'date' : table === 'members' ? 'user_id' : table === 'plans' ? 'price' : 'id').range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}
