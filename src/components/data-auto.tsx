"use client";

/**
 * Campo de data de filtro que já aplica ao trocar (envia o formulário).
 * Evita o erro de mudar a data, não clicar em "Ver" e lançar no dia errado.
 */
export function DataAuto({ id = "data", name = "data", valor, max, className = "campo", rotuloOculto }: {
  id?: string; name?: string; valor: string; max?: string; className?: string; rotuloOculto?: string;
}) {
  return (
    <>
      {rotuloOculto && <label htmlFor={id} className="sr-only">{rotuloOculto}</label>}
      <input
        id={id}
        name={name}
        type="date"
        defaultValue={valor}
        max={max}
        className={className}
        onChange={(e) => { if (e.currentTarget.value) e.currentTarget.form?.requestSubmit(); }}
      />
    </>
  );
}
