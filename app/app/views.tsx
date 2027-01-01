'use client';
import { useState } from 'react';
import { sb, today, fd, tk, sum } from '@/lib/db';
import { Form, Table, Stats, Field } from '@/lib/ui';

type P = { d: any; run: (p: PromiseLike<{ data?: any; error: any }>, ok?: string) => Promise<any>; say: (m: string) => void; reload: () => Promise<void> };
const METHODS: [string, string][] = ['নগদ', 'bKash', 'Nagad', 'কার্ড'].map(x => [x, x]);
const KIND: Record<string, string> = { sale: 'বিক্রি', purchase: 'কেনা', sale_return: 'ক্রেতার ফেরত', purchase_return: 'সরবরাহকারীকে ফেরত' };
const qty = (n: any) => Number(Number(n).toFixed(3));
const partyName = (d: any, id: string) => d.parties.find((p: any) => p.id === id)?.name || 'নগদ';
const live = (d: any) => d.products.filter((p: any) => !p.archived);

function report(d: any, from: string, to: string) {
  const In = (x: any) => x.date >= from && x.date <= to;
  const bills = d.bills.filter(In);
  const of = (k: string) => bills.filter((b: any) => b.kind === k);
  const cost = (k: string) => sum(of(k).flatMap((b: any) => b.items), i => i.qty * i.cost);
  const vat = sum(of('sale'), b => b.vat);
  // ফেরতের টাকার ভেতরের ভ্যাট বাদ
  const backNet = sum(of('sale_return'), r => { const s = d.bills.find((b: any) => b.id === r.ref_id); return s && +s.total ? r.total * (1 - s.vat / s.total) : r.total; });
  const backVat = sum(of('sale_return'), r => r.total) - backNet;
  const sales = sum(of('sale'), b => b.total) - vat - backNet;
  const gross = sales - (cost('sale') - cost('sale_return'));
  const expense = sum(d.expenses.filter(In), x => x.amount);
  const damage = sum(d.adjustments.filter(In), x => x.qty * x.cost);
  return { bills, sales, vat: vat - backVat, gross, expense, damage, net: gross - expense - damage, purchase: sum(of('purchase'), b => b.total) - sum(of('purchase_return'), b => b.total) };
}

export function Home({ d }: P) {
  const t = today(), r = report(d, t, t);
  const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const owe = (type: string) => sum(d.parties.filter((p: any) => p.type === type), p => p.balance);
  return <>
    <h2>আজ {fd(t)}</h2>
    <Stats items={[['বিক্রি', tk(r.sales)], ['নিট লাভ', tk(r.net)], ['ক্রেতার কাছে পাওনা', tk(owe('customer'))], ['সরবরাহকারী পাবে', tk(owe('supplier'))]]} />
    <h3>স্টক কম (অর্ডার করুন)</h3>
    <Table head={['পণ্য', 'আছে']} rows={live(d).filter((p: any) => +p.stock <= +p.low_stock).map((p: any) => [p.name, <span className="bad">{qty(p.stock)} {p.unit}</span>])} />
    <h3>৩০ দিনের মধ্যে মেয়াদ শেষ</h3>
    <Table head={['পণ্য', 'মেয়াদ', 'আছে']} rows={live(d).filter((p: any) => p.expiry && p.expiry <= soon && +p.stock > 0).map((p: any) => [p.name, fd(p.expiry), qty(p.stock)])} />
  </>;
}

type Line = { id: string | null; name: string; unit: string; size: number; pack: string; n: string; inPack: boolean; price: string };

