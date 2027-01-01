'use client';
import { FormEvent, ReactNode, useState } from 'react';

export type Field = { n: string; l: string; type?: string; value?: any; options?: [string, string][]; required?: boolean; list?: string[] };

export function Form({ fields, button, onSubmit, children }: { fields: Field[]; button: string; onSubmit: (v: Record<string, string>) => Promise<boolean | void>; children?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const v = Object.fromEntries(new FormData(form)) as Record<string, string>;
    for (const k in v) v[k] = v[k].trim();
    setBusy(true);
    try { if (await onSubmit(v)) form.reset(); } finally { setBusy(false); }
  }
  return (
    <form className="card form" onSubmit={submit}>
      {fields.map(f => (
        <label key={f.n}>{f.l}
          {f.options ? (
            <select name={f.n} defaultValue={f.value}>{f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          ) : (
            <>
              <input name={f.n} type={f.type || 'text'} defaultValue={f.value} required={f.required}
                list={f.list ? 'list-' + f.n : undefined} {...(f.type === 'number' ? { min: 0, step: 'any' } : {})} />
              {f.list && <datalist id={'list-' + f.n}>{f.list.map(x => <option key={x} value={x} />)}</datalist>}
            </>
          )}
        </label>
      ))}
      {children}
      <button className="pri" disabled={busy}>{busy ? 'অপেক্ষা করুন' : button}</button>
    </form>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  if (!rows.length) return <p className="mut">এখনো কিছু নেই।</p>;
  return (
    <div className="tw"><table>
      <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export const Stats = ({ items }: { items: [string, ReactNode][] }) => (
  <div className="stats">{items.map(([l, v]) => <div className="card" key={l}><span className="mut">{l}</span><b>{v}</b></div>)}</div>
);
