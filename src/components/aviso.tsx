export function Aviso({ tipo, children }: { tipo: "erro" | "sucesso" | "info"; children: React.ReactNode }) {
  const cor =
    tipo === "erro"
      ? "border-red-200 bg-red-50 text-red-800"
      : tipo === "sucesso"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-marca-600/40 bg-marca-50 text-slate-900";
  return (
    <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-sm ${cor}`}>
      {children}
    </p>
  );
}