export function Trade({ d, run, say, kind }: P & { kind: 'sale' | 'purchase' }) {
  const sale = kind === 'sale';
  const [cart, setCart] = useState<Line[]>([]);
  const [find, setFind] = useState('');
  const [wholesale, setWholesale] = useState(false);
  const [billId, setBillId] = useState<string | null>(null);
  const unitPrice = (p: any) => Number(sale ? (wholesale && +p.wholesale_price ? p.wholesale_price : p.price) : p.cost);
  const add = (p: any) => {
    setCart(c => c.some(l => l.id === p.id)
      ? c.map(l => l.id === p.id ? { ...l, n: String(+l.n + 1) } : l)
      : [...c, { id: p.id, name: p.name, unit: p.unit, size: +p.pack_size, pack: p.pack_name, n: '1', inPack: false, price: String(unitPrice(p)) }]);
    setFind('');
  };
  const set = (i: number, patch: Partial<Line>) => setCart(c => c.map((l, j) => j === i ? { ...l, ...patch } : l));
  const total = sum(cart, l => +l.n * +l.price);
  const shown = live(d).filter((p: any) => (p.name + ' ' + p.category + ' ' + p.barcode).toLowerCase().includes(find.toLowerCase())).slice(0, 60);

  const bill = billId && d.bills.find((b: any) => b.id === billId);
  if (bill) return <Receipt d={d} run={run} say={say} reload={async () => {}} bill={bill} close={() => setBillId(null)} />;

  return <>
    <h2>{sale ? 'বিক্রি' : 'মাল কেনা'}</h2>
    {sale && <p><button className={wholesale ? '' : 'pri'} onClick={() => { setWholesale(false); setCart([]); }}>খুচরা</button>{' '}
      <button className={wholesale ? 'pri' : ''} onClick={() => { setWholesale(true); setCart([]); }}>পাইকারি</button></p>}
    <input value={find} placeholder="নাম বা বারকোড (স্ক্যান করে Enter)" aria-label="পণ্য খুঁজুন" onChange={e => setFind(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') { const p = live(d).find((x: any) => x.barcode && x.barcode === find.trim()); if (p) add(p); } }} />
    <div className="items">{shown.map((p: any) => <button key={p.id} onClick={() => add(p)}>{p.name}<br /><b>{tk(unitPrice(p))}</b> <span className="mut">স্টক {qty(p.stock)}</span></button>)}</div>

    <Table head={['পণ্য', 'পরিমাণ', 'একক', 'দর', ...(sale ? ['টাকায় দিন'] : []), 'টাকা', '']} rows={cart.map((l, i) => [
      l.name,
      <input type="number" min="0" step="any" aria-label="পরিমাণ" value={l.n} onChange={e => set(i, { n: e.target.value })} />,
      l.size > 1 ? <select aria-label="একক" value={l.inPack ? '1' : '0'} onChange={e => {
        const inPack = e.target.value === '1';
        if (inPack !== l.inPack) set(i, { inPack, price: String(Math.round((inPack ? +l.price * l.size : +l.price / l.size) * 10000) / 10000) });
      }}><option value="0">{l.unit}</option><option value="1">{l.pack || 'কার্টন'} ({l.size} {l.unit})</option></select> : l.unit,
      <input type="number" min="0" step="any" aria-label="দর" value={l.price} onChange={e => set(i, { price: e.target.value })} />,
      ...(sale ? [<input type="number" min="0" step="any" aria-label="কত টাকার" placeholder="যেমন ৫০"
        onChange={e => { if (+l.price > 0 && +e.target.value > 0) set(i, { n: String(Math.round(+e.target.value / +l.price * 1e5) / 1e5) }); }} />] : []),
      tk(+l.n * +l.price),
      <button aria-label="বাদ দিন" onClick={() => setCart(c => c.filter((_, j) => j !== i))}>✕</button>,
    ])} />

    {sale && <>
      <h3>তালিকার বাইরের জিনিস</h3>
      <Form button="বিলে যোগ করুন" fields={[{ n: 'name', l: 'কী বিক্রি করলেন', required: true }, { n: 'n', l: 'পরিমাণ', type: 'number', value: 1, required: true }, { n: 'price', l: 'দর', type: 'number', required: true }]}
        onSubmit={async v => { setCart(c => [...c, { id: null, name: v.name, unit: 'টি', size: 1, pack: '', n: v.n, inPack: false, price: v.price }]); return true; }} />
    </>}

    {cart.length > 0 && <>
      <h3>মোট {tk(total)}{sale && +d.shop.vat_percent > 0 && <span className="mut"> + ভ্যাট {d.shop.vat_percent}%</span>}</h3>
      <Form button={sale ? 'বিক্রি সম্পন্ন' : 'কেনা সেভ করুন'} fields={[
        { n: 'date', l: 'তারিখ', type: 'date', value: today(), required: true },
        { n: 'party', l: sale ? 'ক্রেতা (বাকি হলে)' : 'সরবরাহকারী', list: d.parties.filter((p: any) => p.type === (sale ? 'customer' : 'supplier')).map((p: any) => p.name) },
        ...(sale ? [{ n: 'discount', l: 'ছাড়', type: 'number', value: 0 } as Field] : []),
        { n: 'paid', l: 'জমা (খালি = পুরো টাকা)', type: 'number' },
        { n: 'method', l: 'টাকার মাধ্যম', options: METHODS },
      ]} onSubmit={async v => {
        // কার্টনে দিলে পিসে বদলে জমা হয়
        const items = cart.map(l => ({ product_id: l.id, name: l.name, qty: l.inPack ? +l.n * l.size : +l.n, price: l.inPack ? +l.price / l.size : +l.price }));
        const id = await run(sb.rpc('create_bill', { p_shop: d.shop.id, p_kind: kind, p_date: v.date, p_party: v.party, p_items: items, p_discount: +(v.discount || 0), p_paid: v.paid === '' ? null : +v.paid, p_method: v.method }), sale ? 'বিক্রি হয়েছে' : 'স্টক বেড়েছে');
        if (id) { setCart([]); if (sale) setBillId(id); }
      }} />
    </>}
  </>;
}

function Receipt({ d, run, say, bill, close }: P & { bill: any; close: () => void }) {
  const original = bill.kind === 'sale' || bill.kind === 'purchase';
  const returned = (id: string) => sum(d.items.filter((i: any) => i.ref_item === id), i => i.qty);
  return (
    <div className="card receipt">
      <h2>{d.shop.name}</h2>
      <p className="mut">{d.shop.address} {d.shop.phone}<br />{KIND[bill.kind]} #{bill.no} · {fd(bill.date)} · {partyName(d, bill.party_id)} · {bill.method}</p>
      <Table head={['পণ্য', 'পরিমাণ', 'দর', 'টাকা', ...(original ? ['ফেরত'] : [])]} rows={bill.items.map((i: any) => {
        const left = i.qty - returned(i.id);
        return [i.name, `${qty(i.qty)} ${i.unit}`, tk(i.price), tk(i.qty * i.price),
          ...(original ? [left > 0 && d.me.role !== 'seller' ? <form className="noprint" onSubmit={async e => {
            e.preventDefault();
            const n = +(new FormData(e.currentTarget).get('q') as string);
            const cash = await run(sb.rpc('return_item', { p_item: i.id, p_qty: n }), 'ফেরত হয়েছে');
            if (cash !== null && +cash > 0) say((bill.kind === 'sale' ? 'ক্রেতাকে ফেরত দিন ' : 'সরবরাহকারীর কাছ থেকে নিন ') + tk(cash));
          }}><input name="q" type="number" min="0" step="any" required aria-label="ফেরতের পরিমাণ" /><button>ফেরত</button></form> : ''] : [])];
      })} />
      <p>ছাড় {tk(bill.discount)} · ভ্যাট {tk(bill.vat)}<br /><b>মোট {tk(bill.total)}</b><br />জমা {tk(bill.paid)}{original && <> · বাকি {tk(bill.total - bill.paid)}</>}</p>
      <button className="pri" onClick={() => window.print()}>রসিদ প্রিন্ট</button>{' '}<button onClick={close}>ফিরে যান</button>
    </div>
  );
}

export function Products({ d, run }: P) {
  const [edit, setEdit] = useState<any>(null);
  const [find, setFind] = useState('');
  const e = edit || {};
  const fields: Field[] = [
    { n: 'name', l: 'পণ্যের নাম', value: e.name, required: true }, { n: 'category', l: 'ক্যাটাগরি', value: e.category }, { n: 'unit', l: 'একক (পিস/কেজি)', value: e.unit || 'পিস' },
    { n: 'barcode', l: 'বারকোড', value: e.barcode }, { n: 'pack_name', l: 'প্যাকের নাম (কার্টন/বস্তা)', value: e.pack_name }, { n: 'pack_size', l: 'এক প্যাকে কয়টা', type: 'number', value: e.pack_size ?? 1 },
    { n: 'cost', l: 'কেনা দাম', type: 'number', value: e.cost, required: true }, { n: 'price', l: 'খুচরা দাম', type: 'number', value: e.price, required: true },
    { n: 'wholesale_price', l: 'পাইকারি দাম', type: 'number', value: e.wholesale_price ?? 0 },
    ...(edit ? [] : [{ n: 'stock', l: 'এখন স্টকে', type: 'number', value: 0 } as Field]),
    { n: 'low_stock', l: 'সতর্ক সীমা', type: 'number', value: e.low_stock ?? 5 }, { n: 'expiry', l: 'মেয়াদ (থাকলে)', type: 'date', value: e.expiry || '' },
  ];
  return <>
    <h2>পণ্য <span className="mut">{live(d).length}টি</span></h2>
    <Form key={edit?.id || 'new'} button={edit ? 'বদল সেভ করুন' : 'পণ্য যোগ করুন'} fields={fields} onSubmit={async v => {
      const row: any = { ...v, unit: v.unit || 'পিস', expiry: v.expiry || null };
      for (const k of ['pack_size', 'cost', 'price', 'wholesale_price', 'low_stock', 'stock']) if (k in row) row[k] = +row[k] || (k === 'pack_size' ? 1 : 0);
      const ok = await run(edit ? sb.from('products').update(row).eq('id', edit.id) : sb.from('products').insert({ ...row, shop_id: d.shop.id }));
      if (ok) setEdit(null);
      return !!ok;
    }}>{edit && <button type="button" onClick={() => setEdit(null)}>থাক</button>}</Form>
    <input value={find} placeholder="পণ্য খুঁজুন" aria-label="পণ্য খুঁজুন" onChange={x => setFind(x.target.value)} />
    <Table head={['পণ্য', 'স্টক', 'কেনা', 'খুচরা', 'পাইকারি', 'ক্যাটাগরি', 'মেয়াদ', 'যোগ', '']} rows={live(d).filter((p: any) => p.name.toLowerCase().includes(find.toLowerCase())).map((p: any) => [
      p.name, <span className={+p.stock <= +p.low_stock ? 'bad' : ''}>{qty(p.stock)} {p.unit}{+p.pack_size > 1 && ` (${Math.floor(p.stock / p.pack_size)} ${p.pack_name || 'কার্টন'} + ${qty(p.stock % p.pack_size)})`}</span>,
      tk(p.cost), tk(p.price), tk(p.wholesale_price), p.category, fd(p.expiry), fd(p.created_at),
      <><button onClick={() => { setEdit(p); window.scrollTo(0, 0); }}>ঠিক করুন</button>{' '}
        <button onClick={() => { if (confirm(p.name + ' তালিকা থেকে সরাবেন?')) run(sb.from('products').update({ archived: true }).eq('id', p.id), 'সরানো হয়েছে'); }}>মুছুন</button></>,
    ])} />
  </>;
}

export function Stock({ d, run }: P) {
  const [id, setId] = useState('');
  const rows = [
    ...d.bills.flatMap((b: any) => b.items.filter((i: any) => i.product_id === id).map((i: any) => [b.date, KIND[b.kind] + ' #' + b.no, (b.kind === 'purchase' || b.kind === 'sale_return' ? '+' : '−') + qty(i.qty)])),
    ...d.adjustments.filter((a: any) => a.product_id === id).map((a: any) => [a.date, a.reason, '−' + qty(a.qty)]),
  ].sort((a, b) => b[0].localeCompare(a[0]));
  const options: [string, string][] = live(d).map((p: any) => [p.id, p.name]);
  return <>
    <h2>স্টক হিসাব</h2>
    <h3>নষ্ট, হারানো বা বাসায় নেওয়া</h3>
    <Form button="স্টক থেকে বাদ দিন" fields={[{ n: 'p', l: 'পণ্য', options }, { n: 'q', l: 'পরিমাণ', type: 'number', required: true }, { n: 'r', l: 'কারণ', options: ['নষ্ট', 'মেয়াদ শেষ', 'হারানো', 'বাসায় নেওয়া'].map(x => [x, x]) }]}
      onSubmit={async v => !!(await run(sb.rpc('adjust_stock', { p_product: v.p, p_qty: +v.q, p_reason: v.r })))} />
    <h3>পণ্যের আসা-যাওয়া</h3>
    <select value={id} aria-label="পণ্য" onChange={e => setId(e.target.value)}><option value="">পণ্য বাছাই করুন</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    {id && <Table head={['তারিখ', 'কী হলো', 'পরিমাণ']} rows={rows.map(r => [fd(r[0]), r[1], r[2]])} />}
  </>;
}

export function Parties({ d, run }: P) {
  const [who, setWho] = useState<any>(null);
  const seller = d.me.role === 'seller';
  const p = who && d.parties.find((x: any) => x.id === who.id);
  return <>
    <h2>বাকি খাতা</h2>
    <Form button="যোগ করুন" fields={[{ n: 'type', l: 'ধরন', options: [['customer', 'ক্রেতা'], ['supplier', 'সরবরাহকারী']] }, { n: 'name', l: 'নাম', required: true }, { n: 'phone', l: 'ফোন' }, { n: 'opening', l: 'আগের বাকি', type: 'number', value: 0 }]}
      onSubmit={async v => !!(await run(sb.from('parties').insert({ ...v, opening: +v.opening || 0, shop_id: d.shop.id })))} />
    {p && <>
      <h3>{p.name}: বাকি {tk(p.balance)}</h3>
      {+p.balance > 0 && !(seller && p.type === 'supplier') && <Form button={p.type === 'customer' ? 'টাকা জমা নিন' : 'টাকা দিন'} fields={[{ n: 'a', l: 'টাকা', type: 'number', required: true }, { n: 'm', l: 'মাধ্যম', options: METHODS }]}
        onSubmit={async v => !!(await run(sb.rpc('receive_payment', { p_party: p.id, p_amount: +v.a, p_method: v.m })))} />}
      <Table head={['তারিখ', 'বিবরণ', 'মোট', 'জমা']} rows={[
        ...d.bills.filter((b: any) => b.party_id === p.id).map((b: any) => [b.date, KIND[b.kind] + ' #' + b.no, tk(b.total), tk(b.paid)]),
        ...d.payments.filter((x: any) => x.party_id === p.id).map((x: any) => [x.date, 'টাকা লেনদেন (' + x.method + ')', '', tk(x.amount)]),
      ].sort((a, b) => b[0].localeCompare(a[0])).map(r => [fd(r[0]), r[1], r[2], r[3]])} />
      {p.type === 'customer' && +p.balance > 0 && <p><a href={`sms:${p.phone}?body=${encodeURIComponent(`${p.name}, ${d.shop.name} এ আপনার বাকি ${tk(p.balance)}।`)}`}>তাগাদার SMS পাঠান</a></p>}
    </>}
    <Table head={['নাম', 'ধরন', 'ফোন', 'বাকি', '']} rows={d.parties.map((x: any) => [x.name, x.type === 'customer' ? 'ক্রেতা' : 'সরবরাহকারী', x.phone, <span className={+x.balance > 0 ? 'bad' : ''}>{tk(x.balance)}</span>, <button onClick={() => { setWho(x); window.scrollTo(0, 0); }}>হিসাব</button>])} />
  </>;
}

export function Expenses({ d, run }: P) {
  return <>
    <h2>খরচ ও বেতন</h2>
    <Form button="যোগ করুন" fields={[{ n: 'category', l: 'ধরন', options: ['ভাড়া', 'বিদ্যুৎ', 'বেতন', 'পরিবহন', 'অন্যান্য'].map(x => [x, x]) }, { n: 'title', l: 'বিবরণ (কাকে বা কিসের)', required: true }, { n: 'amount', l: 'টাকা', type: 'number', required: true }, { n: 'date', l: 'তারিখ', type: 'date', value: today(), required: true }]}
      onSubmit={async v => !!(await run(sb.from('expenses').insert({ ...v, amount: +v.amount, shop_id: d.shop.id })))} />
    <Table head={['তারিখ', 'ধরন', 'বিবরণ', 'টাকা', '']} rows={[...d.expenses].sort((a, b) => b.date.localeCompare(a.date)).map((x: any) => [fd(x.date), x.category, x.title, tk(x.amount), <button onClick={() => { if (confirm('মুছবেন?')) run(sb.from('expenses').delete().eq('id', x.id), 'মোছা হয়েছে'); }}>মুছুন</button>])} />
  </>;
}

export function Cash({ d, run }: P) {
  const t = today();
  const day = d.days.find((x: any) => x.date === t) || { opening: 0, counted: null };
  const cash = (x: any) => x.method === 'নগদ';
  const bills = (k: string) => sum(d.bills.filter((b: any) => b.date === t && b.kind === k && cash(b)), b => b.paid);
  const pays = (type: string) => sum(d.payments.filter((x: any) => x.date === t && cash(x) && d.parties.find((p: any) => p.id === x.party_id)?.type === type), x => x.amount);
  const rows: [string, number][] = [
    ['সকালের ক্যাশ', +day.opening], ['নগদ বিক্রি', bills('sale')], ['বাকি আদায়', pays('customer')], ['সরবরাহকারীর ফেরত টাকা', bills('purchase_return')],
    ['মাল কেনা', -bills('purchase')], ['সরবরাহকারীকে দেওয়া', -pays('supplier')], ['ক্রেতাকে ফেরত', -bills('sale_return')],
    ['খরচ', -sum(d.expenses.filter((x: any) => x.date === t), x => x.amount)], ['মালিকের দেওয়া/নেওয়া', sum(d.moves.filter((x: any) => x.date === t), x => x.amount)],
  ];
  const expect = sum(rows, r => r[1]);
  const saveDay = async (patch: any) => !!(await run(sb.from('cash_days').upsert({ shop_id: d.shop.id, date: t, opening: +day.opening, counted: day.counted, ...patch })));
  return <>
    <h2>ক্যাশ বাক্স · {fd(t)}</h2>
    <Stats items={[['থাকার কথা', tk(expect)], ['গুনে পাওয়া', day.counted === null ? '—' : tk(day.counted)], ['গরমিল', day.counted === null ? '—' : tk(day.counted - expect)]]} />
    <h3>সকালে দোকান খোলা</h3>
    <Form button="সেভ" fields={[{ n: 'v', l: 'শুরুর ক্যাশ', type: 'number', value: day.opening, required: true }]} onSubmit={async v => { await saveDay({ opening: +v.v }); }} />
    {d.me.role === 'owner' && <><h3>মালিকের টাকা</h3>
      <Form button="সেভ" fields={[{ n: 'k', l: 'ধরন', options: [['-1', 'নিলাম'], ['1', 'দিলাম']] }, { n: 'a', l: 'টাকা', type: 'number', required: true }]}
        onSubmit={async v => !!(await run(sb.from('cash_moves').insert({ shop_id: d.shop.id, date: t, amount: +v.k * +v.a })))} /></>}
    <h3>রাতে দোকান বন্ধ</h3>
    <Form button="হিসাব মেলান" fields={[{ n: 'v', l: 'বাক্সে গুনে কত পেলেন', type: 'number', value: day.counted ?? '', required: true }]} onSubmit={async v => { await saveDay({ counted: +v.v }); }} />
    <Table head={['খাত', 'টাকা']} rows={rows.map(r => [r[0], tk(r[1])])} />
  </>;
}

export function Reports(props: P) {
  const { d } = props;
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const [billId, setBillId] = useState<string | null>(null);
  const bill = billId && d.bills.find((b: any) => b.id === billId);
  if (bill) return <Receipt {...props} bill={bill} close={() => setBillId(null)} />;
  const r = report(d, from, to);
  return <>
    <h2>রিপোর্ট</h2>
    <div className="card form"><label>শুরু<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>শেষ<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label></div>
    <Stats items={[['বিক্রি (ভ্যাট বাদে)', tk(r.sales)], ['ভ্যাট', tk(r.vat)], ['মাল কেনা', tk(r.purchase)], ['মোট লাভ', tk(r.gross)], ['খরচ', tk(r.expense)], ['নষ্ট মাল', tk(r.damage)], ['নিট লাভ', tk(r.net)]]} />
    <h3>কোন তারিখে কী বিক্রি হলো</h3>
    <Table head={['পণ্য ও তারিখ', 'পরিমাণ', 'টাকা', 'বিল']} rows={r.bills.filter((b: any) => b.kind === 'sale').flatMap((b: any) => b.items.map((i: any) => [
      <><b>{i.name}</b><br /><span className="mut">{fd(b.date)}</span></>, `${qty(i.qty)} ${i.unit}`, tk(i.qty * i.price), <button onClick={() => setBillId(b.id)}>#{b.no}</button>]))} />
    <h3>সব লেনদেনের বিল</h3>
    <Table head={['তারিখ', 'ধরন', 'নাম', 'মোট', 'বিল']} rows={r.bills.map((b: any) => [fd(b.date), KIND[b.kind], partyName(d, b.party_id), tk(b.total), <button onClick={() => setBillId(b.id)}>#{b.no}</button>])} />
  </>;
}

export function Settings({ d, run }: P) {
  const s = d.shop;
  const plan = d.plans.find((p: any) => p.name === s.plan);
  return <>
    <h2>দোকানের তথ্য</h2>
    <Form button="সেভ" fields={[{ n: 'name', l: 'নাম', value: s.name, required: true }, { n: 'phone', l: 'ফোন', value: s.phone }, { n: 'address', l: 'ঠিকানা', value: s.address }, { n: 'vat_percent', l: 'ভ্যাট %', type: 'number', value: s.vat_percent }]}
      onSubmit={async v => { await run(sb.from('shops').update({ ...v, vat_percent: +v.vat_percent || 0 }).eq('id', s.id)); }} />
    <h2>কর্মচারী <span className="mut">{d.members.length} / {plan?.max_users}</span></h2>
    <p className="mut">কর্মচারী আগে নিজের ইমেইলে অ্যাকাউন্ট খুলবেন, তারপর এখানে যোগ করুন।</p>
    <Form button="যোগ করুন" fields={[{ n: 'email', l: 'কর্মচারীর ইমেইল', type: 'email', required: true }, { n: 'role', l: 'দায়িত্ব', options: [['seller', 'বিক্রেতা'], ['manager', 'ম্যানেজার']] }]}
      onSubmit={async v => !!(await run(sb.rpc('add_member', { p_shop: s.id, p_email: v.email, p_role: v.role })))} />
    <Table head={['ইমেইল', 'দায়িত্ব', 'যোগ', '']} rows={d.members.map((m: any) => [m.email, ({ owner: 'মালিক', manager: 'ম্যানেজার', seller: 'বিক্রেতা' } as any)[m.role], fd(m.created_at),
      m.role === 'owner' ? '' : <button onClick={() => { if (confirm('সরাবেন?')) run(sb.from('members').delete().eq('shop_id', s.id).eq('user_id', m.user_id), 'সরানো হয়েছে'); }}>সরান</button>])} />
    <h2>প্যাকেজ: {s.plan} · মেয়াদ {fd(s.expires_on)}</h2>
    <Form button="রিনিউ অনুরোধ পাঠান" fields={[{ n: 'plan', l: 'প্যাকেজ', value: s.plan, options: d.plans.map((p: any) => [p.name, `${p.name} · ${tk(p.price)}/মাস`]) }, { n: 'months', l: 'কয় মাস', options: ['1', '3', '6', '12'].map(x => [x, x]) }, { n: 'trx', l: 'bKash ট্রানজেকশন আইডি', required: true }]}
      onSubmit={async v => !!(await run(sb.rpc('request_renewal', { p_shop: s.id, p_plan: v.plan, p_months: +v.months, p_trx: v.trx }), 'অনুরোধ পাঠানো হয়েছে'))} />
    <Table head={['তারিখ', 'প্যাকেজ', 'টাকা', 'অবস্থা']} rows={d.renewals.map((r: any) => [fd(r.created_at), r.plan, tk(r.amount), ({ pending: 'অপেক্ষায়', approved: 'অনুমোদিত', rejected: 'বাতিল' } as any)[r.status]])} />
  </>;
}
