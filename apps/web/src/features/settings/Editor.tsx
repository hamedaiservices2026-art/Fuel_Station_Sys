import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useBackend } from "../../app/backend-context";
import { useT } from "../../app/i18n";
import { Field } from "../../app/ui";
import type { SettingKind, SettingRows } from "../../backend/types";

type Draft = Record<string, unknown>;

/** One input of a settings form. `money` is typed in riyals and stored in halalas. */
export interface FieldDef {
  key: string;
  label: string;
  type: "text" | "number" | "money" | "time" | "date" | "datetime" | "bool" | "select";
  options?: { value: string; label: string }[];
  /** Empty is saved as null. */
  optional?: boolean;
}

export interface Column<R> {
  label: string;
  cell: (row: R) => ReactNode;
}

/** Re-read every list that shows settings after a save. */
export function useSaved() {
  const client = useQueryClient();
  return async () => {
    await client.invalidateQueries({ queryKey: ["settings"] });
    await client.invalidateQueries({ queryKey: ["catalog"] });
  };
}

const localDateTime = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** What the input shows for a stored value. */
function shown(field: FieldDef, value: unknown): string | boolean {
  if (field.type === "bool") return Boolean(value);
  if (value === null || value === undefined) return "";
  if (field.type === "money") return (Number(value) / 100).toFixed(2);
  if (field.type === "datetime") return localDateTime(String(value));
  return String(value);
}

/** What gets stored for an input's text; undefined when it is required and empty or not a number. */
function stored(field: FieldDef, value: string | boolean): unknown {
  if (field.type === "bool") return Boolean(value);
  const text = String(value).trim();
  if (text === "") return field.optional ? null : undefined;
  if (field.type === "number") return /^\d+$/.test(text) ? Number(text) : undefined;
  if (field.type === "money")
    return /^\d+(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : undefined;
  if (field.type === "datetime") return new Date(text).toISOString();
  return text;
}

/**
 * A settings list: the rows in a table, each with Edit, and a form to add or change one. Settings
 * rows are never deleted; switching Active off retires one.
 */
export function Editor<K extends SettingKind, R extends { id: string }>({
  kind,
  title,
  rows,
  columns,
  fields,
  blank,
  editable = true,
  addable = true,
  prepare,
}: {
  kind: K;
  title: string;
  rows: R[];
  columns: Column<R>[];
  fields: FieldDef[];
  blank: Draft;
  /** False for append-only lists (prices). */
  editable?: boolean;
  /** False where rows are made elsewhere (accounts, by CreateUser). */
  addable?: boolean;
  /** Fill derived values before saving (such as a QR code from the station code). */
  prepare?: (row: Draft) => Draft;
}) {
  const t = useT();
  const backend = useBackend();
  const saved = useSaved();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [inputs, setInputs] = useState<Record<string, string | boolean>>({});
  const [missing, setMissing] = useState<string[]>([]);
  const save = useMutation({
    mutationFn: (row: Draft) =>
      backend.saveSetting(kind, row as unknown as SettingRows[K] & { id?: string }),
    onSuccess: async () => {
      setDraft(null);
      await saved();
    },
  });

  const open = (row: Draft) => {
    setDraft(row);
    setMissing([]);
    save.reset();
    setInputs(Object.fromEntries(fields.map((f) => [f.key, shown(f, row[f.key])])));
  };

  const submit = () => {
    if (!draft) return;
    // An edit sends only the form's fields; a new row also carries the blank's context (its station).
    const row: Draft = typeof draft.id === "string" ? { id: draft.id } : { ...draft };
    const bad: string[] = [];
    for (const f of fields) {
      const value = stored(f, inputs[f.key] ?? "");
      if (value === undefined) bad.push(f.key);
      else row[f.key] = value;
    }
    setMissing(bad);
    if (bad.length === 0) save.mutate(prepare ? prepare(row) : row);
  };

  return (
    <div className="card" data-testid={`editor-${kind}`}>
      <div className="row">
        <h3>{title}</h3>
        {addable && (
          <button className="btn sm" onClick={() => open({ ...blank })}>
            {t("add")}
          </button>
        )}
      </div>
      <div className="tw">
        <table className="t">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label}>{c.label}</th>
              ))}
              {editable && <th />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((c) => (
                  <td key={c.label}>{c.cell(row)}</td>
                ))}
                {editable && (
                  <td>
                    <button className="btn gh sm" onClick={() => open({ ...row })}>
                      {t("edit")}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {draft && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          style={{ marginTop: 12 }}
        >
          <div className="form">
            {fields.map((f) => (
              <Field key={f.key} label={f.label}>
                {f.type === "bool" ? (
                  <input
                    type="checkbox"
                    style={{ width: "auto" }}
                    checked={Boolean(inputs[f.key])}
                    onChange={(e) => setInputs({ ...inputs, [f.key]: e.target.checked })}
                  />
                ) : f.type === "select" ? (
                  <select
                    value={String(inputs[f.key] ?? "")}
                    aria-invalid={missing.includes(f.key)}
                    onChange={(e) => setInputs({ ...inputs, [f.key]: e.target.value })}
                  >
                    <option value="">{t("choose")}</option>
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={
                      f.type === "time"
                        ? "time"
                        : f.type === "date"
                          ? "date"
                          : f.type === "datetime"
                            ? "datetime-local"
                            : "text"
                    }
                    inputMode={f.type === "number" || f.type === "money" ? "decimal" : undefined}
                    dir={f.key === "nameAr" ? "rtl" : f.key === "nameEn" ? "ltr" : undefined}
                    aria-invalid={missing.includes(f.key)}
                    value={String(inputs[f.key] ?? "")}
                    onChange={(e) => setInputs({ ...inputs, [f.key]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </div>
          {missing.length > 0 && (
            <div className="note e" role="alert" style={{ marginTop: 10 }}>
              {t("invalid_input")}:{" "}
              {missing.map((k) => fields.find((f) => f.key === k)?.label).join("، ")}
            </div>
          )}
          {save.error && (
            <div className="note e" role="alert" style={{ marginTop: 10 }}>
              <b>{t("saveFailed")}: </b>
              {save.error.message}
            </div>
          )}
          <div className="acts">
            <button className="btn acc" type="submit" disabled={save.isPending}>
              {t("save")}
            </button>
            <button className="btn gh" type="button" onClick={() => setDraft(null)}>
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
